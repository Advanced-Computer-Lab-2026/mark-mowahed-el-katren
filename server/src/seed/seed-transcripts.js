import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import Transcript from "../models/Transcript.js";
import { Student } from "../models/User.js";

async function ensureTerm(fields) {
    const existing = await AcademicTerm.findOne({
        academicYear: fields.academicYear,
        season: fields.season,
    });
    if (existing) {
        return existing;
    }

    return AcademicTerm.create(fields);
}

async function requireCourse(code) {
    const course = await Course.findOne({ canonicalCode: code });
    if (!course) {
        throw new Error(`Course ${code} was not found. Run npm run seed:courses before npm run seed:transcripts.`);
    }
    return course;
}

async function requireAdvisingStudent(email) {
    const student = await Student.findOne({ email, studentType: "advising" });
    if (!student) {
        throw new Error(`Advising student ${email} was not found. Run npm run seed before npm run seed:transcripts.`);
    }
    return student;
}

async function seedTranscripts() {
    await connectDB();

    const [winter, spring] = await Promise.all([
        ensureTerm({
            academicYear: "2024/2025",
            season: "Winter",
            registrationStartDate: new Date("2024-08-01"),
            registrationEndDate: new Date("2024-08-20"),
            advisingDeadline: new Date("2024-08-25"),
            swapDeadline: new Date("2024-08-28"),
            termStartDate: new Date("2024-09-01"),
            termEndDate: new Date("2024-12-31"),
            teachingStartDate: new Date("2024-09-05"),
            teachingEndDate: new Date("2024-12-15"),
        }),
        ensureTerm({
            academicYear: "2025/2026",
            season: "Spring",
            registrationStartDate: new Date("2026-01-05"),
            registrationEndDate: new Date("2026-01-20"),
            advisingDeadline: new Date("2026-01-25"),
            swapDeadline: new Date("2026-01-30"),
            termStartDate: new Date("2026-02-01"),
            termEndDate: new Date("2026-06-15"),
            teachingStartDate: new Date("2026-02-05"),
            teachingEndDate: new Date("2026-05-31"),
        }),
    ]);

    const [csen102, math103, phys101, edpt201, csen202, elct201] = await Promise.all([
        requireCourse("CSEN 102"),
        requireCourse("MATH 103"),
        requireCourse("PHYS 101"),
        requireCourse("EDPT 201"),
        requireCourse("CSEN 202"),
        requireCourse("ELCT 201"),
    ]);

    const [nora, karim, farah] = await Promise.all([
        requireAdvisingStudent("nora.nabil@student.guc.edu.eg"),
        requireAdvisingStudent("karim.samir@student.guc.edu.eg"),
        requireAdvisingStudent("farah.tarek@student.guc.edu.eg"),
    ]);

    await Transcript.deleteMany({ student: { $in: [nora._id, karim._id, farah._id] } });

    await Transcript.create([
        {
            student: nora._id,
            academicTerm: winter._id,
            entries: [
                { course: csen102._id, outcome: "passed", grade: 1.3 },
                { course: math103._id, outcome: "passed", grade: 2.0 },
            ],
        },
        {
            student: nora._id,
            academicTerm: spring._id,
            entries: [
                { course: csen202._id, outcome: "passed", grade: 1.7 },
            ],
        },
        {
            student: karim._id,
            academicTerm: winter._id,
            entries: [
                { course: csen102._id, outcome: "passed", grade: 2.7 },
                { course: math103._id, outcome: "failed", grade: 5 },
                { course: phys101._id, outcome: "failed", grade: 5 },
                { course: edpt201._id, outcome: "failed", grade: 5 },
            ],
        },
        {
            student: farah._id,
            academicTerm: winter._id,
            entries: [
                { course: phys101._id, outcome: "unattended", grade: null },
                { course: elct201._id, outcome: "passed", grade: 2.3 },
            ],
        },
    ]);

    console.log("Transcript seed complete.");
    console.log("Nora Nabil: passed courses in 2024/2025 Winter and 2025/2026 Spring.");
    console.log("Karim Samir: three failed courses in 2024/2025 Winter (mandatory candidates).");
    console.log("Farah Tarek: one unattended course in 2024/2025 Winter (mandatory candidate).");
}

seedTranscripts()
    .catch((error) => {
        console.error("Transcript seed failed:", error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
