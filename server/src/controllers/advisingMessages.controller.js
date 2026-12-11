import mongoose from "mongoose";
import AdvisingMessage, { MESSAGE_AUDIENCES } from "../models/AdvisingMessage.js";
import Conversation from "../models/Conversation.js";
import MessageBlock from "../models/MessageBlock.js";
import MessageReport from "../models/MessageReport.js";
import Notification from "../models/Notification.js";
import User, { Advisor, Student } from "../models/User.js";
import { notifyUser } from "../utils/notifyUser.js";

const SUBJECT_MAX = 160;
const BODY_MAX = 2000;
const SELECTED_MAX = 50;
const SEARCH_LIMIT = 20;
const LIST_LIMIT = 100;
const CONVERSATION_LIMIT = 100;
const THREAD_PAGE_SIZE = 100;
const REPORT_LIMIT = 100;
// Emails go out a few at a time, so a large group neither floods the mail server nor waits on one by one.
const SEND_CONCURRENCY = 5;

// The coordinator's groups reach the advising system: active advising students and active advisors in the system.
const STUDENT_FILTER = { studentType: "advising", isActive: true };
const ADVISOR_FILTER = { inAdvisingSystem: true, isActive: true };

// What each role may send (2026-11-27, on user instruction). Coordinators send to whole groups or chosen
// people; advisors to all their own students or chosen people; students only to chosen people.
const SENDER_AUDIENCES = {
    coordinator: MESSAGE_AUDIENCES,
    advisor: ["advisor_students", "selected"],
    student: ["selected"],
};

function allowedAudiences(user) {
    return SENDER_AUDIENCES[user.role] ?? [];
}

/**
 * Who a sender may choose as specific people, as a filter on the users collection. Staff reach
 * every active student, advisor and coordinator; a student reaches other active students and
 * their own advisor. Nobody is offered themselves.
 */
function recipientFilter(user) {
    const scopes = user.role === "student"
        ? [
            { role: "student" },
            ...(user.advisor ? [{ _id: user.advisor, role: "advisor" }] : []),
        ]
        : [{ role: { $in: ["student", "advisor", "coordinator"] } }];
    return { isActive: true, _id: { $ne: user._id }, $or: scopes };
}

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseId(value, label) {
    if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
        throw httpError(400, `Choose a valid ${label}.`);
    }
    return value;
}

function parseText(value, label, max) {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) throw httpError(400, `Enter the ${label}.`);
    if (text.length > max) throw httpError(400, `The ${label} can be at most ${max} characters.`);
    return text;
}

function parseAudience(value, user) {
    if (!MESSAGE_AUDIENCES.includes(value)) throw httpError(400, "Choose who receives the message.");
    if (!allowedAudiences(user).includes(value)) throw httpError(403, "You can't send a message to this group.");
    return value;
}

async function findAdvisorInSystem(advisorId) {
    const advisor = await Advisor.findOne({ _id: parseId(advisorId, "advisor"), ...ADVISOR_FILTER });
    if (!advisor) throw httpError(404, "This advisor is not in the advising system.");
    return advisor;
}

/** The people a message would reach. The client's choices are checked again here, never trusted. */
async function resolveRecipients({ audience, advisorId, recipientIds, sender }) {
    if (audience === "advising_students") return { users: await Student.find(STUDENT_FILTER).sort({ fullName: 1 }) };
    if (audience === "advisors") return { users: await Advisor.find(ADVISOR_FILTER).sort({ fullName: 1 }) };

    if (audience === "advisor_students") {
        // An advisor sends only to their own students; the client's choice of advisor is ignored.
        const advisor = sender.role === "advisor" ? sender : await findAdvisorInSystem(advisorId);
        return { advisor, users: await Student.find({ ...STUDENT_FILTER, advisor: advisor._id }).sort({ fullName: 1 }) };
    }

    if (!Array.isArray(recipientIds) || recipientIds.length === 0) throw httpError(400, "Choose at least one person.");
    const ids = [...new Set(recipientIds.map((id) => parseId(id, "person")))];
    if (ids.length > SELECTED_MAX) throw httpError(400, `Choose at most ${SELECTED_MAX} people, or send to a whole group.`);

    const filter = recipientFilter(sender);
    const users = await User.find({ ...filter, $and: [{ _id: { $in: ids } }] });
    if (users.length !== ids.length) {
        throw httpError(409, "Someone you chose can't receive your messages, for example because their account was deactivated. Remove them and try again.");
    }
    return { users: users.sort((a, b) => a.fullName.localeCompare(b.fullName)) };
}

