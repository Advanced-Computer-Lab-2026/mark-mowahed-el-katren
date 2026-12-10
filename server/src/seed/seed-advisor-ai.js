// Multi-group demo seed for Extra Feature #5: Advisor AI schedule examples (Members 1 & 10).
//
//   node src/seed/seed-advisor-ai.js            shows target database and dry-run summary
//   node src/seed/seed-advisor-ai.js --yes      creates or resets AI demo fixtures
//   node src/seed/seed-advisor-ai.js --remove   removes only ai.* users, AIEX* courses/offerings, and Spring 2030/2031
//
// Completely isolated: touches only `ai.*@*.guc.edu.eg` demo accounts, `AIEX*` courses,
// and dedicated term `Spring 2030/2031`. Safe to run repeatedly.
import dotenv from "dotenv";
import dns from "node:dns";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env") });
import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import Notification from "../models/Notification.js";
import ScheduleActivity from "../models/ScheduleActivity.js";
import SchedulingPreference from "../models/SchedulingPreference.js";
import StudentSchedule from "../models/StudentSchedule.js";
import User, { Advisor, Coordinator, Student } from "../models/User.js";

const DEMO_YEAR = "2030/2031";
const DEMO_SEASON = "Spring";
const PASSWORD = "Password123!";
const USER_EMAIL_PATTERN = /^ai\.(advisor|coordinator|student|blocked)@(student\.)?guc\.edu\.eg$/;
const COURSE_PREFIX = "AIEX";

const COURSE_SPECS = [
    {
        codePrefix: COURSE_PREFIX,
        codeNumber: "501",
        title: "Database Systems Studio",
        courseType: "core",
        majorScope: "CS",
        recommendedSemester: 5,
        offeringSeason: "Spring",
        lectureHours: 2,
        tutorialHours: 2,
        labHours: 0,
        creditHours: 4,
        slots: [
            // Group 1: Saturday + Thursday compact pair (early 08:30 start, uses Thursday)
            { type: "lecture", groupNumber: "1", day: "Saturday", startTime: "08:30", endTime: "10:00", room: "C7.301", maxCapacity: 20, assignedCount: 5 },
            { type: "tutorial", groupNumber: "1", day: "Thursday", startTime: "08:30", endTime: "10:00", room: "C7.201", maxCapacity: 20, assignedCount: 5 },
            // Group 2: Sunday + Monday (no morning 08:30, keeps Thursday free)
            { type: "lecture", groupNumber: "2", day: "Sunday", startTime: "12:00", endTime: "13:30", room: "C7.302", maxCapacity: 20, assignedCount: 5 },
            { type: "tutorial", groupNumber: "2", day: "Monday", startTime: "12:00", endTime: "13:30", room: "C7.202", maxCapacity: 20, assignedCount: 5 },
            // Group 3: Saturday + Tuesday (keeps Thursday free, keeps early Saturday option)
            { type: "lecture", groupNumber: "3", day: "Saturday", startTime: "08:30", endTime: "10:00", room: "C7.303", maxCapacity: 20, assignedCount: 5 },
            { type: "tutorial", groupNumber: "3", day: "Tuesday", startTime: "10:15", endTime: "11:45", room: "C7.203", maxCapacity: 20, assignedCount: 5 },
        ],
    },
    {
        codePrefix: COURSE_PREFIX,
        codeNumber: "502",
        title: "Algorithms & Problem Solving",
        courseType: "core",
        majorScope: "CS",
        recommendedSemester: 5,
        offeringSeason: "Spring",
        lectureHours: 2,
        tutorialHours: 2,
        labHours: 0,
        creditHours: 4,
        slots: [
            // Group 1: Saturday + Thursday compact pair
            { type: "lecture", groupNumber: "1", day: "Saturday", startTime: "10:15", endTime: "11:45", room: "C5.101", maxCapacity: 20, assignedCount: 5 },
            { type: "tutorial", groupNumber: "1", day: "Thursday", startTime: "10:15", endTime: "11:45", room: "C5.201", maxCapacity: 20, assignedCount: 5 },
            // Group 2: Sunday + Tuesday (pairs cleanly with AIEX 501 group 2)
            { type: "lecture", groupNumber: "2", day: "Sunday", startTime: "13:45", endTime: "15:15", room: "C5.102", maxCapacity: 20, assignedCount: 5 },
            { type: "tutorial", groupNumber: "2", day: "Tuesday", startTime: "12:00", endTime: "13:30", room: "C5.202", maxCapacity: 20, assignedCount: 5 },
            // Group 3: Monday + Wednesday (no morning 08:30, keeps Thursday free)
            { type: "lecture", groupNumber: "3", day: "Monday", startTime: "10:15", endTime: "11:45", room: "C5.103", maxCapacity: 20, assignedCount: 5 },
            { type: "tutorial", groupNumber: "3", day: "Wednesday", startTime: "10:15", endTime: "11:45", room: "C5.203", maxCapacity: 20, assignedCount: 5 },
        ],
    },
    {
        codePrefix: COURSE_PREFIX,
        codeNumber: "503",
        title: "Software Engineering Lab",
        courseType: "core",
        majorScope: "CS",
        recommendedSemester: 5,
        offeringSeason: "Spring",
        lectureHours: 2,
        tutorialHours: 0,
        labHours: 2,
        creditHours: 4,
        slots: [
            // Group 1: Saturday + Thursday compact pair (19/20 filled -> 1 seat left)
            { type: "lecture", groupNumber: "1", day: "Saturday", startTime: "12:00", endTime: "13:30", room: "C3.101", maxCapacity: 20, assignedCount: 19 },
            { type: "lab", groupNumber: "1", day: "Thursday", startTime: "12:00", endTime: "13:30", room: "C3.201", maxCapacity: 20, assignedCount: 19 },
            // Group 2: Monday + Tuesday (pairs cleanly with AIEX 501 g2 + AIEX 502 g2 for 3 campus days & Thursday free!)
            { type: "lecture", groupNumber: "2", day: "Monday", startTime: "13:45", endTime: "15:15", room: "C3.102", maxCapacity: 20, assignedCount: 5 },
            { type: "lab", groupNumber: "2", day: "Tuesday", startTime: "13:45", endTime: "15:15", room: "C3.202", maxCapacity: 20, assignedCount: 5 },
        ],
    },
    {
        codePrefix: COURSE_PREFIX,
        codeNumber: "504",
        title: "Operating Systems Capacity Demo",
        courseType: "core",
        majorScope: "CS",
        recommendedSemester: 5,
        offeringSeason: "Spring",
        lectureHours: 2,
        tutorialHours: 2,
        labHours: 0,
        creditHours: 4,
        slots: [
            // Both lecture groups full (10/10) -> excluded from ai.student, triggers capacity explanation on ai.blocked!
            { type: "lecture", groupNumber: "1", day: "Saturday", startTime: "13:45", endTime: "15:15", room: "C2.101", maxCapacity: 10, assignedCount: 10 },
            { type: "lecture", groupNumber: "2", day: "Sunday", startTime: "10:15", endTime: "11:45", room: "C2.102", maxCapacity: 10, assignedCount: 10 },
            { type: "tutorial", groupNumber: "1", day: "Monday", startTime: "10:15", endTime: "11:45", room: "C2.201", maxCapacity: 10, assignedCount: 2 },
        ],
    },
];

