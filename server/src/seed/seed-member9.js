// Local demo data for Member 9 (Reqs 86, 88, 91, 93, 94, 98, 99, 101, 127).
//
//   node src/seed/seed-member9.js            shows the target database and what it would do
//   node src/seed/seed-member9.js --yes      creates or resets the demo data
//   node src/seed/seed-member9.js --remove   removes it
//
// Needs the accounts and catalogue from `npm run seed:evaluation`, and a replica set or Atlas.
// It only ever writes to its own students (m9.*), its own term (Winter 2029/2030) and that term's
// offerings. Request workflows use real services, including the Req 92 installment confirmation.
// Historical gateway records use shared factories with explicit fixture references; seeding never
// charges a payment provider.
import "dotenv/config";
import dns from "node:dns";
import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import ExtraHoursInstallmentCharge from "../models/ExtraHoursInstallmentCharge.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import Installment from "../models/Installment.js";
import Notification from "../models/Notification.js";
import ScheduleActivity from "../models/ScheduleActivity.js";
import StudentSchedule from "../models/StudentSchedule.js";
import WalletTransaction from "../models/WalletTransaction.js";
import User, { Administrator, Advisor, Coordinator, Student } from "../models/User.js";
import { eligibleOtherOfferings, loadEligibilityContext } from "../services/courseEligibility.js";
import { reverseFinancialRecord } from "../services/extraHoursFinancials.js";
import { confirmDeferredInstallment } from "../services/extraHoursDeferred.js";
import { payFromWallet } from "../services/extraHoursPayments.js";
import { buildExtraHoursFinancialRecord, chooseExtraHoursSettlement } from "../services/extraHoursSettlement.js";
import { decideExtraHoursRequest, previewExtraHoursRequest, submitExtraHoursRequest, withdrawExtraHoursRequest } from "../services/extraHoursWorkflow.js";

const YEAR = "2029/2030", SEASON = "Winter", PASSWORD = "Password123!", ALLOWANCE = 30;
const EMAILS = /^m9\.[a-z]+@student\.guc\.edu\.eg$/;
const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const TIMES = [["08:30", "10:00"], ["10:15", "11:45"], ["12:00", "13:30"], ["13:45", "15:15"], ["15:45", "17:15"]];

// [email name, full name, opening wallet balance, what the demo record is for]
const STUDENTS = [
    ["pending", "Pending Payer", 0, "Request waiting for the coordinator (86)"],
    ["rejected", "Rejected Payer", 0, "Rejected request (86)"],
    ["withdrawn", "Withdrawn Payer", 0, "Withdrawn request"],
    ["choice", "Choice Payer", 0, "Approved, must choose a settlement option (88)"],
    ["wallet", "Wallet Payer", 5000, "Pay Now chosen, wallet covers the amount (91)"],
    ["short", "Short Payer", 100, "Pay Now chosen, wallet too small, use the gateway (91)"],
    ["failed", "Failed Payer", 0, "Gateway payment failed, retry it (93)"],
    ["cancelled", "Cancelled Payer", 0, "Gateway payment cancelled, retry it (93)"],
    ["open", "Open Payer", 0, "Ready to open Stripe checkout (91, 93)"],
    ["paidwallet", "Paid Wallet Payer", 4000, "Paid from the wallet: receipt (94)"],
    ["paidgateway", "Paid Gateway Payer", 0, "Paid through the gateway: receipt (94), refundable (101, 102)"],
    ["refunded", "Refunded Payer", 0, "Paid, then refunded to the wallet (101, 127)"],
    ["deferred", "Deferred Payer", 0, "Deferred to the next installment: confirmation (94)"],
    ["dropped", "Dropped Payer", 0, "Deferred charge cancelled (101, 127)"],
    ["ready", "Ready Installment", 0, "Chose the next installment and has one open: confirm it in the browser (92)"],
    ["noinstallment", "No Installment", 0, "Chose the next installment but has none open: confirmation is refused (92)"],
];
const emailOf = (name) => `m9.${name}@student.guc.edu.eg`;
const day = (n) => new Date(Date.now() + n * 86400000);