function toPerson(user) {
    return {
        _id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        ...(user.studentType && { studentType: user.studentType }),
        ...(user.studentId && { studentId: user.studentId }),
    };
}

function pairFor(firstId, secondId) {
    const ids = [String(firstId), String(secondId)].sort();
    return { participantLow: ids[0], participantHigh: ids[1], pairKey: `${ids[0]}:${ids[1]}` };
}

function conversationParticipant(conversation, userId) {
    return conversation.participants.find((participant) => String(participant.user) === String(userId));
}

function otherParticipantId(conversation, userId) {
    return conversation.participants.find((participant) => String(participant.user) !== String(userId))?.user;
}

async function blockState(firstId, secondId) {
    const [blockedByMe, blockedYou] = await Promise.all([
        MessageBlock.exists({ blocker: firstId, blocked: secondId }),
        MessageBlock.exists({ blocker: secondId, blocked: firstId }),
    ]);
    return { blockedByMe: Boolean(blockedByMe), blockedYou: Boolean(blockedYou), canSend: !blockedByMe && !blockedYou };
}

function conversationSummary(conversation, viewerId, peer, lastMessage, block = {}) {
    const ownState = conversationParticipant(conversation, viewerId);
    return {
        _id: conversation._id,
        peer: peer ? toPerson(peer) : null,
        lastMessage: lastMessage ? {
            _id: lastMessage._id,
            sender: lastMessage.sender,
            senderName: lastMessage.senderName,
            body: lastMessage.body,
            createdAt: lastMessage.createdAt,
        } : null,
        lastMessageAt: conversation.lastMessageAt,
        unreadCount: ownState?.unreadCount ?? 0,
        ...block,
        // A deactivated peer keeps the history readable but can't receive new messages.
        peerActive: Boolean(peer?.isActive),
        canSend: Boolean(block.canSend && peer?.isActive),
    };
}

async function requireConversationParticipant(conversationId, userId) {
    const conversation = await Conversation.findOne({
        _id: conversationId,
        "participants.user": userId,
    });
    if (!conversation) throw httpError(404, "This conversation was not found.");
    return conversation;
}

function directMessageView(message) {
    return {
        _id: message._id,
        conversation: message.conversation,
        sender: message.sender,
        senderName: message.senderName,
        senderEmail: message.senderEmail,
        subject: message.subject,
        body: message.body,
        createdAt: message.createdAt,
    };
}

function toSummary(message) {
    const deliveries = message.deliveries || [];
    return {
        _id: message._id,
        subject: message.subject,
        audience: message.audience,
        advisorName: message.advisorName,
        replyTo: message.replyTo ?? null,
        // A reply has one recipient; the Sent list names them.
        recipientName: message.audience === "reply" ? deliveries[0]?.fullName ?? null : null,
        senderName: message.senderName,
        createdAt: message.createdAt,
        recipientCount: deliveries.length,
        failedCount: deliveries.filter((delivery) => !delivery.notificationCreated || !delivery.emailSent).length,
        // The start of the message, for one line in the Sent list.
        preview: message.body ? message.body.replace(/\s+/g, " ").slice(0, 200) : "",
    };
}

async function deliverAll(users, deliver) {
    const results = new Array(users.length);
    let next = 0;
    async function worker() {
        while (next < users.length) {
            const index = next++;
            results[index] = await deliver(users[index]);
        }
    }
    await Promise.all(Array.from({ length: Math.min(SEND_CONCURRENCY, users.length) }, worker));
    return results;
}

export async function listMessages(req, res, next) {
    try {
        const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
        // Sent items: only what this person sent. Direct messages live in Conversations instead.
        const filter = { sender: req.user._id, audience: { $ne: "direct" } };
        if (q) filter.subject = { $regex: escapeRegex(q.slice(0, 100)), $options: "i" };
        const messages = await AdvisingMessage.find(filter)
            .sort({ createdAt: -1 })
            .limit(LIST_LIMIT)
            .select("subject body audience advisorName replyTo senderName createdAt deliveries.fullName deliveries.notificationCreated deliveries.emailSent");
        return res.json({ messages: messages.map(toSummary) });
    } catch (error) {
        return next(error);
    }
}

