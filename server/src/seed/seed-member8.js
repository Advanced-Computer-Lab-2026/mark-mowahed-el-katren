// Carpooling demo fixture (Sprint 3, Member 8). Builds the presentation scenario from
// docs/extra-features-team-plan.md: two normal students from one pickup area who both start at
// 08:30, one finishing 14:00 and the other 18:00, plus a driver already offering a morning ride
// (both fit) and a single-seat 14:30 return (only the 14:00 finisher fits). The evaluator approves
// the final seat live. Contract: docs/carpool-contract.md.
//
//   node src/seed/seed-member8.js          shows the target database and changes nothing
//   node src/seed/seed-member8.js --yes    creates the data
//
// `npm run demo` runs it after the other seeds. It refuses any database that isn't on this computer,
// is additive (find-or-create by natural key), and touches only its own dedicated term and accounts.
import "dotenv/config";
import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import RideOffer from "../models/RideOffer.js";
import StudentSchedule from "../models/StudentSchedule.js";
import User, { Student } from "../models/User.js";
import { weekdayOf } from "../services/carpool.js";

const PASSWORD = "Password123!";
const PICKUP = "rehab";
const TERM = { season: "Winter", academicYear: "2035/2036" };

function dayString(date) {
    return date.toISOString().slice(0, 10);
}

function shift(days) {
    // Noon UTC keeps the calendar day stable whatever the offset's hour maths.
    return new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate(), 12) + days * 86400000);
}

/** The next class day (Sun-Thu) at least ten days out, so it is comfortably inside the term. */
function pickRideDate() {
    for (let offset = 10; offset < 24; offset += 1) {
        const date = dayString(shift(offset));
        const weekday = weekdayOf(date);
        if (!["Friday", "Saturday"].includes(weekday)) return { date, weekday };
    }
    throw new Error("Could not find a class day for the carpool demo.");
}

async function findStaff() {
    const coordinator = await User.findOne({ permissionRole: "coordinator" })
        ?? await User.findOne({ email: "mina.coordinator@guc.edu.eg" });
    const administrator = await User.findOne({ permissionRole: "administrator" })
        ?? await User.findOne({ email: "nadia.admin@guc.edu.eg" });
    if (!coordinator || !administrator) {
        throw new Error("No coordinator/administrator found. Run the base seeds first (npm run demo runs them before this).");
    }
    return { coordinator, administrator };
}

async function ensureStudent({ email, fullName, studentId }) {
    const existing = await User.findOne({ email });
    if (existing) return existing;
    return Student.create({
        fullName, email, passwordHash: await User.hashPassword(PASSWORD),
        studentId, studentType: "normal", major: "CS", currentSemester: 5, gpa: 2.5,
    });
}

/** An offering in the demo term with a single lecture group meeting once on `weekday`. */
async function ensureOffering({ course, term, weekday, startTime, endTime, administrator }) {
    const existing = await CourseOffering.findOne({ course: course._id, academicTerm: term._id });
    if (existing) return existing;
    return CourseOffering.create({
        course: course._id, academicTerm: term._id,
        slots: [{ type: "lecture", groupNumber: "1", day: weekday, startTime, endTime, room: "C7.01", maxCapacity: 60, isBiweekly: false }],
        eligibleGroups: [{ major: "CS", semester: 5 }],
        isPublished: true, publishedAt: new Date(), publishedBy: administrator._id, createdBy: administrator._id,
    });
}

function lectureSlotId(offering) {
    return offering.slots.find((slot) => slot.type === "lecture" && slot.groupNumber === "1")._id;
}

async function ensureProcessedSchedule({ student, term, entries, coordinator }) {
    const existing = await StudentSchedule.findOne({ student: student._id, academicTerm: term._id });
    if (existing) return existing;
    return StudentSchedule.create({
        student: student._id, academicTerm: term._id, scheduleType: "standard", status: "processed",
        entries, assignedBy: coordinator._id, assignedAt: new Date(), createdBy: coordinator._id, updatedBy: coordinator._id,
    });
}

