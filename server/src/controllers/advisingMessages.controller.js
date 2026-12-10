import mongoose from "mongoose";
import AdvisingMessage, { MESSAGE_AUDIENCES } from "../models/AdvisingMessage.js";
import User, { Advisor, Student } from "../models/User.js";
import { notifyUser } from "../utils/notifyUser.js";

const SUBJECT_MAX = 160;
const BODY_MAX = 2000;
const SELECTED_MAX = 50;
const SEARCH_LIMIT = 20;
const LIST_LIMIT = 100;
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
        // Sent items: only what this person sent.
        const filter = { sender: req.user._id };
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
        const message = await AdvisingMessage.findOne({ _id: parseId(req.params.id, "message"), sender: req.user._id });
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