export async function getMessage(req, res, next) {
    try {
        const message = await AdvisingMessage.findOne({ _id: parseId(req.params.id, "message"), sender: req.user._id, audience: { $ne: "direct" } });
        if (!message) throw httpError(404, "This message was not found in your sent items.");
        return res.json({ message: { ...message.toJSON(), ...toSummary(message) } });
    } catch (error) {
        return next(error);
    }
}

// Search for the "Specific people" choice among the people this sender may write to, by name, email or student ID.
export async function searchRecipients(req, res, next) {
    try {
        if (!allowedAudiences(req.user).includes("selected")) throw httpError(403, "You can't write new messages.");
        const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
        const filter = recipientFilter(req.user);
        if (q) {
            const pattern = new RegExp(escapeRegex(q), "i");
            filter.$and = [{ $or: ["fullName", "email", "studentId"].map((field) => ({ [field]: pattern })) }];
        }

        // A student's own advisor comes first when they match, so the alphabetical limit never hides them.
        const advisorId = req.user.role === "student" ? req.user.advisor : null;
        const advisor = advisorId ? await User.findOne({ ...filter, _id: advisorId }) : null;
        const others = await User.find(advisor ? { ...filter, _id: { $nin: [req.user._id, advisor._id] } } : filter)
            .sort({ fullName: 1 })
            .limit(advisor ? SEARCH_LIMIT - 1 : SEARCH_LIMIT);
        const people = [
            ...(advisor ? [{ ...toPerson(advisor), isYourAdvisor: true }] : []),
            ...others.map(toPerson),
        ];
        return res.json({ people });
    } catch (error) {
        return next(error);
    }
}

// How many people a group holds, so the coordinator knows before sending.
export async function countAudience(req, res, next) {
    try {
        const audience = parseAudience(req.query.audience, req.user);
        if (audience === "selected") throw httpError(400, "Count specific people on the page.");
        const { users } = await resolveRecipients({ audience, advisorId: req.query.advisorId, sender: req.user });
        return res.json({ count: users.length });
    } catch (error) {
        return next(error);
    }
}

export async function sendMessage(req, res, next) {
    try {
        const subject = parseText(req.body?.subject, "subject", SUBJECT_MAX);
        const body = parseText(req.body?.body, "message", BODY_MAX);
        const audience = parseAudience(req.body?.audience, req.user);
        const { users, advisor } = await resolveRecipients({
            audience,
            advisorId: req.body?.advisorId,
            recipientIds: req.body?.recipientIds,
            sender: req.user,
        });

        if (users.length === 0) {
            throw httpError(409, advisor
                ? `${advisor._id.equals(req.user._id) ? "You have" : `${advisor.fullName} has`} no active advising students, so nothing was sent.`
                : "Nobody is in this group yet, so nothing was sent.");
        }

        const message = await AdvisingMessage.create({
            sender: req.user._id,
            senderName: req.user.fullName,
            senderEmail: req.user.email,
            subject,
            body,
            audience,
            advisor: advisor?._id ?? null,
            advisorName: advisor?.fullName ?? null,
            deliveries: users.map((user) => ({ recipient: user._id, ...toPerson(user) })),
        });

        const results = await deliverAll(users, (user) => notifyUser(user, {
            // The coordinator's type is kept so earlier notifications read the same.
            type: req.user.role === "coordinator" ? "coordinator_message" : "message",
            title: subject,
            message: body,
            sender: req.user,
            relatedResource: "AdvisingMessage",
            relatedResourceId: message._id,
        }));

        message.deliveries.forEach((delivery, index) => {
            delivery.notificationCreated = results[index].notificationCreated;
            delivery.emailSent = results[index].emailSent;
            delivery.emailPreviewUrl = results[index].emailPreviewUrl;
        });
        await message.save();

        const summary = toSummary(message);
        const people = summary.recipientCount === 1 ? "1 person" : `${summary.recipientCount} people`;
        const failed = summary.failedCount === 0
            ? ""
            : ` ${summary.failedCount === 1 ? "1 of them" : `${summary.failedCount} of them`} could not be fully reached; the message shows who.`;

        return res.status(201).json({ message: `Message sent to ${people}.${failed}`, sentMessage: summary });
    } catch (error) {
        return next(error);
    }
}

/**
 * Answers a message the user received. It goes only to that message's sender, who must still be
 * active. Being a recipient is checked from the stored deliveries, never from the client.
 */