async function ensureRide({ driver, date, direction, departureTime, seatsTotal, meetingNote }) {
    const existing = await RideOffer.findOne({ driver: driver._id, rideDate: date, direction, status: "open" });
    if (existing) return existing;
    return RideOffer.create({ driver: driver._id, rideDate: date, direction, pickupPoint: PICKUP, departureTime, seatsTotal, meetingNote });
}

async function seed() {
    const { coordinator, administrator } = await findStaff();
    const { date, weekday } = pickRideDate();

    const term = (await AcademicTerm.findOne(TERM)) ?? await AcademicTerm.create({
        ...TERM,
        registrationStartDate: shift(-30), registrationEndDate: shift(-20),
        advisingDeadline: shift(-10), swapDeadline: shift(-5),
        termStartDate: shift(-14), teachingStartDate: shift(-7), teachingEndDate: shift(120), termEndDate: shift(130),
        createdBy: administrator._id,
    });

    // Three existing courses supply the names shown on screen; the slot times are set here.
    const courses = await Course.find({ isActive: true }).sort({ codeNumber: 1 }).limit(3);
    if (courses.length < 3) throw new Error("Need at least three active courses. Run seed-courses.js first.");
    const [morningCourse, middayCourse, eveningCourse] = courses;

    const morning = await ensureOffering({ course: morningCourse, term, weekday, startTime: "08:30", endTime: "10:00", administrator });
    const midday = await ensureOffering({ course: middayCourse, term, weekday, startTime: "12:00", endTime: "14:00", administrator });
    const evening = await ensureOffering({ course: eveningCourse, term, weekday, startTime: "16:00", endTime: "18:00", administrator });

    const early = await ensureStudent({ email: "carpool.early@student.guc.edu.eg", fullName: "Carpool Early Finisher", studentId: "88-88001" });
    const late = await ensureStudent({ email: "carpool.late@student.guc.edu.eg", fullName: "Carpool Late Finisher", studentId: "88-88002" });
    const driver = await ensureStudent({ email: "carpool.driver@student.guc.edu.eg", fullName: "Carpool Driver", studentId: "88-88003" });

    // Both start 08:30; Early finishes 14:00, Late finishes 18:00.
    await ensureProcessedSchedule({
        student: early, term, coordinator,
        entries: [
            { offering: morning._id, lectureSlot: lectureSlotId(morning) },
            { offering: midday._id, lectureSlot: lectureSlotId(midday) },
        ],
    });
    await ensureProcessedSchedule({
        student: late, term, coordinator,
        entries: [
            { offering: morning._id, lectureSlot: lectureSlotId(morning) },
            { offering: evening._id, lectureSlot: lectureSlotId(evening) },
        ],
    });

    // The driver already offers a morning ride both fit, and a single-seat 14:30 return only Early fits.
    await ensureRide({ driver, date, direction: "to_campus", departureTime: "07:45", seatsTotal: 2, meetingNote: "Gate 6, by the pharmacy" });
    await ensureRide({ driver, date, direction: "from_campus", departureTime: "14:30", seatsTotal: 1, meetingNote: "Main gate" });

    console.log(`\nCarpool demo ready. Password: ${PASSWORD}`);
    console.log(`  Ride date: ${weekday} ${date} (term ${term.season} ${term.academicYear}, from pickup area "Al Rehab").`);
    console.log("  carpool.early@student.guc.edu.eg   starts 08:30, finishes 14:00 — fits the 07:45 morning ride AND the 14:30 return.");
    console.log("  carpool.late@student.guc.edu.eg    starts 08:30, finishes 18:00 — fits the morning ride, NOT the 14:30 return.");
    console.log("  carpool.driver@student.guc.edu.eg  offers both rides (morning 2 seats, return 1 seat).");
    console.log("  Demo: both students request the morning ride; approve them. Both request the 14:30 return; only Early fits — approve the final seat.");
}

async function main() {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI is not set.");
    if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    const { name, host } = mongoose.connection;
    console.log(`Database: ${name} on ${host}`);
    if (!["127.0.0.1", "localhost", "::1"].includes(host)) throw new Error("Refusing to run: this database isn't on this computer. Use npm run demo.");
    if (process.argv.includes("--yes")) await seed();
    else console.log("Nothing was changed. Run again with --yes to create the carpool demo data.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => mongoose.disconnect());