/** Deletes only the isolated `ai.*`, `AIEX*`, and `Spring 2030/2031` fixtures created by this seed. */
export async function removeAdvisorAiDemo() {
    const users = await User.find({ email: USER_EMAIL_PATTERN }).select("_id");
    const userIds = users.map((user) => user._id);

    const courses = await Course.find({ codePrefix: COURSE_PREFIX }).select("_id");
    const courseIds = courses.map((course) => course._id);

    const term = await AcademicTerm.findOne({ academicYear: DEMO_YEAR, season: DEMO_SEASON }).select("_id");

    const scheduleFilter = userIds.length
        ? { $or: [{ student: { $in: userIds } }, ...(term ? [{ academicTerm: term._id }] : [])] }
        : (term ? { academicTerm: term._id } : null);

    if (scheduleFilter) {
        await StudentSchedule.deleteMany(scheduleFilter);
        await ScheduleActivity.deleteMany(scheduleFilter);
    }

    if (userIds.length) {
        await SchedulingPreference.deleteMany({ student: { $in: userIds } });
        await Notification.deleteMany({ recipient: { $in: userIds } });
        await User.deleteMany({ _id: { $in: userIds } });
    }

    const offeringFilter = [];
    if (courseIds.length) offeringFilter.push({ course: { $in: courseIds } });
    if (term) offeringFilter.push({ academicTerm: term._id });
    if (offeringFilter.length) {
        await CourseOffering.deleteMany({ $or: offeringFilter });
    }

    if (courseIds.length) {
        await Course.deleteMany({ _id: { $in: courseIds } });
    }

    if (term) {
        await AcademicTerm.deleteOne({ _id: term._id });
    }

    return {
        removedUsers: userIds.length,
        removedCourses: courseIds.length,
        removedTerm: Boolean(term),
    };
}