export async function replyToMessage(req, res, next) {
    try {
        const body = parseText(req.body?.body, "reply", BODY_MAX);
        const original = await AdvisingMessage.findById(parseId(req.params.id, "message"));
        const received = original?.deliveries.some((delivery) => String(delivery.recipient) === String(req.user._id));
        if (!received) throw httpError(404, "You can only reply to a message you received.");

        const recipient = await User.findById(original.sender);
        if (!recipient?.isActive) throw httpError(409, `${original.senderName} can no longer receive messages, so the reply was not sent.`);

        const subject = (/^re:/i.test(original.subject) ? original.subject : `Re: ${original.subject}`).slice(0, SUBJECT_MAX);
        const reply = await AdvisingMessage.create({
            sender: req.user._id,
            senderName: req.user.fullName,
            senderEmail: req.user.email,
            subject,
            body,
            audience: "reply",
            replyTo: original._id,
            deliveries: [{ recipient: recipient._id, ...toPerson(recipient) }],
        });

        const result = await notifyUser(recipient, {
            type: "message_reply",
            title: subject,
            message: body,
            sender: req.user,
            relatedResource: "AdvisingMessage",
            relatedResourceId: reply._id,
        });
        Object.assign(reply.deliveries[0], {
            notificationCreated: result.notificationCreated,
            emailSent: result.emailSent,
            emailPreviewUrl: result.emailPreviewUrl,
        });
        await reply.save();

        return res.status(201).json({ message: `Reply sent to ${recipient.fullName}.`, sentMessage: toSummary(reply) });
    } catch (error) {
        return next(error);
    }
}

/** Search active users for a direct conversation, by GUC email or display name. */
export async function searchConversationPeople(req, res, next) {
    try {
        const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
        if (q.length < 2) throw httpError(400, "Enter at least two characters to search for a person.");
        const pattern = new RegExp(escapeRegex(q), "i");
        const people = await User.find({
            _id: { $ne: req.user._id },
            isActive: true,
            $or: [{ email: pattern }, { fullName: pattern }],
        })
            .sort({ fullName: 1 })
            .limit(SEARCH_LIMIT);
        return res.json({ people: people.map(toPerson) });
    } catch (error) {
        return next(error);
    }
}

/** List the current participant's direct conversations with persisted unread counts. */
export async function listConversations(req, res, next) {
    try {
        const conversations = await Conversation.find({ "participants.user": req.user._id })
            .sort({ lastMessageAt: -1, updatedAt: -1 })
            .limit(CONVERSATION_LIMIT)
            .populate("participants.user", "fullName email role studentType studentId isActive")
            .populate("lastMessage", "sender senderName body createdAt");

        const blocks = await MessageBlock.find({
            $or: [{ blocker: req.user._id }, { blocked: req.user._id }],
        }).select("blocker blocked");
        const blockLookup = new Set(blocks.map((block) => `${block.blocker}:${block.blocked}`));
        const items = conversations.map((conversation) => {
            const ownState = conversation.participants.find((participant) => String(participant.user?._id ?? participant.user) === String(req.user._id));
            const peer = conversation.participants.find((participant) => String(participant.user?._id ?? participant.user) !== String(req.user._id))?.user;
            const blockedByMe = peer && blockLookup.has(`${req.user._id}:${peer._id}`);
            const blockedYou = peer && blockLookup.has(`${peer._id}:${req.user._id}`);
            return {
                _id: conversation._id,
                peer: peer ? toPerson(peer) : null,
                lastMessage: conversation.lastMessage ? directMessageView(conversation.lastMessage) : null,
                lastMessageAt: conversation.lastMessageAt,
                unreadCount: ownState?.unreadCount ?? 0,
                blockedByMe: Boolean(blockedByMe),
                blockedYou: Boolean(blockedYou),
                peerActive: Boolean(peer?.isActive),
                canSend: !blockedByMe && !blockedYou && Boolean(peer?.isActive),
            };
        });
        return res.json({ conversations: items });
    } catch (error) {
        return next(error);
    }
}

