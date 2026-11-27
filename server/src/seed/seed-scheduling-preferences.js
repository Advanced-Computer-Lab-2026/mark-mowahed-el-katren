import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import SchedulingPreference from "../models/SchedulingPreference.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { Administrator, Advisor, Student } from "../models/User.js";

/**
 * Seeds scheduling preferences AND a processed advising schedule for FR 57/58 testing.
 * Non-destructive: upserts offerings, schedules and preferences without clearing data.
 *
 * Creates three published offerings in the latest term, a processed advising schedule
 * for Nora, a draft for Karim, and preferences for four advising students.
 *
 * Usage (from /server):
 *   node src/seed/seed-scheduling-preferences.js
 */

async function run() {
    await connectDB();

    const term = await AcademicTerm.findOne().sort({ advisingDeadline: -1 });
    if (!term) throw new Error("No academic terms found. Run seed-courses.js first.");
    console.log(`Using term: ${term.academicYear} ${term.season} (${term._id})`);

    const admin = await Administrator.findOne();
    const advisor = await Advisor.findOne();

    // --- Ensure published offerings exist for this term ---
    let offerings = await CourseOffering.find({ academicTerm: term._id, isPublished: true }).limit(3);

    if (offerings.length < 3) {
        const courseCodes = ["MATH 301", "CSEN 301", "ELCT 301"];
        const courses = await Course.find({ canonicalCode: { $in: courseCodes } });
        if (courses.length < 3) throw new Error(`Need courses ${courseCodes.join(", ")}. Run seed-courses.js first.`);

        const slotTemplates = [
            {
                code: "MATH 301",
                slots: [
                    { type: "lecture", groupNumber: "1", day: "Sunday", startTime: "09:00", endTime: "11:00", room: "C7.301", maxCapacity: 40 },
                    { type: "lecture", groupNumber: "2", day: "Sunday", startTime: "11:00", endTime: "13:00", room: "C7.302", maxCapacity: 40 },
                    { type: "tutorial", groupNumber: "1", day: "Monday", startTime: "09:00", endTime: "11:00", room: "C6.201", maxCapacity: 25 },
                    { type: "tutorial", groupNumber: "2", day: "Monday", startTime: "11:00", endTime: "13:00", room: "C6.202", maxCapacity: 25 },
                ],
            },
            {
                code: "CSEN 301",
                slots: [
                    { type: "lecture", groupNumber: "1", day: "Tuesday", startTime: "09:00", endTime: "11:00", room: "C7.301", maxCapacity: 40 },
                    { type: "tutorial", groupNumber: "1", day: "Wednesday", startTime: "09:00", endTime: "11:00", room: "C6.201", maxCapacity: 25 },
                    { type: "lab", groupNumber: "1", day: "Thursday", startTime: "09:00", endTime: "11:00", room: "Lab 1", maxCapacity: 20 },
                ],
            },
            {
                code: "ELCT 301",
                slots: [
                    { type: "lecture", groupNumber: "1", day: "Wednesday", startTime: "11:00", endTime: "13:00", room: "C7.303", maxCapacity: 40 },
                    { type: "tutorial", groupNumber: "1", day: "Thursday", startTime: "11:00", endTime: "13:00", room: "C6.203", maxCapacity: 25 },
                    { type: "lab", groupNumber: "1", day: "Saturday", startTime: "09:00", endTime: "11:00", room: "Lab 2", maxCapacity: 20 },
                ],
            },
        ];

        for (const template of slotTemplates) {
            const course = courses.find((c) => c.canonicalCode === template.code);
            await CourseOffering.findOneAndUpdate(
                { course: course._id, academicTerm: term._id },
                {
                    $set: {
                        isPublished: true,
                        publishedAt: new Date(),
                        publishedBy: admin?._id ?? null,
                        slots: template.slots,
                        eligibleGroups: [{ major: "CS", semester: 3 }, { major: "DMET", semester: 3 }],
                    },
                    $setOnInsert: {
                        course: course._id,
                        academicTerm: term._id,
                        instructors: [],
                    },
                },
                { upsert: true, new: true, setDefaultsOnInsert: true }
            );
        }
        offerings = await CourseOffering.find({ academicTerm: term._id, isPublished: true }).limit(3);
        console.log(`Created ${offerings.length} published offerings for ${term.academicYear} ${term.season}.`);
    } else {
        console.log(`Using ${offerings.length} existing published offerings for ${term.academicYear} ${term.season}.`);
    }

    // --- Create advising schedules for Nora (processed) and Karim (draft) ---
    const entries = offerings.map((offering) => ({
        offering: offering._id,
        lectureSlot: offering.slots.find((s) => s.type === "lecture")?._id ?? null,
        tutorialSlot: offering.slots.find((s) => s.type === "tutorial")?._id ?? null,
        labSlot: offering.slots.find((s) => s.type === "lab")?._id ?? null,
    }));

    const scheduleTargets = [
        { email: "nora.nabil@student.guc.edu.eg", status: "draft" },
        { email: "karim.samir@student.guc.edu.eg", status: "draft" },
    ];

    for (const { email, status } of scheduleTargets) {
        const student = await Student.findOne({ email });
        if (!student) { console.log(`Skipped schedule for ${email}: student not found.`); continue; }

        await StudentSchedule.findOneAndUpdate(
            { student: student._id, academicTerm: term._id },
            {
                student: student._id,
                academicTerm: term._id,
                scheduleType: "advising",
                scheduleGroup: null,
                selectedCourses: offerings.map((o) => o._id),
                entries,
                status,
                readyForReviewAt: status === "draft" ? null : new Date(),
                readyForReviewBy: status === "draft" ? null : advisor?._id ?? null,
                processedVersion: status === "processed" ? 1 : 0,
                createdBy: advisor?._id ?? null,
                updatedBy: advisor?._id ?? null,
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        console.log(`${email} -> advising schedule "${status}" (${entries.length} courses)`);
    }

    // --- Seed scheduling preferences ---
    const preferenceData = [
        {
            email: "nora.nabil@student.guc.edu.eg",
            preferences: [
                { type: "desired_day_off", priority: 1, day: "Thursday" },
                { type: "preferred_time_range", priority: 2, day: "Sunday", startTime: "09:00", endTime: "13:00" },
                { type: "avoided_time_range", priority: 3, day: "Monday", startTime: "16:00", endTime: "19:00" },
                { type: "preferred_group", priority: 4, groupNumber: "Group 2" },
            ],
            note: "I have a commute from 6th of October, so I prefer morning slots and a day off on Thursday.",
        },
        {
            email: "karim.samir@student.guc.edu.eg",
            preferences: [
                { type: "preferred_day", priority: 1, day: "Sunday" },
                { type: "avoided_day", priority: 2, day: "Saturday" },
                { type: "preferred_time_range", priority: 3, day: "Tuesday", startTime: "10:00", endTime: "14:00" },
            ],
            note: "",
        },
        {
            email: "farah.tarek@student.guc.edu.eg",
            preferences: [
                { type: "desired_day_off", priority: 1, day: "Wednesday" },
                { type: "avoided_time_range", priority: 2, day: "Sunday", startTime: "08:00", endTime: "10:00" },
                { type: "preferred_group", priority: 3, groupNumber: "Group 1" },
                { type: "preferred_day", priority: 4, day: "Monday" },
                { type: "avoided_day", priority: 5, day: "Thursday" },
            ],
            note: "I work part-time on Wednesdays and Thursdays. Early mornings are difficult for me.",
        },
        {
            email: "yassin.adel@student.guc.edu.eg",
            preferences: [],
            note: "No specific preferences, just assign whatever works.",
        },
    ];

    for (const { email, preferences, note } of preferenceData) {
        const student = await Student.findOne({ email });
        if (!student) { console.log(`Skipped preferences for ${email}: student not found.`); continue; }

        await SchedulingPreference.findOneAndUpdate(
            { student: student._id, academicTerm: term._id },
            {
                $set: { preferences, note, submittedAt: new Date() },
                $setOnInsert: { student: student._id, academicTerm: term._id },
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        console.log(`${email} -> ${preferences.length} preferences for ${term.academicYear} ${term.season}`);
    }

    console.log("\nDone. Log in as an advisor to test FR58.");
    console.log("  Nora  -> draft schedule + 4 preferences (draft editor sidebar)");
    console.log("  Karim -> draft schedule + 3 preferences (draft editor sidebar)");
    console.log("  Farah -> 5 preferences (Preferences tab, no schedule)");
    console.log("  Yassin -> note only, no ranked preferences");
}

run()
    .catch((error) => {
        console.error("Seed failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
