// Demo seed for Extra Feature #4: direct messaging across all roles (Members 9 & 3).
//
//   node src/seed/seed-messaging.js            shows target database and dry-run summary
//   node src/seed/seed-messaging.js --yes      creates or resets the messaging demo
//   node src/seed/seed-messaging.js --remove   removes only msg.* users and their conversations
//
// Isolated: its own `msg.*@*.guc.edu.eg` accounts, the conversations they take part in, and their
// blocks, reports and direct-message notifications. Two conversations and the reports' reviewers use
// the shared seed's Nadia Administrator and Mina Coordinator, so run it after `npm run seed`
// (which calls it). Writes documents directly in the shapes the API produces and sends no email.
import dotenv from "dotenv";
import dns from "node:dns";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });
import mongoose from "mongoose";
import AdvisingMessage from "../models/AdvisingMessage.js";
import Conversation from "../models/Conversation.js";
import MessageBlock from "../models/MessageBlock.js";
import MessageReport from "../models/MessageReport.js";
import Notification from "../models/Notification.js";
import User, { Advisor, Student } from "../models/User.js";

const PASSWORD = "Password123!";
const USER_EMAIL_PATTERN = /^msg\.[a-z0-9]+@(student\.)?guc\.edu\.eg$/;
const ADMIN_EMAIL = "nadia.admin@guc.edu.eg";
const COORDINATOR_EMAIL = "mina.coordinator@guc.edu.eg";
const LONG_THREAD_LENGTH = 110;

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Deletes only the msg.* accounts and everything attached to their conversations. */
export async function removeMessagingDemo() {
    const users = await User.find({ email: USER_EMAIL_PATTERN }).select("_id");
    const userIds = users.map((user) => user._id);
    if (!userIds.length) return { removedUsers: 0, removedConversations: 0 };

    const conversations = await Conversation.find({ "participants.user": { $in: userIds } }).select("_id");
    const conversationIds = conversations.map((conversation) => conversation._id);

    await MessageReport.deleteMany({ $or: [{ conversation: { $in: conversationIds } }, { reporter: { $in: userIds } }, { reportedUser: { $in: userIds } }] });
    await MessageBlock.deleteMany({ $or: [{ blocker: { $in: userIds } }, { blocked: { $in: userIds } }] });
    await AdvisingMessage.deleteMany({ conversation: { $in: conversationIds } });
    await Notification.deleteMany({ $or: [{ recipient: { $in: userIds } }, { relatedResource: "Conversation", relatedResourceId: { $in: conversationIds } }] });
    await Conversation.deleteMany({ _id: { $in: conversationIds } });
    await User.deleteMany({ _id: { $in: userIds } });

    return { removedUsers: userIds.length, removedConversations: conversationIds.length };
}

function delivery(user) {
    return {
        recipient: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        studentType: user.studentType,
        studentId: user.studentId,
        notificationCreated: true,
        emailSent: false,
    };
}

/**
 * One two-person conversation as the API would have left it. `lines` are `[sender, body, at]` in
 * time order. `unread` maps a participant's id to how many of the newest messages from the other
 * person they haven't read yet; each of those also gets its inbox notification, like notifyUser.
 */
async function buildConversation(first, second, lines, unread = {}) {
    const ids = [String(first._id), String(second._id)].sort();
    const conversation = await Conversation.create({
        participantLow: ids[0],
        participantHigh: ids[1],
        pairKey: `${ids[0]}:${ids[1]}`,
        participants: [{ user: ids[0], unreadCount: 0 }, { user: ids[1], unreadCount: 0 }],
    });

    const messages = [];
    for (const [sender, body, at] of lines) {
        const recipient = String(sender._id) === String(first._id) ? second : first;
        const message = new AdvisingMessage({
            sender: sender._id,
            senderName: sender.fullName,
            senderEmail: sender.email,
            subject: "Direct message",
            body,
            audience: "direct",
            conversation: conversation._id,
            deliveries: [delivery(recipient)],
            createdAt: at,
            updatedAt: at,
        });
        await message.save({ timestamps: false });
        messages.push(message);
    }

    const participants = [first, second].map((person) => {
        const count = unread[String(person._id)] ?? 0;
        const fromOther = messages.filter((message) => String(message.sender) !== String(person._id));
        const unreadMessages = count ? fromOther.slice(-count) : [];
        const firstUnread = unreadMessages[0];
        const read = firstUnread ? messages.slice(0, messages.indexOf(firstUnread)) : messages;
        const lastRead = read[read.length - 1] ?? null;
        return { person, unreadMessages, entry: { user: person._id, unreadCount: unreadMessages.length, lastReadAt: lastRead?.createdAt ?? null, lastReadMessage: lastRead?._id ?? null } };
    });

    const last = messages[messages.length - 1];
    conversation.set({
        participants: participants.map((participant) => participant.entry).sort((a, b) => (String(a.user) < String(b.user) ? -1 : 1)),
        lastMessage: last._id,
        lastMessageAt: last.createdAt,
        lastMessagePreview: last.body.replace(/\s+/g, " ").slice(0, 200),
    });
    await conversation.save();

    for (const { person, unreadMessages } of participants) {
        for (const message of unreadMessages) {
            const sender = String(message.sender) === String(first._id) ? first : second;
            const notification = new Notification({
                recipient: person._id,
                type: "direct_message",
                title: `New message from ${sender.fullName}`,
                message: `${sender.fullName} sent you a direct message. Open Conversations to read and reply.`,
                sender: sender._id,
                senderName: sender.fullName,
                senderEmail: sender.email,
                senderRole: sender.role,
                relatedResource: "Conversation",
                relatedResourceId: conversation._id,
                createdAt: message.createdAt,
                updatedAt: message.createdAt,
            });
            await notification.save({ timestamps: false });
        }
    }

    return { conversation, messages };
}