/** Find the stable pair thread, creating it once if it does not exist. */
export async function openConversation(req, res, next) {
    try {
        const recipientId = parseId(req.body?.recipientId, "recipient");
        if (String(recipientId) === String(req.user._id)) throw httpError(400, "You can't start a conversation with yourself.");
        const recipient = await User.findOne({ _id: recipientId, isActive: true });
        if (!recipient) throw httpError(404, "That person is not available for direct messages.");

        const pair = pairFor(req.user._id, recipient._id);
        let conversation = await Conversation.findOne({ pairKey: pair.pairKey });
        let created = false;
        if (!conversation) {
            try {
                [conversation] = await Conversation.create([{
                    ...pair,
                    participants: [
                        { user: pair.participantLow, unreadCount: 0 },
                        { user: pair.participantHigh, unreadCount: 0 },
                    ],
                }]);
                created = true;
            } catch (error) {
                if (error.code !== 11000) throw error;
                conversation = await Conversation.findOne({ pairKey: pair.pairKey });
            }
        }
        if (!conversation) throw httpError(500, "The conversation could not be opened.");

        await conversation.populate("lastMessage", "sender senderName body createdAt");
        const state = await blockState(req.user._id, recipient._id);
        return res.status(created ? 201 : 200).json({
            conversation: {
                _id: conversation._id,
                peer: toPerson(recipient),
                lastMessage: conversation.lastMessage ? directMessageView(conversation.lastMessage) : null,
                lastMessageAt: conversation.lastMessageAt,
                unreadCount: conversationParticipant(conversation, req.user._id)?.unreadCount ?? 0,
                ...state,
                peerActive: true,
            },
        });
    } catch (error) {
        return next(error);
    }
}

/** Read the newest thread page. Older pages can be requested with `before=<messageId>`. */
export async function getConversation(req, res, next) {
    try {
        const conversation = await requireConversationParticipant(parseId(req.params.id, "conversation"), req.user._id);
        await conversation.populate("lastMessage", "sender senderName body createdAt");
        const peerId = otherParticipantId(conversation, req.user._id);
        const peer = await User.findById(peerId).select("fullName email role studentType studentId isActive");
        const state = await blockState(req.user._id, peerId);
        const requestedLimit = Number.parseInt(req.query.limit, 10);
        const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), THREAD_PAGE_SIZE) : THREAD_PAGE_SIZE;
        const filter = { conversation: conversation._id };

        if (req.query.before !== undefined) {
            const beforeId = parseId(req.query.before, "message");
            const before = await AdvisingMessage.findOne({ _id: beforeId, conversation: conversation._id }).select("createdAt");
            if (!before) throw httpError(404, "That message was not found in this conversation.");
            filter.$or = [
                { createdAt: { $lt: before.createdAt } },
                { createdAt: before.createdAt, _id: { $lt: before._id } },
            ];
        }

        let messages = await AdvisingMessage.find(filter)
            .sort({ createdAt: -1, _id: -1 })
            .limit(limit + 1);
        const hasMore = messages.length > limit;
        messages = messages.slice(0, limit).reverse();
        return res.json({
            conversation: conversationSummary(conversation, req.user._id, peer, conversation.lastMessage, state),
            messages: messages.map(directMessageView),
            hasMore,
        });
    } catch (error) {
        return next(error);
    }
}

