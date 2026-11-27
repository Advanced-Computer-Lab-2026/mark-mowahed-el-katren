import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import Transcript from "../models/Transcript.js";
import { Advisor, Student } from "../models/User.js";

// Isolated, repeatable fixture for Slice 1 (Reqs 71 and 73). This intentionally
// does not use the application's MONGO_URI and never clears collections.
const uri = process.env.SLICE1_MONGO_URI;
if (!uri) throw new Error("Set SLICE1_MONGO_URI to a disposable database ending in _slice1_test.");
const parsed = new URL(uri);
const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
if (!database.endsWith("_slice1_test")) {
    throw new Error(`Refusing database '${database}': its name must end in _slice1_test.`);
}

const PASSWORD = "Slice1Test!2026";
const TERM_KEY = { academicYear: "2026/2027", season: "Winter" };
const STUDENT_EMAIL = "member8.slice1@student.guc.edu.eg";
const ADVISOR_EMAIL = "member8.slice1.advisor@guc.edu.eg";
const codes = ["MTS 301", "MTS 302", "MTS 303", "MTS 304", "MTS 305", "MTS 306", "MTS 307", "MTS 308", "MEL 301", "MPR 201"];

function dates() {
    const day = (value) => new Date(value);
    return {
        registrationStartDate: day("2026-08-01"), registrationEndDate: day("2026-09-01"),
        termStartDate: day("2026-09-15"), termEndDate: day("2027-01-20"),
        teachingStartDate: day("2026-09-15"), teachingEndDate: day("2027-01-10"),
        advisingDeadline: day("2027-01-01"), swapDeadline: day("2027-01-05"),
    };
}