/** Seeds clean, reproducible multi-group fixtures for Advisor AI schedule examples. */
export async function seedAdvisorAiDemo() {
    await removeAdvisorAiDemo();

    const passwordHash = await User.hashPassword(PASSWORD);

    const coordinator = await Coordinator.create({
        fullName: "Mona AI Coordinator",
        email: "ai.coordinator@guc.edu.eg",
        passwordHash,
    });

    const advisor = await Advisor.create({
        fullName: "Karim AI Advisor",
        email: "ai.advisor@guc.edu.eg",
        passwordHash,
        inAdvisingSystem: true,
        addedAt: new Date(),
        addedBy: coordinator._id,
    });

    const term = await AcademicTerm.create({
        academicYear: DEMO_YEAR,
        season: DEMO_SEASON,
        registrationStartDate: new Date("2030-09-01T08:00:00Z"),
        registrationEndDate: new Date("2031-02-20T22:00:00Z"),
        termStartDate: new Date("2031-02-01T08:00:00Z"),
        teachingStartDate: new Date("2031-02-15T08:00:00Z"),
        teachingEndDate: new Date("2031-06-01T22:00:00Z"),
        termEndDate: new Date("2031-06-30T22:00:00Z"),
        advisingDeadline: new Date("2031-02-25T22:00:00Z"),
        swapDeadline: new Date("2031-03-10T22:00:00Z"),
        createdBy: coordinator._id,
    });

    const yara = await Student.create({
        fullName: "Yara AI Demo",
        email: "ai.student@student.guc.edu.eg",
        studentId: "58-90101",
        studentType: "advising",
        faculty: "MET",
        major: "CS",
        currentSemester: 5,
        gpa: 2.15,
        academicStanding: "Good Academic Standing",
        advisor: advisor._id,
        advisorHistory: [{ advisor: advisor._id, assignedAt: new Date(), assignedBy: coordinator._id }],
        passwordHash,
    });

    const ziad = await Student.create({
        fullName: "Ziad Blocked Demo",
        email: "ai.blocked@student.guc.edu.eg",
        studentId: "58-90102",
        studentType: "advising",
        faculty: "MET",
        major: "CS",
        currentSemester: 5,
        gpa: 2.45,
        academicStanding: "Good Academic Standing",
        advisor: advisor._id,
        advisorHistory: [{ advisor: advisor._id, assignedAt: new Date(), assignedBy: coordinator._id }],
        passwordHash,
    });

    await SchedulingPreference.create({
        student: yara._id,
        academicTerm: term._id,
        preferences: [{ type: "preferred_day", priority: 1, day: "Sunday" }],
        note: "Prefer starting later when possible.",
    });

    const offeringsByCode = new Map();
    for (const spec of COURSE_SPECS) {
        const { slots, ...courseFields } = spec;
        const course = await Course.create(courseFields);
        const offering = await CourseOffering.create({
            course: course._id,
            academicTerm: term._id,
            isPublished: true,
            publishedAt: new Date(),
            publishedBy: coordinator._id,
            createdBy: coordinator._id,
            slots,
        });
        offeringsByCode.set(course.canonicalCode, offering);
    }

    const yaraDraft = await StudentSchedule.create({
        student: yara._id,
        academicTerm: term._id,
        scheduleType: "advising",
        status: "draft",
        selectedCourses: [offeringsByCode.get("AIEX 501")._id],
        entries: [],
        createdBy: advisor._id,
        updatedBy: advisor._id,
    });

    const ziadDraft = await StudentSchedule.create({
        student: ziad._id,
        academicTerm: term._id,
        scheduleType: "advising",
        status: "draft",
        selectedCourses: [offeringsByCode.get("AIEX 504")._id],
        entries: [],
        createdBy: advisor._id,
        updatedBy: advisor._id,
    });

    return {
        term,
        advisor,
        coordinator,
        yara,
        ziad,
        yaraDraft,
        ziadDraft,
        offeringsByCode,
    };
}

function summarizeCli(result) {
    console.log("\nAdvisor AI demo seeded in Spring 2030/2031.");
    console.log("------------------------------------------");
    console.log("Advisor login:      ai.advisor@guc.edu.eg / Password123!");
    console.log("Coordinator login:  ai.coordinator@guc.edu.eg / Password123!");
    console.log(`Student 1 (multi-group feasible): ${result.yara.fullName} (${result.yara.studentId}) -> draft ${result.yaraDraft._id}`);
    console.log(`Student 2 (capacity blocked):     ${result.ziad.fullName} (${result.ziad.studentId}) -> draft ${result.ziadDraft._id}`);
    console.log("\nOfferings: AIEX 501 (3 groups), AIEX 502 (3 groups), AIEX 503 (2 groups), AIEX 504 (lecture groups 1 & 2 full).");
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
        console.log("Will create/reset isolated fixtures:");
        console.log(`- Term: ${DEMO_SEASON} ${DEMO_YEAR}`);
        console.log("- Users: ai.advisor@guc.edu.eg, ai.coordinator@guc.edu.eg, ai.student@student.guc.edu.eg, ai.blocked@student.guc.edu.eg");
        console.log(`- Courses & offerings: ${COURSE_SPECS.map((c) => `${c.codePrefix} ${c.codeNumber}`).join(", ")}`);
        console.log("\nRun with --yes to apply, or --remove to clean up.");
        return;
    }

    dns.setDefaultResultOrder("ipv4first");
    await mongoose.connect(uri);
    try {
        if (remove) {
            const removed = await removeAdvisorAiDemo();
            console.log("Removed Advisor AI demo fixtures:", removed);
            return;
        }
        const seeded = await seedAdvisorAiDemo();
        summarizeCli(seeded);
    } finally {
        await mongoose.disconnect();
    }
}

const thisFile = path.resolve(fileURLToPath(import.meta.url));
if (process.argv[1] && path.resolve(process.argv[1]) === thisFile) {
    runCli().catch((error) => {
        console.error("seed-advisor-ai failed:", error);
        process.exit(1);
    });
}