/** Send a direct message and update the recipient's unread counter atomically. */
export async function sendConversationMessage(req, res, next) {
    let session;
    try {
        const conversationId = parseId(req.params.id, "conversation");
        const body = parseText(req.body?.body, "message", BODY_MAX);
        const initial = await requireConversationParticipant(conversationId, req.user._id);
        const recipientId = otherParticipantId(initial, req.user._id);
        const recipient = await User.findOne({ _id: recipientId, isActive: true });
        if (!recipient) throw httpError(409, "This person can no longer receive direct messages.");
        const state = await blockState(req.user._id, recipientId);
        if (!state.canSend) throw httpError(403, state.blockedByMe
            ? "Unblock this person before sending another message."
            : "This person has blocked direct messages from you.");

        session = await mongoose.startSession();
        let message;
        await session.withTransaction(async () => {
            const conversation = await Conversation.findOne({ _id: conversationId, "participants.user": req.user._id }).session(session);
            if (!conversation) throw httpError(404, "This conversation was not found.");
            const latestBlock = await MessageBlock.exists({
                $or: [
                    { blocker: req.user._id, blocked: recipientId },
                    { blocker: recipientId, blocked: req.user._id },
                ],
            }).session(session);
            if (latestBlock) throw httpError(403, "Direct messages between you and this person are blocked.");
            const activeRecipient = await User.findOne({ _id: recipientId, isActive: true }).session(session);
            if (!activeRecipient) throw httpError(409, "This person can no longer receive direct messages.");

            message = new AdvisingMessage({
                sender: req.user._id,
                senderName: req.user.fullName,
                senderEmail: req.user.email,
                subject: "Direct message",
                body,
                audience: "direct",
                conversation: conversation._id,
                deliveries: [{ recipient: recipientId, ...toPerson(activeRecipient) }],
            });
            await message.save({ session });
            const update = await Conversation.updateOne(
                { _id: conversation._id, "participants.user": req.user._id },
                {
                    $set: {
                        lastMessage: message._id,
                        lastMessageAt: message.createdAt,
                        lastMessagePreview: body.replace(/\s+/g, " ").slice(0, 200),
                    },
                    $inc: { "participants.$[recipient].unreadCount": 1 },
                },
                { session, arrayFilters: [{ "recipient.user": recipientId }] }
            );
            if (update.matchedCount !== 1) throw httpError(404, "This conversation was not found.");
        });

        const delivery = await notifyUser(recipient, {
            type: "direct_message",
            title: `New message from ${req.user.fullName}`,
            message: `${req.user.fullName} sent you a direct message. Open Conversations to read and reply.`,
            sender: req.user,
            relatedResource: "Conversation",
            relatedResourceId: conversationId,
        });
        return res.status(201).json({
            message: directMessageView(message),
            delivery: { notificationCreated: delivery.notificationCreated, emailSent: delivery.emailSent },
        });
    } catch (error) {
        return next(error);
    } finally {
        await session?.endSession();
    }
}

/**
 * Mark all messages currently in the thread as read for the signed-in participant, and the inbox
 * notifications those messages created, so the bell and the conversation agree.
 */
export async function markConversationRead(req, res, next) {
    let session;
    try {
        const conversationId = parseId(req.params.id, "conversation");
        session = await mongoose.startSession();
        let unreadCount = 0;
        let notificationsRead = 0;
        await session.withTransaction(async () => {
            const conversation = await Conversation.findOne({ _id: conversationId, "participants.user": req.user._id }).session(session);
            if (!conversation) throw httpError(404, "This conversation was not found.");
            const latest = await AdvisingMessage.findOne({ conversation: conversationId }).sort({ createdAt: -1, _id: -1 }).session(session);
            const update = await Conversation.updateOne(
                { _id: conversationId, "participants.user": req.user._id },
                {
                    $set: {
                        "participants.$[reader].unreadCount": 0,
                        "participants.$[reader].lastReadAt": latest?.createdAt ?? new Date(),
                        "participants.$[reader].lastReadMessage": latest?._id ?? null,
                    },
                },
                { session, arrayFilters: [{ "reader.user": req.user._id }] }
            );
            if (update.matchedCount !== 1) throw httpError(404, "This conversation was not found.");
            const notifications = await Notification.updateMany(
                { recipient: req.user._id, type: "direct_message", relatedResource: "Conversation", relatedResourceId: conversationId, isRead: { $ne: true } },
                { $set: { isRead: true, readAt: new Date() } },
                { session }
            );
            notificationsRead = notifications.modifiedCount;
        });
        return res.json({ conversationId, unreadCount, notificationsRead });
    } catch (error) {
        return next(error);
    } finally {
        await session?.endSession();
    }
}

export async function listMessageBlocks(req, res, next) {
    try {
        const blocks = await MessageBlock.find({ blocker: req.user._id }).sort({ createdAt: -1 }).populate("blocked", "fullName email role studentType studentId isActive");
        return res.json({ people: blocks.filter((block) => block.blocked).map((block) => ({ ...toPerson(block.blocked), blockedAt: block.createdAt })) });
    } catch (error) {
        return next(error);
    }
}

export async function blockMessageUser(req, res, next) {
    try {
        const userId = parseId(req.params.userId, "person");
        if (String(userId) === String(req.user._id)) throw httpError(400, "You can't block yourself.");
        const person = await User.findOne({ _id: userId, isActive: true });
        if (!person) throw httpError(404, "That person is not available.");
        let created = false;
        try {
            await MessageBlock.create({ blocker: req.user._id, blocked: userId });
            created = true;
        } catch (error) {
            if (error.code !== 11000) throw error;
        }
        return res.status(created ? 201 : 200).json({ message: created ? "This person is blocked." : "This person was already blocked.", blocked: true, user: toPerson(person) });
    } catch (error) {
        return next(error);
    }
}

