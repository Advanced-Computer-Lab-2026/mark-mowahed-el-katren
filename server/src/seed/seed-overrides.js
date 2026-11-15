import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import OverrideRequest from "../models/OverrideRequest.js";
import { Student, Advisor } from "../models/User.js";
import AcademicTerm from "../models/AcademicTerm.js";

export async function reseedOverrides() {
    await OverrideRequest.deleteMany({});

    const term = await AcademicTerm.findOne({ season: "Winter", academicYear: "2026/2027" });
    if (!term) { console.log("[reseed] No Winter 2026/2027 term — skipping override seed."); return; }

    const offerings = await CourseOffering.find({ academicTerm: term._id }).populate("course");
    if (offerings.length === 0) { console.log("[reseed] No offerings — skipping override seed."); return; }

    const advisingStudents = await Student.find({ studentType: "advising", isActive: true });
    const advisors = await Advisor.find({ inAdvisingSystem: true });

    const nora = advisingStudents.find(s => s.email === "nora.nabil@student.guc.edu.eg");
    const karim = advisingStudents.find(s => s.email === "karim.samir@student.guc.edu.eg");
    const farah = advisingStudents.find(s => s.email === "farah.tarek@student.guc.edu.eg");
    const yassin = advisingStudents.find(s => s.email === "yassin.adel@student.guc.edu.eg");
    const maya = advisingStudents.find(s => s.email === "maya.hany@student.guc.edu.eg");
    const adam = advisingStudents.find(s => s.email === "adam.fady@student.guc.edu.eg");

    const ahmed = advisors.find(a => a.email === "ahmed.advisor@guc.edu.eg");
    const mariam = advisors.find(a => a.email === "mariam.advisor@guc.edu.eg");
    const omar = advisors.find(a => a.email === "omar.advisor@guc.edu.eg");
    const salma = advisors.find(a => a.email === "salma.advisor@guc.edu.eg");
    const youssef = advisors.find(a => a.email === "youssef.advisor@guc.edu.eg");

    const csen301Off = offerings.find(o => o.course.canonicalCode === "CSEN 301");
    const math301Off = offerings.find(o => o.course.canonicalCode === "MATH 301");
    const csen603Off = offerings.find(o => o.course.canonicalCode === "CSEN 603");

    const requests = [];

    if (nora && ahmed && csen301Off) {
        const slot = csen301Off.slots.find(s => s.type === "lecture" && s.groupNumber === "1");
        requests.push({
            student: nora._id, course: csen301Off.course._id, offering: csen301Off._id,
            academicTerm: term._id, type: "capacity", status: "pending",
            reason: "Lecture group 1 clashes with my other commitments. I need to move to a different group.",
            advisor: ahmed._id, currentSlot: slot?._id,
        });
    }

    if (karim && mariam && math301Off) {
        const slot = math301Off.slots.find(s => s.type === "tutorial" && s.groupNumber === "1");
        requests.push({
            student: karim._id, course: math301Off.course._id, offering: math301Off._id,
            academicTerm: term._id, type: "time_conflict", status: "pending",
            reason: "Tutorial group 1 overlaps with my CSEN 301 lecture. I need a different tutorial slot.",
            advisor: mariam._id, currentSlot: slot?._id,
        });
    }

    if (farah && omar && csen603Off) {
        const slot = csen603Off.slots.find(s => s.type === "lab" && s.groupNumber === "1");
        requests.push({
            student: farah._id, course: csen603Off.course._id, offering: csen603Off._id,
            academicTerm: term._id, type: "prerequisite", status: "pending",
            reason: "I completed the prerequisite in a summer term abroad and the transcript has not been uploaded yet.",
            advisor: omar._id, currentSlot: slot?._id,
        });
    }

    if (yassin && salma && csen301Off) {
        const oldSlot = csen301Off.slots.find(s => s.type === "tutorial" && s.groupNumber === "1");
        const newSlot = csen301Off.slots.find(s => s.type === "tutorial" && s.groupNumber !== "1");
        requests.push({
            student: yassin._id, course: csen301Off.course._id, offering: csen301Off._id,
            academicTerm: term._id, type: "capacity", status: "approved",
            reason: "Tutorial group 1 is full and I was not assigned in time.",
            advisor: salma._id, currentSlot: oldSlot?._id,
            replacementSlot: newSlot?._id ?? oldSlot?._id,
            resolvedBy: salma._id, resolvedAt: new Date(),
            responseNote: "Approved — moved to a different tutorial group.",
        });
    }

    if (maya && youssef && math301Off) {
        const slot = math301Off.slots.find(s => s.type === "lecture" && s.groupNumber === "1");
        requests.push({
            student: maya._id, course: math301Off.course._id, offering: math301Off._id,
            academicTerm: term._id, type: "time_conflict", status: "rejected",
            reason: "I prefer a later lecture time to avoid the early morning commute.",
            advisor: youssef._id, currentSlot: slot?._id,
            resolvedBy: youssef._id, resolvedAt: new Date(),
            responseNote: "Preference is not a valid time-conflict reason. No actual overlap found.",
        });
    }

    if (adam && ahmed && csen603Off) {
        const slot = csen603Off.slots.find(s => s.type === "tutorial" && s.groupNumber === "1");
        requests.push({
            student: adam._id, course: csen603Off.course._id, offering: csen603Off._id,
            academicTerm: term._id, type: "capacity", status: "withdrawn",
            reason: "Tutorial group is overloaded and I cannot get a seat.",
            advisor: ahmed._id, currentSlot: slot?._id,
        });
    }

    // Add group-2/3 alternative slots so Req 47 alternatives table has data.
    // First remove any previously seeded group-2/3 slots to avoid duplication on restart.
    for (const off of [csen301Off, math301Off, csen603Off].filter(Boolean)) {
        off.slots = off.slots.filter(s => s.groupNumber === "1");
        const types = [...new Set(off.slots.map(s => s.type))];
        let added = 0;
        for (const slotType of types) {
            const existing = off.slots.filter(s => s.type === slotType);
            const baseSlot = existing[0];
            if (!baseSlot) continue;
            const timeOptions = [
                { start: "10:00", end: "12:00", day: "Sunday" },
                { start: "14:00", end: "16:00", day: "Tuesday" },
            ];
            for (const gn of ["2", "3"]) {
                if (existing.some(s => s.groupNumber === gn)) continue;
                const t = timeOptions[Number(gn) - 2];
                off.slots.push({
                    type: slotType,
                    groupNumber: gn,
                    day: t.day,
                    startTime: t.start,
                    endTime: t.end,
                    room: `C7.${300 + Number(gn)}`,
                    maxCapacity: baseSlot.maxCapacity,
                    assignedCount: slotType === "lecture" && gn === "2" ? baseSlot.maxCapacity : 0,
                });
                added++;
            }
        }
        if (added > 0) {
            await off.save();
            console.log(`[reseed] Added ${added} alternative slots to ${off.course.canonicalCode}.`);
        }
    }

    if (requests.length > 0) {
        await OverrideRequest.insertMany(requests);
        console.log(`[reseed] Seeded ${requests.length} override requests.`);
    } else {
        console.log("[reseed] No override requests to seed (missing data).");
    }
}

// Run standalone: node src/seed/seed-overrides.js
const isMain = process.argv[1]?.endsWith("seed-overrides.js");
if (isMain) {
    connectDB()
        .then(() => reseedOverrides())
        .catch((error) => { console.error("Seed failed:", error); process.exitCode = 1; })
        .finally(() => mongoose.disconnect());
}