async function removeDemoData() {
    const students = await User.find({ email: EMAILS, role: "student" }).select("_id");
    const ids = students.map((student) => student._id);
    // Give back any seat taken by assigning sessions to a demo student.
    for (const schedule of await StudentSchedule.find({ student: { $in: ids } })) {
        for (const entry of schedule.entries) for (const slot of [entry.lectureSlot, entry.tutorialSlot, entry.labSlot].filter(Boolean)) {
            await CourseOffering.updateOne({ _id: entry.offering, slots: { $elemMatch: { _id: slot, assignedCount: { $gt: 0 } } } }, { $inc: { "slots.$.assignedCount": -1 } });
        }
    }
    for (const Model of [ExtraHoursInstallmentCharge, Installment, ExtraHoursFinancialRecord, ExtraHoursRequest, WalletTransaction, StudentSchedule]) await Model.deleteMany({ student: { $in: ids } });
    await ScheduleActivity.deleteMany({ student: { $in: ids } });
    await Notification.deleteMany({ recipient: { $in: ids } });
    await User.deleteMany({ _id: { $in: ids } });
    return ids.length;
}

async function removeTermIfUnused() {
    const term = await AcademicTerm.findOne({ academicYear: YEAR, season: SEASON });
    if (!term) return;
    if (await StudentSchedule.exists({ academicTerm: term._id })) { console.log(`${SEASON} ${YEAR} is still used by other schedules, so it was kept.`); return; }
    await CourseOffering.deleteMany({ academicTerm: term._id });
    await term.deleteOne();
}

async function ensureTerm(administrator) {
    // Opened now and closing far ahead, so the demo never goes stale.
    const dates = { registrationStartDate: day(-30), registrationEndDate: new Date("2029-08-01"), advisingDeadline: new Date("2029-08-20"), swapDeadline: new Date("2029-08-25"),
        termStartDate: new Date("2029-09-01"), teachingStartDate: new Date("2029-09-08"), teachingEndDate: new Date("2029-12-20"), termEndDate: new Date("2029-12-31") };
    return (await AcademicTerm.findOne({ academicYear: YEAR, season: SEASON }))
        ?? AcademicTerm.create({ academicYear: YEAR, season: SEASON, ...dates, createdBy: administrator._id });
}

async function ensureOfferings(term, administrator) {
    const courses = await Course.find({ isActive: true, courseType: { $ne: "elective" }, recommendedSemester: { $lte: 5 },
        offeringSeason: { $in: [SEASON, "Any"] }, majorScope: { $in: ["CS", "BOTH"] }, prerequisites: { $size: 0 } }).sort({ canonicalCode: 1 });
    let index = 0;
    for (const course of courses) {
        if (await CourseOffering.exists({ course: course._id, academicTerm: term._id })) continue;
        const slots = [];
        for (const [type, hours] of [["lecture", course.lectureHours], ["tutorial", course.tutorialHours], ["lab", course.labHours]]) {
            if (!hours) continue;
            const [startTime, endTime] = TIMES[Math.floor(index / DAYS.length) % TIMES.length];
            slots.push({ type, groupNumber: "1", day: DAYS[index % DAYS.length], startTime, endTime, room: `M9-${index}`, maxCapacity: 30 });
            index += 1;
        }
        await CourseOffering.create({ course: course._id, academicTerm: term._id, slots, isPublished: true, publishedAt: new Date(), publishedBy: administrator._id,
            eligibleGroups: [{ major: "CS", semester: course.recommendedSemester }], createdBy: administrator._id });
    }
}

// A draft of exactly the allowance, plus one more course of at most three hours to request.
function pickCourses(offerings) {
    const byTotal = new Map([[0, []]]);
    for (const offering of offerings) for (const [total, chosen] of [...byTotal]) {
        const next = total + offering.course.creditHours;
        if (next <= ALLOWANCE && !byTotal.has(next)) byTotal.set(next, [...chosen, offering]);
    }
    const draft = byTotal.get(ALLOWANCE);
    const extra = draft && offerings.find((offering) => offering.course.creditHours <= 3 && !draft.includes(offering));
    if (!extra) throw new Error("The catalogue has no set of courses for a 30-hour draft plus an extra one. Run npm run seed:evaluation first.");
    return { draft, extra };
}