export async function unblockMessageUser(req, res, next) {
    try {
        const userId = parseId(req.params.userId, "person");
        const removed = await MessageBlock.deleteOne({ blocker: req.user._id, blocked: userId });
        if (!removed.deletedCount) throw httpError(404, "This person is not on your block list.");
        return res.json({ message: "This person is unblocked.", blocked: false, userId });
    } catch (error) {
        return next(error);
    }
}

export async function reportConversationMessage(req, res, next) {
    try {
        const messageId = parseId(req.body?.messageId, "message");
        const reason = parseText(req.body?.reason, "report reason", 1000);
        const message = await AdvisingMessage.findOne({ _id: messageId, audience: "direct", conversation: { $ne: null } });
        if (!message) throw httpError(404, "That direct message was not found.");
        const conversation = await requireConversationParticipant(message.conversation, req.user._id);
        if (!conversation.participants.some((participant) => String(participant.user) === String(message.sender))) {
            throw httpError(404, "That direct message was not found.");
        }
        if (String(message.sender) === String(req.user._id)) throw httpError(400, "You can't report a message you sent.");
        const report = await MessageReport.create({
            reporter: req.user._id,
            reportedUser: message.sender,
            message: message._id,
            conversation: conversation._id,
            reason,
        }).catch((error) => {
            if (error.code === 11000) throw httpError(409, "You already reported this message.");
            throw error;
        });
        return res.status(201).json({ message: "The message was reported for staff review.", report: { _id: report._id, status: report.status, createdAt: report.createdAt } });
    } catch (error) {
        return next(error);
    }
}

function requireReportReviewer(user) {
    if (!(["coordinator", "administrator"].includes(user.permissionRole))) {
        throw httpError(403, "Only coordinators and administrators can review message reports.");
    }
}

export async function listMessageReports(req, res, next) {
    try {
        requireReportReviewer(req.user);
        const status = req.query.status ?? "pending";
        if (!["pending", "reviewed", "dismissed", "all"].includes(status)) throw httpError(400, "Choose a valid report status.");
        const filter = status === "all" ? {} : { status };
        const reports = await MessageReport.find(filter)
            .sort({ createdAt: 1 })
            .limit(REPORT_LIMIT)
            .populate("reporter", "fullName email role studentType")
            .populate("reportedUser", "fullName email role studentType")
            .populate("reviewedBy", "fullName email role studentType")
            .populate("message", "sender senderName senderEmail body createdAt conversation");
        return res.json({ reports: reports.map((report) => ({
            _id: report._id,
            reporter: report.reporter ? toPerson(report.reporter) : null,
            reportedUser: report.reportedUser ? toPerson(report.reportedUser) : null,
            message: report.message ? directMessageView(report.message) : null,
            reason: report.reason,
            status: report.status,
            reviewNote: report.reviewNote,
            reviewedBy: report.reviewedBy ? toPerson(report.reviewedBy) : null,
            reviewedAt: report.reviewedAt,
            createdAt: report.createdAt,
        })) });
    } catch (error) {
        return next(error);
    }
}

export async function reviewMessageReport(req, res, next) {
    try {
        requireReportReviewer(req.user);
        const reportId = parseId(req.params.reportId, "report");
        const status = req.body?.status;
        if (!["reviewed", "dismissed"].includes(status)) throw httpError(400, "Choose reviewed or dismissed.");
        const reviewNote = typeof req.body?.reviewNote === "string" ? req.body.reviewNote.trim() : "";
        if (reviewNote.length > 1000) throw httpError(400, "The review note can be at most 1000 characters.");
        const report = await MessageReport.findOneAndUpdate(
            { _id: reportId, status: "pending" },
            { $set: { status, reviewNote, reviewedBy: req.user._id, reviewedAt: new Date() } },
            { new: true, runValidators: true }
        );
        if (!report) {
            const exists = await MessageReport.exists({ _id: reportId });
            throw httpError(exists ? 409 : 404, exists ? "This report has already been reviewed." : "This report was not found.");
        }
        return res.json({ message: "The report review was saved.", report: { _id: report._id, status: report.status, reviewNote: report.reviewNote, reviewedAt: report.reviewedAt } });
    } catch (error) {
        return next(error);
    }
}
