import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import AcademicTerm from "../models/AcademicTerm.js";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { Student, Advisor } from "../models/User.js";

/**
 * Test helper for Req 31 (advising students) until the Req 62-82 draft editor exists.
 * Non-destructive: upserts one advising schedule per student for the latest term.
 *
 * Usage (from /server):
 *   node src/seed/seed-advising-schedules.js [noraStatus] [karimStatus]
 * Defaults: Nora = ready_for_student_review, Karim = draft.
 * Valid statuses: draft | ready_for_student_review | processed
 */
const VALID = ["draft", "ready_for_student_review", "processed"];
const [noraStatus = "ready_for_student_review", karimStatus = "draft"] = process.argv.slice(2);

async function run() {
    for (const status of [noraStatus, karimStatus]) {
        if (!VALID.includes(status)) throw new Error(`Invalid status "${status}". Use: ${VALID.join(", ")}`);
    }

    await connectDB();

    const publishedOffering = await CourseOffering.findOne({ isPublished: true });
    if (!publishedOffering) throw new Error("No published offerings found. Run seed-courses.js first.");

    const term = await AcademicTerm.findById(publishedOffering.academicTerm);
    if (!term) throw new Error("No academic term found for published offerings.");

    const offerings = await CourseOffering.find({ academicTerm: term._id, isPublished: true }).limit(3);

    const entries = offerings.map((offering) => ({
        offering: offering._id,
        lectureSlot: offering.slots.find((s) => s.type === "lecture")?._id ?? null,
        tutorialSlot: offering.slots.find((s) => s.type === "tutorial")?._id ?? null,
        labSlot: offering.slots.find((s) => s.type === "lab")?._id ?? null,
    }));

    const advisor = await Advisor.findOne();
    const targets = [
        ["nora.nabil@student.guc.edu.eg", noraStatus],
        ["karim.samir@student.guc.edu.eg", karimStatus],
    ];

    for (const [email, status] of targets) {
        const student = await Student.findOne({ email });
        if (!student) {
            console.log(`Skipped ${email}: student not found.`);
            continue;
        }

        await StudentSchedule.findOneAndUpdate(
            { student: student._id, academicTerm: term._id },
            {
                student: student._id,
                academicTerm: term._id,
                scheduleType: "advising",
                scheduleGroup: null,
                entries,
                status,
                readyForReviewAt: status === "draft" ? null : new Date(),
                readyForReviewBy: status === "draft" ? null : advisor?._id ?? null,
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        console.log(`${email} -> advising schedule "${status}" (${entries.length} courses)`);
    }
}

run()
    .catch((error) => {
        console.error("Seed failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