async function run() {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    let advisor = await Advisor.findOne({ email: ADVISOR_EMAIL });
    if (!advisor) advisor = await Advisor.create({ fullName: "Member 8 Slice 1 Advisor", email: ADVISOR_EMAIL, passwordHash, inAdvisingSystem: true, addedAt: new Date() });

    let student = await Student.findOne({ email: STUDENT_EMAIL });
    if (!student) student = await Student.create({
        fullName: "Member 8 Slice 1 Student", email: STUDENT_EMAIL, passwordHash,
        studentId: "99-80001", studentType: "advising", currentSemester: 8, major: "CS",
        gpa: 3.2, isActive: true, advisor: advisor._id,
    });
    else {
        student.advisor = advisor._id;
        student.currentSemester = 8;
        student.major = "CS";
        student.gpa = 3.2;
        student.isActive = true;
        await student.save();
    }

    let term = await AcademicTerm.findOne(TERM_KEY);
    if (!term) term = await AcademicTerm.create({ ...TERM_KEY, ...dates() });

    const courseByCode = new Map();
    for (const [index, code] of codes.entries()) {
        const [codePrefix, codeNumber] = code.split(" ");
        const isPrerequisite = code === "MPR 201";
        let course = await Course.findOne({ canonicalCode: code });
        if (!course) course = await Course.create({
            codePrefix, codeNumber, title: `Member 8 Slice 1 ${code}`, courseType: isPrerequisite ? "core" : "elective",
            majorScope: "CS", recommendedSemester: isPrerequisite ? 2 : 3,
            offeringSeason: "Any", lectureHours: isPrerequisite ? 1 : 3,
            tutorialHours: 0, labHours: 0, prerequisites: code === "MEL 301" ? ["MPR 201"] : [], isActive: true,
        });
        courseByCode.set(code, course);
    }

    const offerings = new Map();
    for (const code of codes.slice(0, 9)) {
        const course = courseByCode.get(code);
        let offering = await CourseOffering.findOne({ course: course._id, academicTerm: term._id });
        const slots = [{ type: "lecture", groupNumber: "M8", day: "Monday", startTime: "09:00", endTime: "10:30", room: `M8-${codeNumber(code)}`, maxCapacity: 30 }];
        if (!offering) offering = await CourseOffering.create({ course: course._id, academicTerm: term._id, isPublished: true, publishedAt: new Date(), slots });
        else { offering.isPublished = true; offering.publishedAt ??= new Date(); offering.slots = slots; await offering.save(); }
        offerings.set(code, offering);
    }

    await Transcript.findOneAndUpdate(
        { student: student._id, academicTerm: term._id },
        { student: student._id, academicTerm: term._id, entries: [{ course: courseByCode.get("MPR 201")._id, grade: 3, outcome: "passed" }] },
        { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    const existing = codes.slice(0, 8).map((code) => offerings.get(code)._id);
    const sessionOffering = offerings.get("MTS 301");
    let schedule = await StudentSchedule.findOne({ student: student._id, academicTerm: term._id });
    const scheduleData = {
        student: student._id, academicTerm: term._id, scheduleType: "advising", scheduleGroup: null,
        selectedCourses: existing,
        entries: [{ offering: sessionOffering._id, lectureSlot: sessionOffering.slots[0]._id }],
        status: "draft", assignedBy: advisor._id, assignedAt: new Date(), createdBy: advisor._id, updatedBy: advisor._id,
    };
    if (!schedule) schedule = await StudentSchedule.create(scheduleData);
    else { Object.assign(schedule, scheduleData); await schedule.save(); }

    // One settled request contributes 3 usable hours to Req 73's summary.
    const extraOffering = offerings.get("MTS 308");
    const requestBase = {
        student: student._id, advisor: advisor._id, academicTerm: term._id,
        requestedCourses: [{ course: courseByCode.get("MTS 308")._id, offering: extraOffering._id, canonicalCode: "MTS 308", title: "Member 8 Slice 1 MTS 308", courseCreditHours: 3, requestedExtraHours: 3, isRepeated: false, ratePerHour: 800, costSubtotal: 2400 }],
        totalCourseCreditHours: 3, totalExtraHours: 3, totalCost: 2400, currency: "EGP",
        eligibility: {
            schedule: schedule._id, scheduleVersion: 0, gpa: 3.2, currentSemester: 8, baseAllowance: 24,
            standardAllowance: 24, currentSelectedHours: 24, existingActiveExtraHours: 0,
            projectedTotalHours: 27, maximumExtraHours: 3,
            graduation: { studentId: student._id.toString(), academicTermId: term._id.toString(), verified: false, withinOneYear: false, source: "member8_slice1_fixture", reference: null },
            checkedAt: new Date(), rulesVersion: "extra-hours-v1",
        },
        reason: "Member 8 Slice 1 fixture only.",
    };
    await ExtraHoursRequest.deleteMany({ student: student._id, academicTerm: term._id, "requestedCourses.canonicalCode": "MTS 308" });
    const paid = await ExtraHoursRequest.create({
        ...requestBase, status: "paid", settlementOption: "pay_now", settlementSelectedAt: new Date(),
        history: [{ action: "paid", actor: advisor._id, toStatus: "paid", at: new Date() }],
    });
    console.log(`Database: ${database}`);
    console.log(`Advisor: ${ADVISOR_EMAIL} / ${PASSWORD}`);
    console.log(`Student: ${STUDENT_EMAIL} / ${PASSWORD}`);
    console.log(`Term: ${term.academicYear} ${term.season}; schedule ${schedule._id}`);
    console.log(`Initial summary should be selected 24, allowed 24, extra 3, remaining 3 (8 selected 3-hour offerings).`);
    console.log(`Eligible elective to add: MEL 301 (3 hours; prerequisite MPR 201 is passed).`);
    console.log(`Settled extra-hours request: ${paid._id} (paid, 3 extra hours).`);
    console.log("Selected-course exclusion check: MTS 308 is already in the draft and must not appear in eligible electives.");
}

function codeNumber(code) { return code.split(" ")[1]; }

run().catch((error) => {
    console.error("Slice 1 seed failed:", error.message);
    process.exitCode = 1;
}).finally(async () => {
    await mongoose.disconnect();
});
