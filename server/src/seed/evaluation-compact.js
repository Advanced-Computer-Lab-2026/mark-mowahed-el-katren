// Keep a small evaluation roster while reusing the shared builders' validated preconditions.
// Multiple workflows share a student; separate terms keep their schedules independent.
import assert from "node:assert/strict";
import mongoose from "mongoose";
import User, { Student } from "../models/User.js";
import StudentSchedule from "../models/StudentSchedule.js";
import CourseOffering from "../models/CourseOffering.js";
import Course from "../models/Course.js";
import Transcript from "../models/Transcript.js";
import { evaluateBachelorProjectEligibility } from "../services/bachelorProject.js";
import OverrideRequest from "../models/OverrideRequest.js";
import SwapRequest from "../models/SwapRequest.js";
import GraduationPlan from "../models/GraduationPlan.js";
import ExitExamRequest from "../models/ExitExamRequest.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import { evaluationApi, reconcileEvaluationSeats } from "./evaluation-fixtures.js";

const advising = [
    ["s2.create", "nora.nabil", "Nora Nabil", "64-12345", "Clean workspace: preferences supplied; create a schedule and requests live."],
    ["eval.complete-draft", "karim.samir", "Karim Samir", "64-12346", "Complete valid draft; mark ready, process; paid wallet receipt in payment term."],
    ["m2.probation", "farah.tarek", "Farah Tarek", "65-22341", "Probation and allowance restrictions; advisor Ahmed."],
    ["m2.bachelor", "yassin.adel", "Yassin Adel", "65-22342", "Bachelor-project eligible; empty draft to build live; advisor Ahmed."],
    ["s2.draft", "maya.hany", "Maya Hany", "66-32341", "Incomplete draft and mandatory course; pending extra hours in payment term; rejected/withdrawn/refunded history."],
    ["m2.rem3fail", "adam.fady", "Adam Fady", "66-32342", "Mandatory removal: pending MATH 103 and PHYS 101 plus approved/rejected history; advisor Ahmed."],
    ["s2.planprivate", "jana.wael", "Jana Wael", "67-42341", "Incomplete private graduation draft; cancelled deferred-payment history."],
    ["eval.plan-approve", "seif.ashraf", "Seif Ashraf", "67-42342", "Submitted graduation plan to accept or return; processed schedule; paid gateway receipt."],
    ["s2.planaccept", "lina.hossam", "Lina Hossam", "68-52341", "Accepted graduation plan and deferred-payment confirmation."],
    ["s2.inactive", "ziad.mostafa", "Ziad Mostafa", "68-52342", "Inactive account refusal; holds the one-seat FULL lecture."],
    ["s2.exit", "s2.exit", "Exit Exam Student", "98-00019", "Pending exit exam plus rejected history; reject then submit a revised request, or approve."],
    ["s2.review", "s2.review", "Schedule Review Student", "98-00006", "Ready schedule; lecture/tutorial/lab requests for independent approve, reject and withdraw actions."],
    ["m9.wallet", "m9.wallet", "Wallet Payment Student", "99-90005", "Awaiting payment; sufficient wallet balance."],
    ["m9.short", "m9.short", "Short Wallet Student", "99-90006", "Awaiting payment; insufficient wallet balance, can use Stripe."],
    ["m9.failed", "m9.failed", "Stripe Retry Student", "99-90007", "Failed historical gateway attempt; retry Stripe checkout live."],
];
const normal = [
    ["nora.normal", "Clean normal account: import/build a group schedule live; semester 3 CS."],
    ["hassan.normal", "Clean normal account: import a schedule live; semester 6 CS."],
    ["eval.current-normal", "Current-term real-course timetable and Google Calendar."],
    ["s2.normalone", "Group 5CS1; no request yet: submit a new swap live."],
    ["s2.normaltwo", "Group 5CS2; matching swap partner, no request yet."],
    ["s2.normalwrong", "Different course set: ineligible swap counterpart."],
    ["eval.swap-open", "Open swap plus withdrawn history: complete or withdraw, then submit again."],
    ["eval.swap-completed", "Completed-swap history."],
    ["eval.swap-completer", "Completed-swap counterpart/history."],
    ["sem3.dmet.a", "DMET semester 3 processed real-course timetable."],
];
const email = (key) => `${key}@student.guc.edu.eg`;

