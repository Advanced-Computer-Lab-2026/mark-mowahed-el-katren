// Evaluation-only additions. Reuse existing fixture students; exercise real request APIs.
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User, { Student } from "../models/User.js";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import Transcript from "../models/Transcript.js";
import GraduationPlan from "../models/GraduationPlan.js";
import ExitExamRequest from "../models/ExitExamRequest.js";
import OverrideRequest from "../models/OverrideRequest.js";
import SwapRequest from "../models/SwapRequest.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import MandatoryCourseRemovalRequest from "../models/MandatoryCourseRemovalRequest.js";
import { validateAdvisingSchedule } from "../services/draftValidation.js";

export function evaluationApi(baseUrl) {
    const tokens = new Map();
    return async function api(actor, path, method = "GET", body, expected = 200) {
        if (!tokens.has(actor)) {
            const response = await fetch(`${baseUrl}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: actor, password: "Password123!" }) });
            assert.equal(response.status, 200, `Login failed: ${actor}`);
            tokens.set(actor, (await response.json()).token);
        }
        const response = await fetch(`${baseUrl}${path}`, { method, headers: { Authorization: `Bearer ${tokens.get(actor)}`, "Content-Type": "application/json" },
            ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
        const data = await response.json();
        assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
        return data;
    };
}

export async function reconcileEvaluationSeats() {
    for (const offering of await CourseOffering.find({})) {
        for (const slot of offering.slots) {
            slot.assignedCount = await StudentSchedule.countDocuments({ entries: { $elemMatch: {
                offering: offering._id, [`${slot.type}Slot`]: slot._id,
            } } });
        }
        await offering.save();
    }
}

export async function addEvaluationFixtures(baseUrl, manifest) {
    assert(process.env.EVALUATION_MODE === "1" && /^university_evaluation(_check)?$/.test(mongoose.connection.name));
    const api = evaluationApi(baseUrl);
    const advisor = "salma.advisor@guc.edu.eg";
    const coordinator = "mina.coordinator@guc.edu.eg";
    const coordinatorUser = await User.findOne({ email: coordinator });
    const cases = [];
    let sequence = 0;
    const copy = (doc) => {
        const value = doc.toObject();
        for (const key of ["_id", "__v", "createdAt", "updatedAt", "id"]) delete value[key];
        return value;
    };
    async function clone(sourceEmail, slug, description, { schedule = true } = {}) {
        const source = await Student.findOne({ email: sourceEmail }).select("+passwordHash");
        assert(source, `Missing source student ${sourceEmail}`);
        const person = await Student.create({ ...copy(source), email: `eval.${slug}@student.guc.edu.eg`,
            fullName: `Evaluation ${slug.replaceAll("-", " ")}`, studentId: `99-${String(++sequence).padStart(5, "0")}` });
        for (const transcript of await Transcript.find({ student: source._id })) {
            await Transcript.create({ ...copy(transcript), student: person._id });
        }
        if (schedule) for (const timetable of await StudentSchedule.find({ student: source._id })) {
            await StudentSchedule.create({ ...copy(timetable), student: person._id });
        }
        cases.push({ email: person.email, studentId: person.studentId, scenario: description });
        return person;
    }

    // Include real catalogue offerings in the actual current and previous academic terms,
    // alongside the isolated future QA terms. Slot IDs remain owned by each offering.
    const current = await AcademicTerm.findOne({ academicYear: "2026/2027", season: "Winter" });
    const previous = await AcademicTerm.findOne({ academicYear: "2024/2025", season: "Winter" });
    const catalogueTerm = await AcademicTerm.findOne({ academicYear: "2027/2028", season: "Winter" });
    const day = (offset) => new Date(Date.now() + offset * 86400000);
    Object.assign(current, { registrationStartDate: day(-70), registrationEndDate: day(-40), termStartDate: day(-35),
        teachingStartDate: day(-30), teachingEndDate: day(45), termEndDate: day(50), advisingDeadline: day(30), swapDeadline: day(31) });
    await current.save();
    const currentOfferings = new Map(), currentSlots = new Map();
    for (const term of [current, previous]) {
        for (const source of await CourseOffering.find({ academicTerm: catalogueTerm._id })) {
            const slots = source.slots.map((slot) => {
                const slotId = new mongoose.Types.ObjectId();
                if (term.id === current.id) currentSlots.set(slot.id, slotId);
                return { ...slot.toObject(), _id: slotId, assignedCount: 0 };
            });
            const offering = await CourseOffering.create({ ...copy(source), academicTerm: term._id, slots });
            if (term.id === current.id) currentOfferings.set(source.id, offering._id);
        }
    }
    const currentStudent = await clone("sem3.cs.a@student.guc.edu.eg", "current-normal", "Current Winter 2026/2027: processed real-course timetable, calendar sync");
    const timetable = await StudentSchedule.findOne({ student: currentStudent._id });
    const originalGroup = await ScheduleGroup.findById(timetable.scheduleGroup);
    const remapEntries = (entries) => entries.map((entry) => ({ offering: currentOfferings.get(String(entry.offering)),
        ...Object.fromEntries(["lecture", "tutorial", "lab"].filter((type) => entry[`${type}Slot`]).map((type) =>
            [`${type}Slot`, currentSlots.get(String(entry[`${type}Slot`]))])) }));
    const currentGroup = await ScheduleGroup.create({ ...copy(originalGroup), academicTerm: current._id, entries: remapEntries(originalGroup.entries) });
    timetable.academicTerm = current._id;
    timetable.scheduleGroup = currentGroup._id;
    timetable.selectedCourses = timetable.selectedCourses.map((offering) => currentOfferings.get(String(offering)));
    timetable.entries = remapEntries(timetable.entries);
    await timetable.save();
    manifest.terms.currentCatalogue = { id: current.id, label: "Winter 2026/2027", advisingDeadline: current.advisingDeadline, termStartDate: current.termStartDate };

    const complete = await clone("s2.review@student.guc.edu.eg", "complete-draft", "Complete valid draft: mark ready, then review as student");
    await StudentSchedule.updateOne({ student: complete._id }, { $set: { status: "draft", readyForReviewAt: null, readyForReviewBy: null } });

    // Independent pending decisions and resolved history; none consumes the original manual kit.
    for (const action of ["approve", "reject", "withdraw", "approved", "rejected", "withdrawn"]) {
        const person = await clone("s2.review@student.guc.edu.eg", `slot-${action}`, `Slot change: ${action}`);
        const timetable = await StudentSchedule.findOne({ student: person._id });
        const offering = await CourseOffering.findById(timetable.entries[0].offering);
        await api(person.email, "/overrides/slot-changes", "POST", { academicTermId: String(timetable.academicTerm), offeringId: offering.id,
            slotType: "lecture", preferenceNote: `Evaluation case ${action}: prefer lecture group 2.` }, 201);
        const request = await OverrideRequest.findOne({ student: person._id, requestKind: "slot_change" });
        if (action === "withdrawn") await api(person.email, `/overrides/slot-changes/${request.id}/withdraw`, "PATCH", {});
        if (["approved", "rejected"].includes(action)) await api(advisor, `/overrides/${request.id}/resolve`, "PUT", {
            action: action === "approved" ? "approve" : "reject", responseNote: `Evaluation history: ${action}.`,
            ...(action === "approved" ? { replacementSlotId: offering.slots.find((s) => s.type === "lecture" && s.groupNumber === "2").id } : {}),
        });
    }
    for (const action of ["open", "withdraw", "withdrawn", "completed"]) {
        const person = await clone("s2.normalone@student.guc.edu.eg", `swap-${action}`, `Normal schedule swap: ${action}`);
        const timetable = await StudentSchedule.findOne({ student: person._id });
        await api(person.email, "/swap-requests", "POST", { academicTermId: String(timetable.academicTerm), desiredGroupIds: [manifest.groups["2"]] }, 201);
        const request = await SwapRequest.findOne({ requester: person._id });
        if (action === "withdrawn") await api(person.email, `/swap-requests/${request.id}/withdraw`, "PUT", {});
        if (action === "completed") {
            const peer = await clone("s2.normaltwo@student.guc.edu.eg", "swap-completer", "Historical completed swap counterpart");
            await api(peer.email, `/swap-requests/${request.id}/complete`, "POST", {});
        }
    }
    for (const action of ["approve", "reject", "approved", "rejected"]) {
        const person = await clone("s2.exit@student.guc.edu.eg", `exit-${action}`, `Exit exam: ${action}`, { schedule: false });
        await api(advisor, "/exit-exam-requests", "POST", { studentId: person.id, courseId: manifest.courses["102"].id,
            reason: "Evaluation: failed course has no valid placement in the remaining graduation terms." }, 201);
        const request = await ExitExamRequest.findOne({ student: person._id });
        if (["approved", "rejected"].includes(action)) await api(coordinator, `/exit-exam-requests/${request.id}/decision`, "POST", {
            decision: action, responseNote: `Evaluation history: exit exam ${action}.`, expectedUpdatedAt: request.updatedAt.toISOString(),
        });
    }
    const template = await GraduationPlan.findOne({ student: (await Student.findOne({ email: "s2.plansubmit@student.guc.edu.eg" }))._id });
    for (const action of ["approve", "reject", "returned"]) {
        const person = await clone("s2.plansubmit@student.guc.edu.eg", `plan-${action}`, `Graduation plan: ${action}`, { schedule: false });
        const plan = await GraduationPlan.create({ ...copy(template), student: person._id });
        if (action === "returned") await api(coordinator, `/graduation-plans/${plan.id}/decision`, "POST", {
            decision: "rejected", responseNote: "Please revise the course distribution and submit again.", expectedUpdatedAt: plan.updatedAt.toISOString(),
        });
    }
    // Generic override history is an explicitly synthetic reader fixture. Slot-change lifecycle above is real.
    const holder = await Student.findOne({ email: "s2.invalid@student.guc.edu.eg" });
    for (const type of ["capacity", "prerequisite", "time_conflict"]) {
        for (const status of ["pending", "approved", "rejected", "withdrawn"]) await OverrideRequest.create({ student: holder._id,
            advisor: holder.advisor, course: manifest.courses["103"].id, academicTerm: manifest.terms.open.id,
            type, status, reason: `Synthetic ${type} / ${status} history; use slot-change cases for live decisions.`,
            ...(status !== "pending" ? { resolvedBy: coordinatorUser._id, resolvedAt: new Date(), responseNote: "Synthetic evaluation history." } : {}),
        });
    }
    // Spread archived decisions over dates for filtering, without falsifying live provider references.
    const archived = await ExtraHoursRequest.find({ status: "rejected", student: (await Student.findOne({ email: "s2.extra@student.guc.edu.eg" }))._id }).sort({ _id: 1 });
    for (const [index, request] of archived.entries()) {
        const createdAt = new Date(Date.now() - (index + 2) * 86400000);
        await ExtraHoursRequest.collection.updateOne({ _id: request._id }, { $set: { createdAt, updatedAt: new Date(createdAt.getTime() + 3600000) } });
    }
    await reconcileEvaluationSeats();
    const valid = await StudentSchedule.findOne({ student: complete._id }).populate("student academicTerm");
    assert.equal((await validateAdvisingSchedule(valid)).blockingCount, 0, "Complete draft must be ready for review");
    return cases;
}

export async function inspectEvaluation({ fresh = false } = {}) {
    const users = await User.find({}).select("fullName email role studentType studentId faculty major currentSemester gpa academicStanding isActive advisor").sort({ email: 1 }).lean();
    const catalogue = await Course.find({ codePrefix: { $ne: "QA" } }).sort({ canonicalCode: 1 }).lean();
    const count = (filter) => users.filter(filter).length;
    const counts = { users: users.length, advisors: count((u) => u.role === "advisor"), coordinators: count((u) => u.role === "coordinator"),
        administrators: count((u) => u.role === "administrator"), advisingStudents: count((u) => u.studentType === "advising"),
        normalStudents: count((u) => u.studentType === "normal"), catalogueCourses: catalogue.length,
        electives: catalogue.filter((c) => c.courseType === "elective").length,
        offerings: await CourseOffering.countDocuments(), schedules: await StudentSchedule.countDocuments(), transcripts: await Transcript.countDocuments() };
    assert(counts.advisors >= 5 && counts.coordinators >= 1 && counts.administrators >= 1 && counts.advisingStudents >= 10 && counts.normalStudents >= 3);
    assert.equal(catalogue.filter((c) => c.canonicalCode !== "CSEN 1010").length, 75, "Repository catalogue must retain all 75 base courses");
    assert(catalogue.some((c) => c.canonicalCode === "CSEN 1010"), "Shared demo Seminar fixture is required");
    assert(counts.electives >= 10);
    const codes = new Set(catalogue.map((c) => c.canonicalCode));
    for (const course of catalogue) for (const prerequisite of course.prerequisites) assert(codes.has(prerequisite), `Unknown prerequisite ${prerequisite}`);
    for (const person of users.filter((u) => u.role === "student")) {
        assert(person.studentId && person.faculty === "MET" && person.currentSemester >= 1 && person.currentSemester <= 10 && person.academicStanding);
    }
    for (const timetable of await StudentSchedule.find({})) {
        assert(users.some((u) => String(u._id) === String(timetable.student)), "Orphan schedule student");
        for (const entry of timetable.entries) {
            const offering = await CourseOffering.findById(entry.offering);
            assert(offering && String(offering.academicTerm) === String(timetable.academicTerm), "Offering must belong to schedule term");
            for (const type of ["lecture", "tutorial", "lab"]) if (entry[`${type}Slot`]) {
                assert(offering.slots.some((s) => s.type === type && String(s._id) === String(entry[`${type}Slot`])), "Invalid embedded slot reference");
            }
        }
    }
    for (const offering of await CourseOffering.find({})) for (const slot of offering.slots) {
        const actual = await StudentSchedule.countDocuments({ entries: { $elemMatch: { offering: offering._id, [`${slot.type}Slot`]: slot._id } } });
        assert.equal(slot.assignedCount, actual, "Seat count drift");
        assert(actual <= slot.maxCapacity, "Overfilled fixture slot");
    }
    const statuses = {};
    for (const Model of [StudentSchedule, SwapRequest, OverrideRequest, ExtraHoursRequest, MandatoryCourseRemovalRequest, GraduationPlan, ExitExamRequest]) {
        statuses[Model.modelName] = await Model.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
    }
    if (fresh) {
        assert.equal(counts.advisingStudents, 15, "Evaluation must have exactly 15 advising students");
        assert.equal(counts.normalStudents, 10, "Evaluation must have exactly 10 normal students");
        assert.equal(counts.users, 32, "25 students plus 7 staff accounts");
        for (const [model, required] of Object.entries({ StudentSchedule: ["draft", "ready_for_student_review", "processed"], SwapRequest: ["open", "completed", "withdrawn"],
            OverrideRequest: ["pending", "approved", "rejected", "withdrawn"], MandatoryCourseRemovalRequest: ["pending", "approved", "rejected"],
            GraduationPlan: ["draft", "submitted", "accepted"], ExitExamRequest: ["pending", "rejected"] })) {
            for (const status of required) assert(statuses[model].some((row) => row._id === status), `${model}: missing ${status}`);
        }
    }
    const terms = await AcademicTerm.find({}).sort({ termStartDate: 1 }).lean();
    return { checkedAt: new Date(), counts, statuses, users, catalogue, terms };
}

// Destructive checks run only on the disposable copy, never on the prepared evaluation DB.
export async function verifyEvaluationWorkflows(baseUrl) {
    assert.equal(mongoose.connection.name, "university_evaluation_check");
    const api = evaluationApi(baseUrl);
    const salma = "salma.advisor@guc.edu.eg", mina = "mina.coordinator@guc.edu.eg";
    const student = async (slug) => Student.findOne({ email: `eval.${slug}@student.guc.edu.eg` });
    let checks = 0;
    const complete = await student("complete-draft");
    let schedule = await StudentSchedule.findOne({ student: complete._id });
    await api(salma, `/advising-schedules/${schedule.id}/ready-for-review`, "POST", { expectedUpdatedAt: schedule.updatedAt.toISOString() }); checks++;
    schedule = await StudentSchedule.findById(schedule.id);
    assert.equal(schedule.status, "ready_for_student_review");
    await api(salma, `/advising-schedules/${schedule.id}/process`, "POST", { expectedUpdatedAt: schedule.updatedAt.toISOString() }); checks++;
    assert.equal((await StudentSchedule.findById(schedule.id)).status, "processed");
    for (const action of ["approve", "reject"]) {
        const person = await student(`plan-${action}`);
        const plan = await GraduationPlan.findOne({ student: person._id });
        await api(mina, `/graduation-plans/${plan.id}/decision`, "POST", { decision: action === "approve" ? "accepted" : "rejected",
            responseNote: "Verified through the evaluation regression API.", expectedUpdatedAt: plan.updatedAt.toISOString() }); checks++;
        assert.equal((await GraduationPlan.findById(plan.id)).status, action === "approve" ? "accepted" : "draft");
    }
    const withdrawalStudent = await student("slot-withdraw");
    const request = await OverrideRequest.findOne({ student: withdrawalStudent._id });
    await api(withdrawalStudent.email, `/overrides/slot-changes/${request.id}/withdraw`, "PATCH", {}); checks++;
    assert.equal((await OverrideRequest.findById(request.id)).status, "withdrawn");
    const short = await Student.findOne({ email: "m9.short@student.guc.edu.eg" });
    const payment = await ExtraHoursRequest.findOne({ student: short._id });
    await api(short.email, `/extra-hours/requests/${payment.id}/payments/wallet`, "POST", {}, 409); checks++;
    assert.equal((await Student.findById(short.id)).walletBalance, short.walletBalance);
    assert.equal((await ExtraHoursRequest.findById(payment.id)).status, "awaiting_payment");
    console.log(`[evaluation] ${checks} additional workflow checks passed: ready/process, plan accept/return, withdrawal, insufficient-wallet refusal without mutation.`);
}
