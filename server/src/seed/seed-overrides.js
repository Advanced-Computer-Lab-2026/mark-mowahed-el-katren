import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import OverrideRequest from "../models/OverrideRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { Student, Advisor } from "../models/User.js";
import AcademicTerm from "../models/AcademicTerm.js";

function pickAdvisor(advisors, index) {
    return advisors[Math.min(index, advisors.length - 1)];
}

function buildScheduleEntry(offering) {
    const entry = { offering: offering._id };
    for (const type of ["lecture", "tutorial", "lab"]) {
        const slot = offering.slots.find(s => s.type === type && s.groupNumber === "1");
        if (slot) entry[`${type}Slot`] = slot._id;
    }
    return entry;
}

export async function reseedOverrides() {
    await OverrideRequest.deleteMany({});

    // Find any term with offerings — works for both Atlas and demo databases
    const terms = await AcademicTerm.find({}).sort({ createdAt: -1 });
    let term = null;
    let offerings = [];
    for (const t of terms) {
        const found = await CourseOffering.find({ academicTerm: t._id }).populate("course");
        if (found.length > 0) { term = t; offerings = found; break; }
    }
    if (!term) { console.log("[reseed] No term with offerings — skipping override seed."); return; }

    const advisingStudents = await Student.find({ studentType: "advising", isActive: true });
    const advisors = await Advisor.find({ inAdvisingSystem: true });

    if (advisingStudents.length < 2 || advisors.length < 1) {
        console.log("[reseed] Not enough students/advisors — skipping override seed.");
        return;
    }

    // Pick up to 3 offerings that have slots
    const usableOfferings = offerings.filter(o => o.slots.length > 0).slice(0, 3);
    if (usableOfferings.length === 0) {
        console.log("[reseed] No offerings with slots — skipping override seed.");
        return;
    }

    // ── Add group-2/3 alternative slots for Req 47 ──
    for (const off of usableOfferings) {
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
                // A group meets as often as the base group does (D02): a second meeting two days later.
                const meetings = existing.filter(s => s.groupNumber === baseSlot.groupNumber);
                meetings.forEach((meeting, index) => {
                    off.slots.push({
                        type: slotType,
                        groupNumber: gn,
                        day: index === 0 ? t.day : ["Monday", "Wednesday", "Thursday"][index - 1 + Number(gn) - 2] ?? "Saturday",
                        startTime: t.start,
                        endTime: t.end,
                        room: `C7.${300 + Number(gn)}`,
                        maxCapacity: baseSlot.maxCapacity,
                        isBiweekly: meeting.isBiweekly,
                        // Seats are the group's and live on its first meeting.
                        assignedCount: index === 0 && slotType === "lecture" && gn === "2" ? baseSlot.maxCapacity : 0,
                    });
                });
                added++;
            }
        }
        if (added > 0) {
            await off.save();
            console.log(`[reseed] Added ${added} alternative slots to ${off.course.canonicalCode}.`);
        }
    }

    const off1 = usableOfferings[0];
    const off2 = usableOfferings[1] || off1;
    const off3 = usableOfferings[2] || off1;

    // ── Create processed schedules for the students who will have slot-change requests ──
    const studentsUsed = advisingStudents.slice(0, 6);
    let schedulesCreated = 0;
    for (const student of studentsUsed) {
        const existing = await StudentSchedule.findOne({ student: student._id, academicTerm: term._id });
        if (existing) continue;
        const entries = usableOfferings.map(off => buildScheduleEntry(off));
        await StudentSchedule.create({
            student: student._id,
            academicTerm: term._id,
            scheduleType: "advising",
            status: "processed",
            entries,
            assignedBy: pickAdvisor(advisors, 0)._id,
            assignedAt: new Date(),
        });
        schedulesCreated++;
    }
    if (schedulesCreated > 0) {
        console.log(`[reseed] Created ${schedulesCreated} processed student schedules.`);
    }

    // ── Build slot-change requests (requestKind: "slot_change") ──
    const requests = [];

    // Helper: pick the group-1 slot of a given type from an offering
    function g1Slot(off, type) {
        return off.slots.find(s => s.type === type && s.groupNumber === "1") || off.slots[0];
    }

    // 3 pending requests
    if (advisingStudents[0] && off1) {
        const slot = g1Slot(off1, "lecture");
        requests.push({
            student: advisingStudents[0]._id, course: off1.course._id, offering: off1._id,
            academicTerm: term._id, requestKind: "slot_change", slotType: slot.type,
            status: "pending",
            preferenceNote: "My current group clashes with other commitments.",
            advisor: pickAdvisor(advisors, 0)._id, currentSlot: slot._id,
        });
    }

    if (advisingStudents[1] && off2) {
        const slot = g1Slot(off2, "tutorial");
        requests.push({
            student: advisingStudents[1]._id, course: off2.course._id, offering: off2._id,
            academicTerm: term._id, requestKind: "slot_change", slotType: slot.type,
            status: "pending",
            preferenceNote: "This tutorial overlaps with another course's lecture.",
            advisor: pickAdvisor(advisors, 1)._id, currentSlot: slot._id,
        });
    }

    if (advisingStudents[2] && off3) {
        const slot = g1Slot(off3, "lab");
        requests.push({
            student: advisingStudents[2]._id, course: off3.course._id, offering: off3._id,
            academicTerm: term._id, requestKind: "slot_change", slotType: slot.type,
            status: "pending",
            preferenceNote: "Lab group 1 is full, I need a different time.",
            advisor: pickAdvisor(advisors, 2)._id, currentSlot: slot._id,
        });
    }

    // 1 approved
    if (advisingStudents[3] && off1) {
        const oldSlot = g1Slot(off1, "tutorial");
        const newSlot = off1.slots.find(s => s.type === oldSlot.type && s.groupNumber === "2");
        requests.push({
            student: advisingStudents[3]._id, course: off1.course._id, offering: off1._id,
            academicTerm: term._id, requestKind: "slot_change", slotType: oldSlot.type,
            status: "approved",
            preferenceNote: "Tutorial group 1 is full and I was not assigned in time.",
            advisor: pickAdvisor(advisors, 0)._id, currentSlot: oldSlot._id,
            replacementSlot: newSlot?._id ?? oldSlot._id,
            resolvedBy: pickAdvisor(advisors, 0)._id, resolvedAt: new Date(),
            responseNote: "Approved — moved to a different tutorial group.",
        });
    }

    // 1 rejected
    if (advisingStudents[4] && off2) {
        const slot = g1Slot(off2, "lecture");
        requests.push({
            student: advisingStudents[4]._id, course: off2.course._id, offering: off2._id,
            academicTerm: term._id, requestKind: "slot_change", slotType: slot.type,
            status: "rejected",
            preferenceNote: "I prefer a later lecture time.",
            advisor: pickAdvisor(advisors, 1)._id, currentSlot: slot._id,
            resolvedBy: pickAdvisor(advisors, 1)._id, resolvedAt: new Date(),
            responseNote: "Preference alone is not sufficient reason for a slot change.",
        });
    }

    // 1 withdrawn
    if (advisingStudents[5] && off3) {
        const slot = g1Slot(off3, "tutorial");
        requests.push({
            student: advisingStudents[5]._id, course: off3.course._id, offering: off3._id,
            academicTerm: term._id, requestKind: "slot_change", slotType: slot.type,
            status: "withdrawn",
            preferenceNote: "Tutorial group is overloaded.",
            advisor: pickAdvisor(advisors, 0)._id, currentSlot: slot._id,
        });
    }

    // 1 pending with a ready_for_student_review schedule (Req 48 acceptance condition)
    if (advisingStudents.length > 6 && off1) {
        const reviewStudent = advisingStudents[6];
        const existing = await StudentSchedule.findOne({ student: reviewStudent._id, academicTerm: term._id });
        if (!existing) {
            const entries = usableOfferings.map(off => buildScheduleEntry(off));
            await StudentSchedule.create({
                student: reviewStudent._id,
                academicTerm: term._id,
                scheduleType: "advising",
                status: "ready_for_student_review",
                entries,
                assignedBy: pickAdvisor(advisors, 0)._id,
                assignedAt: new Date(),
            });
            console.log("[reseed] Created 1 ready_for_student_review schedule for acceptance testing.");
        }
        const slot = g1Slot(off1, "lecture");
        requests.push({
            student: reviewStudent._id, course: off1.course._id, offering: off1._id,
            academicTerm: term._id, requestKind: "slot_change", slotType: slot.type,
            status: "pending",
            preferenceNote: "I need a different lecture time due to a commute conflict.",
            advisor: pickAdvisor(advisors, 0)._id, currentSlot: slot._id,
        });
    }

    if (requests.length > 0) {
        await OverrideRequest.insertMany(requests);
        console.log(`[reseed] Seeded ${requests.length} slot-change requests (term: ${term.season} ${term.academicYear}).`);
    } else {
        console.log("[reseed] No slot-change requests to seed (missing data).");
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
