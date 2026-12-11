import "dotenv/config";
import dns from "node:dns";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import {
    Administrator,
    Advisor,
    Coordinator,
    Student,
    default as User,
} from "../models/User.js";
import CalendarConnection from "../models/CalendarConnection.js";
import CalendarOAuthState from "../models/CalendarOAuthState.js";
import GraduationPlan from "../models/GraduationPlan.js";
import ExitExamRequest from "../models/ExitExamRequest.js";
import AdvisingMessage from "../models/AdvisingMessage.js";
import Conversation from "../models/Conversation.js";
import MessageBlock from "../models/MessageBlock.js";
import MessageReport from "../models/MessageReport.js";
import Notification from "../models/Notification.js";
import { seedAdvisorAiDemo } from "./seed-advisor-ai.js";
import { seedMessagingDemo } from "./seed-messaging.js";

const TEST_PASSWORD = "Password123!";

// Match the API's resolver workaround for Atlas SRV lookups on Windows.
dns.setServers(["8.8.8.8", "1.1.1.1"]);

async function seed() {
    await connectDB();

    const passwordHash = await User.hashPassword(TEST_PASSWORD);

    // Calendar credentials belong to user IDs and must not survive a user reset.
    await CalendarConnection.deleteMany({});
    await CalendarOAuthState.deleteMany({});
    await GraduationPlan.deleteMany({});
    await ExitExamRequest.deleteMany({});
    // Direct conversations are between user IDs too, so none survive the reset below.
    await MessageReport.deleteMany({});
    await MessageBlock.deleteMany({});
    await Conversation.deleteMany({});
    await AdvisingMessage.deleteMany({ audience: "direct" });
    await Notification.deleteMany({ type: "direct_message" });

    // This step's seed is intentionally repeatable and clears the users collection.
    await User.deleteMany({});

    const coordinator = await Coordinator.create({
        fullName: "Mina Coordinator",
        email: "mina.coordinator@guc.edu.eg",
        passwordHash,
    });

    const administrator = await Administrator.create({
        fullName: "Nadia Administrator",
        email: "nadia.admin@guc.edu.eg",
        passwordHash,
    });

    const advisorData = [
        ["Ahmed Advisor", "ahmed.advisor@guc.edu.eg", true],
        ["Mariam Advisor", "mariam.advisor@guc.edu.eg", true],
        ["Omar Advisor", "omar.advisor@guc.edu.eg", true],
        ["Salma Advisor", "salma.advisor@guc.edu.eg", true],
        ["Youssef Advisor", "youssef.advisor@guc.edu.eg", true]
    ];

    const advisors = await Advisor.create(
        advisorData.map(([fullName, email, inAdvisingSystem]) => ({
            fullName,
            email,
            passwordHash,
            inAdvisingSystem,
            addedAt: inAdvisingSystem ? new Date() : null,
            addedBy: inAdvisingSystem ? coordinator._id : null,
        }))
    );

    const advisingStudentData = [
        ["Nora Nabil", "nora.nabil@student.guc.edu.eg", "64-12345", 3, "CS", 3.42, true, 0],
        ["Karim Samir", "karim.samir@student.guc.edu.eg", "64-12346", 3, "CS", 3.71, true, 1],
        ["Farah Tarek", "farah.tarek@student.guc.edu.eg", "65-22341", 4, "DMET", 2.85, true, 2],
        ["Yassin Adel", "yassin.adel@student.guc.edu.eg", "65-22342", 5, "CS", 3.69, true, 3],
        ["Maya Hany", "maya.hany@student.guc.edu.eg", "66-32341", 5, "DMET", 3.7, true, 4],
        ["Adam Fady", "adam.fady@student.guc.edu.eg", "66-32342", 6, "CS", 3.15, true, 0],
        ["Jana Wael", "jana.wael@student.guc.edu.eg", "67-42341", 7, "DMET", 3.92, true, 1],
        ["Seif Ashraf", "seif.ashraf@student.guc.edu.eg", "67-42342", 8, "CS", 3.28, false, 2],
        ["Lina Hossam", "lina.hossam@student.guc.edu.eg", "68-52341", 9, "DMET", 3.61, true, null],
        ["Ziad Mostafa", "ziad.mostafa@student.guc.edu.eg", "68-52342", 10, "CS", 3.75, false, 4],
    ];

    const advisingStudents = advisingStudentData.map(
        ([fullName, email, studentId, currentSemester, major, gpa, isActive, advisorIndex]) => {
            const advisor = advisorIndex === null ? null : advisors[advisorIndex];
            const assignedAt = new Date();

            return {
                fullName,
                email,
                passwordHash,
                studentId,
                studentType: "advising",
                currentSemester,
                major,
                gpa,
                isActive,
                deactivatedAt: isActive ? null : assignedAt,
                deactivatedBy: isActive ? null : administrator._id,
                advisor: advisor?._id ?? null,
                advisorHistory: advisor
                    ? [{ advisor: advisor._id, assignedAt, assignedBy: coordinator._id }]
                    : [],
            };
        }
    );

    const normalStudentData = [
        ["Nora Normal", "nora.normal@student.guc.edu.eg", "69-62341", 3, "CS", 2.95],
        ["Hassan Normal", "hassan.normal@student.guc.edu.eg", "69-62342", 6, "CS", 3.55],
    ];

    const normalStudents = normalStudentData.map(
        ([fullName, email, studentId, currentSemester, major, gpa]) => ({
            fullName,
            email,
            passwordHash,
            studentId,
            studentType: "normal",
            currentSemester,
            major,
            gpa,
        })
    );

    await Student.create([...advisingStudents, ...normalStudents]);

    // Advisor AI schedule-examples demo (its own users, AIEX courses and the Spring 2030/2031 term).
    // It replaces only its own fixtures, so the user reset above does not leave its drafts orphaned.
    const aiDemo = await seedAdvisorAiDemo();

    // Direct messaging demo (its own msg.* users, plus conversations with Nadia and reports for Mina).
    await seedMessagingDemo();

    console.log("Seed complete.");
    console.log("Created 10 advising students, 2 normal students, 5 advisors, 1 coordinator, and 1 administrator.");
    console.log(
        `Advisor AI demo: ai.advisor@guc.edu.eg and ai.coordinator@guc.edu.eg, students ${aiDemo.yara.fullName} `
        + `(${aiDemo.yara.studentId}) and ${aiDemo.ziad.fullName} (${aiDemo.ziad.studentId}), AIEX 501-504 in Spring 2030/2031.`,
    );
    console.log("Messaging demo: msg.student@student.guc.edu.eg (Laila), msg.advisor@guc.edu.eg (Tarek), msg.advisor2@guc.edu.eg (Rana), msg.outsider@student.guc.edu.eg (Omar, blocked), msg.classmate@student.guc.edu.eg (Youssef); reports for Mina and Nadia.");
    console.log(`Shared development password: ${TEST_PASSWORD}`);
    console.log("The users collection, direct conversations and the Advisor AI and messaging demo fixtures were reset; other collections were untouched.");
}

seed()
    .catch((error) => {
        console.error("Seed failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