/** Seeds a ready-to-demonstrate set of conversations, a block, reports and a deactivated account. */
export async function seedMessagingDemo() {
    await removeMessagingDemo();

    const [admin, coordinator] = await Promise.all([
        User.findOne({ email: ADMIN_EMAIL }),
        User.findOne({ email: COORDINATOR_EMAIL }),
    ]);
    if (!admin || !coordinator) throw new Error(`The messaging demo needs ${ADMIN_EMAIL} and ${COORDINATOR_EMAIL}; run npm run seed first.`);

    const passwordHash = await User.hashPassword(PASSWORD);
    const now = Date.now();
    const ago = (days, minutes = 0) => new Date(now - days * DAY - minutes * MINUTE);

    const [advisor, otherAdvisor] = await Advisor.create([
        { fullName: "Tarek Fathy", email: "msg.advisor@guc.edu.eg", passwordHash, inAdvisingSystem: true, addedAt: ago(30), addedBy: coordinator._id },
        { fullName: "Rana Said", email: "msg.advisor2@guc.edu.eg", passwordHash, inAdvisingSystem: true, addedAt: ago(30), addedBy: coordinator._id },
    ]);
    const studentBase = { passwordHash, currentSemester: 5, major: "CS", gpa: 3.1 };
    const [student, classmate, outsider, inactive] = await Student.create([
        {
            ...studentBase,
            fullName: "Laila Mostafa",
            email: "msg.student@student.guc.edu.eg",
            studentId: "70-90301",
            studentType: "advising",
            advisor: advisor._id,
            advisorHistory: [{ advisor: advisor._id, assignedAt: ago(30), assignedBy: coordinator._id }],
        },
        { ...studentBase, fullName: "Youssef Hamdy", email: "msg.classmate@student.guc.edu.eg", studentId: "70-90302", studentType: "normal" },
        { ...studentBase, fullName: "Omar Khaled", email: "msg.outsider@student.guc.edu.eg", studentId: "70-90303", studentType: "normal" },
        {
            ...studentBase,
            fullName: "Hana Adel",
            email: "msg.inactive@student.guc.edu.eg",
            studentId: "70-90304",
            studentType: "normal",
            isActive: false,
            deactivatedAt: ago(1),
            deactivatedBy: admin._id,
        },
    ]);

    // 1. Waiting for the advisor: the question from the presentation, unread on Tarek's side.
    const withAdvisor = await buildConversation(student, advisor, [
        [advisor, "Your draft timetable for the spring term is ready. Please review it when you can.", ago(2, 120)],
        [student, "Thank you, I'm looking at it now.", ago(2, 95)],
        [student, "Could we discuss the Tuesday lab before I finish my review?", ago(0, 25)],
    ], { [String(advisor._id)]: 1 });

    // 2. A student reaching an administrator; Nadia's answer is unread for Laila.
    const withAdmin = await buildConversation(student, admin, [
        [student, "Hello, my profile shows an old phone number. Who can correct it?", ago(1, 300)],
        [admin, "I can update it for you. Is it the number on your profile page?", ago(0, 40)],
    ], { [String(student._id)]: 1 });

    // 3. A long study-group chat, so "Load earlier messages" appears (the newest 100 load first).
    const topics = ["the CSEN 501 sheet", "tomorrow's tutorial", "the lab report", "the quiz", "the project milestone"];
    const studyLines = Array.from({ length: LONG_THREAD_LENGTH }, (_, index) => {
        const from = index % 2 === 0 ? classmate : student;
        const body = index === 0 ? "Hi Laila, shall we study together this week?" : `Message ${index + 1}: notes on ${topics[index % topics.length]}.`;
        return [from, body, ago(6, (LONG_THREAD_LENGTH - index) * 30)];
    });
    studyLines.splice(40, 0, [classmate, "Join my channel for free answers: bit.ly/not-a-real-link", ago(6, 1900)]);
    studyLines.sort((a, b) => a[2] - b[2]);
    const study = await buildConversation(student, classmate, studyLines);

    // 4. Blocked: Omar pressured Laila, she blocked him and reported his last message.
    const withOutsider = await buildConversation(student, outsider, [
        [outsider, "Can you send me your lab answers?", ago(1, 200)],
        [student, "No, sorry. We have to do the lab on our own.", ago(1, 190)],
        [outsider, "Send them now or I'll tell everyone you copied.", ago(1, 185)],
    ]);
    await MessageBlock.create({ blocker: student._id, blocked: outsider._id, createdAt: ago(1, 180) });
    const threat = withOutsider.messages[2];
    await MessageReport.create({
        reporter: student._id,
        reportedUser: outsider._id,
        message: threat._id,
        conversation: withOutsider.conversation._id,
        reason: "He is threatening me to get my lab answers.",
        createdAt: ago(1, 178),
    });

    // 5. An earlier report that staff already decided, so the Dismissed filter has something.
    const linkMessage = study.messages.find((message) => message.body.includes("bit.ly"));
    await MessageReport.create({
        reporter: student._id,
        reportedUser: classmate._id,
        message: linkMessage._id,
        conversation: study.conversation._id,
        reason: "Looks like a spam link.",
        status: "dismissed",
        reviewNote: "A study link between classmates; no action needed.",
        reviewedBy: coordinator._id,
        reviewedAt: ago(5),
        createdAt: ago(6),
    });

    // 6. A deactivated classmate: the history stays readable, new messages can't be sent.
    await buildConversation(student, inactive, [
        [inactive, "Do you have the slides from Sunday's lecture?", ago(3, 60)],
        [student, "Yes, I'll share them in class.", ago(3, 50)],
    ]);

    // 7. Two advisors who are colleagues; nobody else can open it.
    await buildConversation(advisor, otherAdvisor, [
        [otherAdvisor, "Could you cover my office hours on Thursday?", ago(1, 30)],
        [advisor, "Yes, from 10 to 12 works for me.", ago(1, 10)],
    ]);

    return { student, advisor, otherAdvisor, classmate, outsider, inactive, withAdvisor, withAdmin };
}