export async function compactEvaluation(baseUrl, manifest) {
    assert(process.env.EVALUATION_MODE === "1" && /^university_evaluation(_check)?$/.test(mongoose.connection.name));
    const users = await User.find({}).select("+passwordHash");
    const byEmail = new Map(users.map((u) => [u.email, u]));
    const get = (key) => { const user = byEmail.get(email(key)); assert(user, `Missing compact roster template ${key}`); return user; };
    const retained = [...advising.map(([source]) => get(source)), ...normal.map(([source]) => get(source))];
    assert.equal(retained.length, 25);
    const keep = new Set([...retained, ...users.filter((u) => u.role !== "student")].map((u) => u.id));
    const remap = new Map([...keep].map((id) => [id, new mongoose.Types.ObjectId(id)]));
    // Only borrow compatible, independent history/schedule records. Do not merge transcripts.
    const donors = [
        ["m9.pending", "s2.draft"], ["m9.rejected", "s2.draft"], ["m9.withdrawn", "s2.draft"],
        ["m9.refunded", "s2.draft"], ["m9.paidwallet", "eval.complete-draft"],
        ["m9.paidgateway", "eval.plan-approve"], ["m9.deferred", "s2.planaccept"],
        ["m9.dropped", "s2.planprivate"], ["s2.reopen", "eval.plan-approve"],
        ["eval.exit-approve", "s2.exit"], ["eval.exit-rejected", "s2.exit"],
        ["eval.swap-withdrawn", "eval.swap-open"],
    ];
    for (const [from, to] of donors) remap.set(get(from).id, get(to)._id);
    const oldIds = new Set(users.filter((u) => u.role === "student" && !keep.has(u.id)).map((u) => u.id));
    const scheduleMap = new Map(), pair = new Map();
    const allSchedules = await StudentSchedule.find({}).lean();
    // Prefer a retained student's own timetable, then the pending-payment donor.
    const priority = new Map(donors.map(([from], index) => [get(from).id, index + 1]));
    allSchedules.sort((a, b) => (priority.get(String(a.student)) || 0) - (priority.get(String(b.student)) || 0));
    for (const schedule of allSchedules) {
        const target = remap.get(String(schedule.student));
        if (!target) continue;
        const key = `${target}/${schedule.academicTerm}`;
        if (pair.has(key)) scheduleMap.set(String(schedule._id), pair.get(key));
        else { pair.set(key, schedule._id); scheduleMap.set(String(schedule._id), schedule._id); }
    }
    function rewrite(value) {
        if (value instanceof mongoose.Types.ObjectId) return scheduleMap.get(String(value)) || remap.get(String(value)) || value;
        if (value instanceof Date || value === null) return value;
        if (Array.isArray(value)) return value.map(rewrite);
        if (typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewrite(item)]));
        if (typeof value === "string" && remap.has(value)) return String(remap.get(value));
        return value;
    }
    // Prune whole dependent records before deleting users; preserve IDs of retained records.
    const keptSchedules = new Set([...pair.values()].map(String));
    for (const { name } of await mongoose.connection.db.listCollections().toArray()) {
        if (name.startsWith("system.") || name === "users") continue;
        const collection = mongoose.connection.db.collection(name);
        const rows = await collection.find({}).toArray();
        const writes = [];
        for (const row of rows) {
            let remove = false;
            if (name === "notifications" || name === "calendaroauthstates") remove = true;
            if (name === "studentschedules" && !keptSchedules.has(String(row._id))) remove = true;
            for (const field of ["student", "requester", "completedBy", "recipient", "user"]) {
                if (!row[field] || !oldIds.has(String(row[field]))) continue;
                const borrowing = !["transcripts", "graduationplans", "schedulingpreferences", "calendarconnections"].includes(name);
                if (!borrowing || !remap.has(String(row[field]))) remove = true;
            }
            if (remove) writes.push({ deleteOne: { filter: { _id: row._id } } });
        }
        if (writes.length) await collection.bulkWrite(writes);
        // Delete duplicate schedules first, so remapping cannot violate (student, term) uniqueness.
        for (const row of rows.filter((row) => !writes.some((w) => String(w.deleteOne.filter._id) === String(row._id)))) {
            const changed = rewrite(row);
            await collection.replaceOne({ _id: row._id }, changed);
        }
    }
    await User.deleteMany({ role: "student", _id: { $nin: retained.map((u) => u._id) } });
    const cases = [];
    for (const [source, login, fullName, studentId, scenario] of advising) {
        const person = await Student.findById(get(source)._id);
        Object.assign(person, { email: email(login), fullName, studentId });
        if (["farah.tarek", "jana.wael", "lina.hossam"].includes(login)) person.major = "DMET";
        // The retained profile supplies academically consistent GPA/semester/advisor values.
        await person.save();
        cases.push({ email: person.email, studentId: person.studentId, scenario, advisor: String(person.advisor) });
    }
    for (const [source, scenario] of normal) {
        const person = get(source);
        cases.push({ email: person.email, studentId: person.studentId, scenario });
    }
    // Refresh immutable display snapshots as part of this seed migration, not through production APIs.
    for (const person of await Student.find({})) {
        await mongoose.connection.db.collection("mandatorycourseremovalrequests").updateMany({ student: person._id }, { $set: { studentIdNumber: person.studentId } });
        await mongoose.connection.db.collection("scheduleactivities").updateMany({ student: person._id }, { $set: { studentId: person.studentId } });
    }
    const fullOwner = await Student.findOne({ email: email("ziad.mostafa") });
    const fullSchedule = await StudentSchedule.findOne({ student: fullOwner._id });
    const offering = await CourseOffering.findById(manifest.courses["101"].offeringId);
    fullSchedule.entries = [{ offering: offering._id, lectureSlot: offering.slots.find((s) => s.groupNumber === "FULL")._id }];
    await fullSchedule.save();
    // Compact resolved history and three independent pending session requests on ONE student.
    const api = evaluationApi(baseUrl), review = email("s2.review"), salma = "salma.advisor@guc.edu.eg";
    const person = await Student.findOne({ email: review });
    async function request(type) {
        await api(review, "/overrides/slot-changes", "POST", { academicTermId: manifest.terms.open.id, offeringId: offering.id,
            slotType: type, preferenceNote: `Evaluation ${type} request: choose another available session.` }, 201);
        return OverrideRequest.findOne({ student: person._id, slotType: type, status: "pending" });
    }
    const approved = await request("lecture");
    await api(salma, `/overrides/${approved.id}/resolve`, "PUT", { action: "approve", responseNote: "Earlier lecture change approved.",
        replacementSlotId: offering.slots.find((s) => s.type === "lecture" && s.groupNumber === "2").id });
    const rejected = await request("lecture");
    await api(salma, `/overrides/${rejected.id}/resolve`, "PUT", { action: "reject", responseNote: "Keep the current lecture for now." });
    const withdrawn = await request("tutorial");
    await api(review, `/overrides/slot-changes/${withdrawn.id}/withdraw`, "PATCH", {});
    for (const type of ["lecture", "tutorial", "lab"]) await request(type);
    // Quotes bind to student identity and schedule state. Resubmit after combining accounts;
    // never copy the old fingerprint and pretend it is still approvable.
    for (const pending of await ExtraHoursRequest.find({ status: "pending" })) {
        const creator = await User.findById(pending.advisor);
        await api(creator.email, `/extra-hours/requests/${pending.id}/withdraw`, "POST", {});
        const body = { studentId: String(pending.student), academicTermId: String(pending.academicTerm),
            requestedItems: pending.requestedCourses.map((item) => ({ offeringId: String(item.offering), requestedExtraHours: item.requestedExtraHours })) };
        const result = await api(creator.email, "/extra-hours/requests/preview", "POST", body);
        await api(creator.email, "/extra-hours/requests", "POST", { ...body, quoteFingerprint: result.quoteFingerprint,
            reason: "Evaluation request: approve or reject, then demonstrate the settlement choice." }, 201);
    }
    // QA courses were added after the shared bachelor template's transcript was built.
    // Account for those synthetic prerequisites without changing the real curriculum grades.
    const bachelor = await Student.findOne({ email: email("yassin.adel") });
    const transcript = await Transcript.findOne({ student: bachelor._id });
    for (const course of await Course.find({ codePrefix: "QA", courseType: "core", recommendedSemester: { $lte: 6 }, majorScope: { $in: ["CS", "BOTH"] } })) {
        if (!transcript.entries.some((entry) => String(entry.course) === course.id)) transcript.entries.push({ course: course._id, outcome: "passed", grade: 2 });
    }
    await transcript.save();
    assert.equal((await evaluateBachelorProjectEligibility(bachelor)).eligible, true, "Bachelor fixture must stay eligible after QA catalogue additions");
    // Keep wallet balances consistent with the histories borrowed for the compact roster.
    for (const [from, to] of [["m9.paidwallet", "karim.samir"], ["m9.refunded", "maya.hany"]]) {
        const person = await Student.findOne({ email: email(to) });
        person.walletBalance = get(from).walletBalance;
        await person.save();
    }
    await reconcileEvaluationSeats();
    manifest.rosterVersion = 2;
    manifest.students = {};
    for (const person of await Student.find({})) manifest.students[person.email === review ? "review" : person.email.split("@")[0]] = {
        id: person.id, studentId: person.studentId, email: person.email, advisor: String(person.advisor || ""), active: person.isActive,
    };
    manifest.schedules = Object.fromEntries((await StudentSchedule.find({})).map((s) => [s.id, { id: s.id, student: String(s.student), term: String(s.academicTerm), status: s.status }]));
    manifest.plans = {};
    manifest.requests = {};
    manifest.evaluationCases = cases;
    manifest.limitations.push("Compact roster: reuse students across independent terms. Some decisions are alternatives on the same pending request; rejected plans/exams can be revised and resubmitted.");
    return cases;
}