async function seed() {
    const [coordinator, administrator, advisors] = await Promise.all([
        Coordinator.findOne({ isActive: true }), Administrator.findOne({ isActive: true }), Advisor.find({ isActive: true, inAdvisingSystem: true }).sort({ fullName: 1 }).limit(2)]);
    if (!coordinator || !administrator || advisors.length < 2 || !await Course.exists({})) throw new Error("Run npm run seed:evaluation first: accounts or courses are missing.");
    await Promise.all([ExtraHoursRequest, ExtraHoursFinancialRecord, ExtraHoursInstallmentCharge, Installment, WalletTransaction].map((Model) => Model.init()));
    await removeDemoData();
    const term = await ensureTerm(administrator);
    await ensureOfferings(term, administrator);
    const passwordHash = await User.hashPassword(PASSWORD);
    const offerings = await CourseOffering.find({ academicTerm: term._id, isPublished: true }).populate("course");
    const made = {};

    for (const [index, [name, fullName, walletBalance]] of STUDENTS.entries()) {
        const advisor = advisors[index % 2];
        const student = await Student.create({ fullName, email: emailOf(name), passwordHash, studentId: `99-9${String(index + 1).padStart(4, "0")}`, studentType: "advising",
            major: "CS", currentSemester: 5, gpa: 2.1, walletBalance, advisor: advisor._id, advisorHistory: [{ advisor: advisor._id, assignedAt: new Date(), assignedBy: coordinator._id }] });
        const { draft, extra } = pickCourses(eligibleOtherOfferings(offerings, await loadEligibilityContext(student, term)));
        await StudentSchedule.create({ student: student._id, academicTerm: term._id, scheduleType: "advising", status: "draft", selectedCourses: draft.map((item) => item._id), createdBy: advisor._id, updatedBy: advisor._id });
        const body = { studentId: student.id, academicTermId: term.id, requestedItems: [{ offeringId: extra.id, requestedExtraHours: extra.course.creditHours }] };
        const { quoteFingerprint } = await previewExtraHoursRequest(advisor, body);
        const request = await submitExtraHoursRequest(advisor, { ...body, quoteFingerprint, reason: "Needs this course to stay on the study plan." });
        made[name] = { student, request, id: request.id, advisor };
    }

    const { pending: _pending, withdrawn, rejected, ...approved } = made;
    await withdrawExtraHoursRequest(withdrawn.advisor, withdrawn.id, {});
    await decideExtraHoursRequest(coordinator, rejected.id, { action: "reject", responseNote: "The course can be taken next term." });
    for (const { id } of Object.values(approved)) await decideExtraHoursRequest(coordinator, id, { action: "approve", responseNote: "Within the three-hour limit." });
    const { choice: _choice, deferred, dropped, ready, noinstallment, ...paying } = approved;
    for (const { student, id } of Object.values(paying)) await chooseExtraHoursSettlement(student, id, { choice: "pay_now" });

    // Historical fixtures are constructed locally, never by charging Stripe.
    // FIXTURE references are deliberately distinct from real Stripe transaction IDs.
    async function historicalGateway(item, status) {
        const request = await ExtraHoursRequest.findById(item.id);
        const reference = `FIXTURE-${item.id}`;
        request.paymentAttempts.push({ provider: "stripe", status, amount: request.totalCost, currency: request.currency,
            finishedAt: new Date(), transactionReference: status === "succeeded" ? reference : null,
            failureReason: status === "succeeded" ? null : "Historical test fixture. Retry on Stripe." });
        if (status === "succeeded") {
            await buildExtraHoursFinancialRecord({ request, paymentMethod: "gateway", transactionReference: reference, confirmedAt: new Date() }).save();
            request.status = "paid";
            request.history.push({ action: "paid", actor: item.student._id, fromStatus: "awaiting_payment", toStatus: "paid", reference,
                note: "Historical demo fixture; no provider charge was made." });
            await StudentSchedule.updateOne({ student: item.student._id, academicTerm: term._id },
                { $addToSet: { selectedCourses: { $each: request.requestedCourses.map(course => course.offering) } }, $inc: { __v: 1 } });
        }
        await request.save();
    }
    await payFromWallet(paying.paidwallet.student, paying.paidwallet.id, {});
    await historicalGateway(paying.paidgateway, "succeeded");
    await historicalGateway(paying.refunded, "succeeded");
    await historicalGateway(paying.failed, "failed");
    await historicalGateway(paying.cancelled, "cancelled");
    // The open account starts its real Stripe checkout when the student clicks Pay.
    const reverse = async ({ id }, reason) => {
        const record = await ExtraHoursFinancialRecord.findOne({ request: id });
        await reverseFinancialRecord(administrator, record.id, { reason, version: record.__v });
    };
    await reverse(paying.refunded, "The student dropped the course.");

    for (const item of [deferred, dropped]) {
        await chooseExtraHoursSettlement(item.student, item.id, { choice: "deferred_installment" });
        // Two real installments, then the real Req 92 writer, so the charge links to one of them.
        await Installment.create([
            { student: item.student._id, academicTerm: term._id, sequence: 1, reference: `${SEASON} ${YEAR} installment 1 (${item.student.studentId})`, dueDate: day(-10), status: "paid" },
            { student: item.student._id, academicTerm: term._id, sequence: 2, reference: `${SEASON} ${YEAR} installment 2 (${item.student.studentId})`, dueDate: day(60) },
        ]);
        await confirmDeferredInstallment(item.student, item.id, {});
    }
    await reverse(dropped, "The student chose not to take the course.");

    // Req 92 journey, left unconfirmed on purpose. Sign in as m9.ready and confirm it on the request
    // page; m9.noinstallment shows the refusal when the student has no open installment.
    for (const item of [ready, noinstallment]) await chooseExtraHoursSettlement(item.student, item.id, { choice: "deferred_installment" });
    await Installment.create([
        { student: ready.student._id, academicTerm: term._id, sequence: 1, reference: `${SEASON} ${YEAR} installment 1 (${ready.student.studentId})`, dueDate: day(-10), status: "paid" },
        { student: ready.student._id, academicTerm: term._id, sequence: 2, reference: `${SEASON} ${YEAR} installment 2 (${ready.student.studentId})`, dueDate: day(60) },
        { student: ready.student._id, academicTerm: term._id, sequence: 3, reference: `${SEASON} ${YEAR} installment 3 (${ready.student.studentId})`, dueDate: day(120) },
    ]);

    console.log(`\nDemo term: ${SEASON} ${YEAR}. Password for every demo student: ${PASSWORD}`);
    for (const [name, , , note] of STUDENTS) {
        const request = await ExtraHoursRequest.findById(made[name].id);
        console.log(`  ${emailOf(name).padEnd(40)} ${made[name].student.studentId}  ${request.status.padEnd(24)} ${note}`);
    }
    console.log(`Staff: ${coordinator.email} (coordinator), ${administrator.email} (administrator), ${advisors.map((advisor) => advisor.email).join(", ")} (advisors)`);
}

async function main() {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI is not set.");
    if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
    // Historical fixtures never contact Stripe.
    delete process.env.STRIPE_SECRET_KEY;
    if (uri.startsWith("mongodb+srv:")) dns.setServers(["8.8.8.8", "1.1.1.1"]);
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log(`Database: ${mongoose.connection.name} on ${mongoose.connection.host}`);
    if (process.argv.includes("--remove")) {
        const count = await removeDemoData();
        await removeTermIfUnused();
        console.log(`Removed ${count} demo students and their records.`);
    } else if (process.argv.includes("--yes")) await seed();
    else console.log(`Nothing was changed. Run again with --yes to create or reset ${STUDENTS.length} m9.* demo students in ${SEASON} ${YEAR}, or --remove to delete them.`);
}

main().catch((error) => { console.error(`Seed failed: ${error.message}`); process.exitCode = 1; }).finally(() => mongoose.disconnect());