function summarizeCli() {
    console.log("\nMessaging demo ready (password Password123!):");
    console.log("  msg.student@student.guc.edu.eg   Laila Mostafa, advising student (1 unread from Nadia, Omar blocked, long chat)");
    console.log("  msg.advisor@guc.edu.eg           Tarek Fathy, Laila's advisor (1 unread question from Laila)");
    console.log("  msg.advisor2@guc.edu.eg          Rana Said, advisor with no link to Laila");
    console.log("  msg.outsider@student.guc.edu.eg  Omar Khaled, blocked by Laila; his message is reported");
    console.log("  msg.classmate@student.guc.edu.eg Youssef Hamdy, 111-message study chat with Laila");
    console.log("  msg.inactive@student.guc.edu.eg  Hana Adel, deactivated (cannot sign in)");
    console.log("  Reports: 1 waiting and 1 dismissed, for mina.coordinator@guc.edu.eg and nadia.admin@guc.edu.eg");
}

async function runCli() {
    const args = new Set(process.argv.slice(2));
    const apply = args.has("--yes");
    const remove = args.has("--remove");

    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) {
        console.error("MONGO_URI is not set in server/.env.");
        process.exit(1);
    }

    console.log(`Target database URI: ${uri.replace(/\/\/([^:@]+):([^@]+)@/, "//$1:***@")}`);

    if (!apply && !remove) {
        console.log("\nDry-run mode (no database changes made).");
        console.log("Will create/reset only msg.* users, their conversations, blocks, reports and direct-message notifications.");
        console.log("\nRun with --yes to apply, or --remove to clean up.");
        return;
    }

    dns.setDefaultResultOrder("ipv4first");
    await mongoose.connect(uri);
    try {
        if (remove) {
            console.log("Removed messaging demo fixtures:", await removeMessagingDemo());
            return;
        }
        await seedMessagingDemo();
        summarizeCli();
    } finally {
        await mongoose.disconnect();
    }
}

const thisFile = path.resolve(fileURLToPath(import.meta.url));
if (process.argv[1] && path.resolve(process.argv[1]) === thisFile) {
    runCli().catch((error) => {
        console.error("seed-messaging failed:", error);
        process.exit(1);
    });
}