export async function verifyCompactEvaluation(baseUrl, manifest) {
    assert.equal(mongoose.connection.name, "university_evaluation_check");
    const invoke = evaluationApi(baseUrl);
    let checks = 0;
    const api = async (...args) => { const result = await invoke(...args); checks++; return result; };
    const salma = "salma.advisor@guc.edu.eg", mina = "mina.coordinator@guc.edu.eg";
    const person = (key) => Student.findOne({ email: email(key) });
    // Clean records are usable starting points, not empty accounts missing prerequisite setup.
    for (const key of ["nora.nabil", "nora.normal", "hassan.normal"]) {
        assert.equal(await StudentSchedule.countDocuments({ student: (await person(key))._id }), 0, `${key} must start without a schedule`);
        await api(email(key), "/auth/me");
    }
    const nora = await person("nora.nabil");
    await api(salma, `/advising-schedules/students/${nora.id}`, "POST", { academicTermId: manifest.terms.open.id }, 201);
    const complete = await person("karim.samir");
    let schedule = await StudentSchedule.findOne({ student: complete._id, academicTerm: manifest.terms.open.id });
    await api(salma, `/advising-schedules/${schedule.id}/ready-for-review`, "POST", { expectedUpdatedAt: schedule.updatedAt.toISOString() });
    schedule = await StudentSchedule.findById(schedule.id);
    await api(salma, `/advising-schedules/${schedule.id}/process`, "POST", { expectedUpdatedAt: schedule.updatedAt.toISOString() });
    assert.equal((await StudentSchedule.findById(schedule.id)).status, "processed");
    const review = await person("s2.review");
    const requests = await OverrideRequest.find({ student: review._id, status: "pending" });
    assert.equal(requests.length, 3);
    const offering = await CourseOffering.findById(manifest.courses["101"].offeringId);
    for (const request of requests) {
        if (request.slotType === "lab") await api(review.email, `/overrides/slot-changes/${request.id}/withdraw`, "PATCH", {});
        else await api(salma, `/overrides/${request.id}/resolve`, "PUT", { action: request.slotType === "lecture" ? "approve" : "reject",
            responseNote: "Compact evaluation check.", ...(request.slotType === "lecture" ? {
                replacementSlotId: offering.slots.find((s) => s.type === "lecture" && s.groupNumber === "1").id,
            } : {}) });
    }
    const examStudent = await person("s2.exit");
    let exam = await ExitExamRequest.findOne({ student: examStudent._id, status: "pending" });
    await api(mina, `/exit-exam-requests/${exam.id}/decision`, "POST", { decision: "rejected", responseNote: "Revise the justification.", expectedUpdatedAt: exam.updatedAt.toISOString() });
    const examOptions = await api(salma, `/exit-exam-requests/options/students/${examStudent.id}`);
    assert(examOptions.rejectedRequests.length >= 2 && examOptions.requestableCourse);
    await api(salma, "/exit-exam-requests", "POST", { studentId: examStudent.id, courseId: exam.course.toString(), reason: "Revised justification: no valid course placement before graduation." }, 201);
    exam = await ExitExamRequest.findOne({ student: examStudent._id, status: "pending" });
    await api(mina, `/exit-exam-requests/${exam.id}/decision`, "POST", { decision: "approved", responseNote: "Revised request approved.", expectedUpdatedAt: exam.updatedAt.toISOString() });
    const seif = await person("seif.ashraf");
    let plan = await GraduationPlan.findOne({ student: seif._id });
    await api(mina, `/graduation-plans/${plan.id}/decision`, "POST", { decision: "rejected", responseNote: "Review then resubmit.", expectedUpdatedAt: plan.updatedAt.toISOString() });
    plan = await GraduationPlan.findById(plan.id);
    await api(salma, `/graduation-plans/${plan.id}/submit`, "POST", { expectedUpdatedAt: plan.updatedAt.toISOString() });
    plan = await GraduationPlan.findById(plan.id);
    await api(mina, `/graduation-plans/${plan.id}/decision`, "POST", { decision: "accepted", responseNote: "Revised plan accepted.", expectedUpdatedAt: plan.updatedAt.toISOString() });
    const swap = await SwapRequest.findOne({ requester: (await person("eval.swap-open"))._id, status: "open" });
    await api(email("s2.normaltwo"), `/swap-requests/${swap.id}/complete`, "POST", {});
    await api(email("s2.normalone"), "/swap-requests", "POST", { academicTermId: manifest.terms.open.id, desiredGroupIds: [manifest.groups["2"]] }, 201);
    const newSwap = await SwapRequest.findOne({ requester: (await person("s2.normalone"))._id, status: "open" });
    await api(email("s2.normalone"), `/swap-requests/${newSwap.id}/withdraw`, "PUT", {});
    const short = await person("m9.short"), wallet = await person("m9.wallet");
    for (const student of [short, wallet]) {
        const payment = await ExtraHoursRequest.findOne({ student: student._id, status: "awaiting_payment" });
        await api(student.email, `/extra-hours/requests/${payment.id}/payments/wallet`, "POST", {}, student.id === short.id ? 409 : 200);
        assert.equal((await Student.findById(student.id)).walletBalance, student.walletBalance - (student.id === short.id ? 0 : payment.totalCost));
    }
    const maya = await person("maya.hany");
    const pendingExtra = await ExtraHoursRequest.findOne({ student: maya._id, status: "pending" });
    await api(mina, `/extra-hours/requests/${pendingExtra.id}/decision`, "PUT", { action: "approve", responseNote: "Approved live by evaluator." });
    await api(maya.email, `/extra-hours/requests/${pendingExtra.id}/settlement-choice`, "POST", { choice: "pay_now" });
    const full = offering.slots.find((s) => s.groupNumber === "FULL");
    assert.equal(full.assignedCount, full.maxCapacity);
    // Financial/student/schedule snapshots must not refer to removed accounts.
    for (const request of await ExtraHoursRequest.find({})) {
        await request.validate();
        assert(await User.exists({ _id: request.student }));
        const schedule = await StudentSchedule.findById(request.eligibility.schedule);
        assert(schedule && String(schedule.student) === String(request.student));
    }
    for (const record of await ExtraHoursFinancialRecord.find({})) {
        await record.validate();
        const request = await ExtraHoursRequest.findById(record.request);
        assert(request && String(request.student) === String(record.student));
    }
    console.log(`[evaluation] ${checks} compact-roster HTTP checks passed, including clean create, ready/process, slot decisions, exit/plan resubmission, swaps and payments.`);
}
