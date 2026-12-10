// Local demo and QA seed for Member 2 (Reqs 59, 60, 63, 64-68) plus Req 69.
//
//   node src/seed/seed-member2.js            shows target database and dry-run summary
//   node src/seed/seed-member2.js --yes      creates or resets Member 2 + Req 69 test data
//   node src/seed/seed-member2.js --remove   removes only m2.* demo students and unused terms
//
// Prerequisites: `npm run seed:evaluation` (staff accounts + 75 MET catalogue courses)
// and a replica set or Atlas cluster (for Req 69 transactional approval/rejection).
// Completely additive: only touches `m2.*@student.guc.edu.eg` students, their records,
// and dedicated term `Winter 2028/2029` (leaving `Winter 2029/2030` from seed-member9 untouched).
import "dotenv/config";
import dns from "node:dns";
import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import ExtraHoursInstallmentCharge from "../models/ExtraHoursInstallmentCharge.js";
import Installment from "../models/Installment.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import MandatoryCourseRemovalRequest from "../models/MandatoryCourseRemovalRequest.js";
import Notification from "../models/Notification.js";
import OverrideRequest from "../models/OverrideRequest.js";
import ScheduleActivity from "../models/ScheduleActivity.js";
import StudentSchedule from "../models/StudentSchedule.js";
import Transcript from "../models/Transcript.js";
import WalletTransaction from "../models/WalletTransaction.js";
import User, { Administrator, Advisor, Coordinator, Student } from "../models/User.js";
import { isEnglishCourse, isGermanCourse } from "../services/bachelorProject.js";
import { decideMandatoryRemovalRequest, submitMandatoryRemovalRequest } from "../services/mandatoryRemovals.js";

const DEMO_YEAR = "2028/2029";
const DEMO_SEASON = "Winter";
const PASSWORD = "Password123!";
const EMAIL_PATTERN = /^m2\.[a-z0-9]+@student\.guc\.edu\.eg$/;

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const TIMES = [
    ["08:30", "10:00"],
    ["10:15", "11:45"],
    ["12:00", "13:30"],
    ["13:45", "15:15"],
    ["15:45", "17:15"],
];

const DEMO_STUDENT_SPECS = [
    ["probation", "Omar Probation", "72-20001", "Req 59: Probation (23h cap, no extra hours) + 4 advising reasons"],
    ["bachelor", "Laila Bachelor", "72-20002", "Reqs 59 & 60: Bachelor-eligible sem 7 CS (empty open draft + Winter offerings)"],
    ["bachelor2fail", "Yassin TwoFails", "72-20003", "Req 59: Bachelor-eligible with 2 failed sem 1-6 courses (boundary)"],
    ["bachelorblock", "Hana RpwBlocked", "72-20004", "Req 59: Bachelor-ineligible (failed RPW 401 English requirement)"],
    ["mandatoryfull", "Karim MandatoryCap", "72-20005", "Req 63: 24h failed mandatory courses matching 24h sem-8 cap"],
    ["rem158", "Nour OverHours", "72-20006", "Req 64: >157 completed hours + 1 fail (deferral_over_157 & second_makeup)"],
    ["rem3fail", "Salim RemovalQueue", "72-20007", "Reqs 64-69: Draft w/ MATH 103 slot + pending/approved/rejected requests"],
    ["undeclared", "Tarek Undeclared", "72-20008", "Req 59: Undeclared major + unattended course (34h cap, bachelor blocked)"],
];

const emailOf = (slug) => `m2.${slug}@student.guc.edu.eg`;
const daysFromNow = (offset) => new Date(Date.now() + offset * 86400000);

function pickExactCreditSubset(courses, targetHours) {
    const dp = new Map([[0, []]]);
    for (const course of courses) {
        const credits = course.creditHours;
        if (!Number.isInteger(credits) || credits <= 0) continue;
        for (const [sum, chosen] of [...dp]) {
            const next = sum + credits;
            if (next <= targetHours && !dp.has(next)) {
                dp.set(next, [...chosen, course]);
            }
        }
    }
    return dp.get(targetHours) ?? null;
}

async function removeDemoData() {
    const students = await User.find({ email: EMAIL_PATTERN, role: "student" }).select("_id");
    const ids = students.map((student) => student._id);
    if (ids.length === 0) {
        return 0;
    }

    const [removalRequests, schedules] = await Promise.all([
        MandatoryCourseRemovalRequest.find({ student: { $in: ids } }).select("_id"),
        StudentSchedule.find({ student: { $in: ids } }),
    ]);

    const removalIds = removalRequests.map((item) => item._id);

    for (const schedule of schedules) {
        for (const entry of schedule.entries) {
            for (const slotId of [entry.lectureSlot, entry.tutorialSlot, entry.labSlot].filter(Boolean)) {
                await CourseOffering.updateOne(
                    { _id: entry.offering, slots: { $elemMatch: { _id: slotId, assignedCount: { $gt: 0 } } } },
                    { $inc: { "slots.$.assignedCount": -1 } }
                );
            }
        }
    }

    for (const Model of [
        ExtraHoursInstallmentCharge,
        Installment,
        ExtraHoursFinancialRecord,
        ExtraHoursRequest,
        MandatoryCourseRemovalRequest,
        WalletTransaction,
        OverrideRequest,
        ScheduleActivity,
        StudentSchedule,
        Transcript,
    ]) {
        await Model.deleteMany({ student: { $in: ids } });
    }
    await Notification.deleteMany({
        $or: [
            { recipient: { $in: ids } },
            { relatedResource: "MandatoryCourseRemovalRequest", relatedResourceId: { $in: removalIds } },
        ],
    });
    await User.deleteMany({ _id: { $in: ids } });
    return ids.length;
}

async function removeDemoTermIfUnused() {
    let removedAny = false;
    for (const season of ["Winter", "Spring"]) {
        const term = await AcademicTerm.findOne({ academicYear: DEMO_YEAR, season });
        if (!term) continue;
        const [hasSchedule, hasTranscript, hasRemoval] = await Promise.all([
            StudentSchedule.exists({ academicTerm: term._id }),
            Transcript.exists({ academicTerm: term._id }),
            MandatoryCourseRemovalRequest.exists({ academicTerm: term._id }),
        ]);
        if (hasSchedule || hasTranscript || hasRemoval) {
            console.log(`${season} ${DEMO_YEAR} is referenced by non-demo records, so it was kept.`);
            continue;
        }
        await CourseOffering.deleteMany({ academicTerm: term._id });
        await term.deleteOne();
        removedAny = true;
    }
    return removedAny;
}

async function ensureTerm(fields) {
    const existing = await AcademicTerm.findOne({ academicYear: fields.academicYear, season: fields.season });
    return existing ?? AcademicTerm.create(fields);
}

async function ensureOpenDemoOfferings(term, administrator, courses) {
    const offeringsByCode = new Map();
    const existingOfferings = await CourseOffering.find({ academicTerm: term._id }).populate("course");
    for (const offering of existingOfferings) {
        if (offering.course?.canonicalCode) {
            offeringsByCode.set(offering.course.canonicalCode, offering);
        }
    }

    let slotSeedIndex = 0;
    for (const course of courses) {
        if (offeringsByCode.has(course.canonicalCode)) {
            continue;
        }
        const slots = [];
        for (const [type, hours] of [
            ["lecture", course.lectureHours],
            ["tutorial", course.tutorialHours],
            ["lab", course.labHours],
        ]) {
            if (!hours) continue;
            // D02: group 1 meets as often as the hours need (2 hours = one weekly meeting; an odd
            // hour adds one every other week), so MATH 301's 4 lecture hours are two lectures.
            // Previously every type got one meeting, which draft validation now reports as missing.
            const meetings = [
                ...Array.from({ length: Math.floor(hours / 2) }, () => false),
                ...(hours % 2 ? [true] : []),
            ];
            for (const isBiweekly of meetings) {
                const day = DAYS[slotSeedIndex % DAYS.length];
                const [startTime, endTime] = TIMES[Math.floor(slotSeedIndex / DAYS.length) % TIMES.length];
                slots.push({
                    type,
                    groupNumber: "1",
                    day,
                    startTime,
                    endTime,
                    room: `M2-${String(slotSeedIndex + 1).padStart(2, "0")}`,
                    maxCapacity: 30,
                    isBiweekly,
                });
                slotSeedIndex += 1;
            }
        }
        if (slots.length === 0) continue;

        const eligibleGroups = [];
        const majors = course.majorScope === "BOTH" ? ["CS", "DMET"] : [course.majorScope];
        for (const major of majors) {
            const sem = course.recommendedSemesterFor(major);
            if (Number.isInteger(sem)) {
                eligibleGroups.push({ major, semester: sem });
            }
        }

        const offering = await CourseOffering.create({
            course: course._id,
            academicTerm: term._id,
            slots,
            isPublished: true,
            publishedAt: new Date(),
            publishedBy: administrator._id,
            eligibleGroups,
            createdBy: administrator._id,
        });
        offeringsByCode.set(course.canonicalCode, offering);
    }

    return offeringsByCode;
}

async function pickStaffAccounts() {
    const [coordinator, administrator, ahmedExact, salmaExact, fallbackAdvisors] = await Promise.all([
        Coordinator.findOne({ isActive: true }).sort({ createdAt: 1 }),
        Administrator.findOne({ isActive: true }).sort({ createdAt: 1 }),
        Advisor.findOne({ email: "ahmed.advisor@guc.edu.eg", isActive: true, inAdvisingSystem: true }),
        Advisor.findOne({ email: "salma.advisor@guc.edu.eg", isActive: true, inAdvisingSystem: true }),
        Advisor.find({ isActive: true, inAdvisingSystem: true }).sort({ fullName: 1 }).limit(5),
    ]);

    const primaryAdvisor = ahmedExact ?? fallbackAdvisors[0];
    const secondaryAdvisor = salmaExact ?? fallbackAdvisors.find((a) => !a._id.equals(primaryAdvisor?._id)) ?? primaryAdvisor;
    if (!coordinator || !administrator || !primaryAdvisor) {
        throw new Error("Run npm run seed:evaluation first: required staff accounts are missing.");
    }
    return { coordinator, administrator, primaryAdvisor, secondaryAdvisor };
}

async function seed() {
    const { coordinator, administrator, primaryAdvisor, secondaryAdvisor } = await pickStaffAccounts();
    const allCourses = await Course.find({ isActive: true }).sort({ recommendedSemester: 1, canonicalCode: 1 });
    if (allCourses.length === 0) {
        throw new Error("Run npm run seed:evaluation first: course catalogue is empty.");
    }
    const courseByCode = new Map(allCourses.map((course) => [course.canonicalCode, course]));
    const requireCourse = (code) => {
        const course = courseByCode.get(code);
        if (!course) {
            throw new Error(`Course ${code} is missing from the catalogue. Run npm run seed:evaluation first.`);
        }
        return course;
    };

    await Promise.all([
        StudentSchedule.init(),
        Transcript.init(),
        MandatoryCourseRemovalRequest.init(),
    ]);

    await removeDemoData();

    const [pastWinter, pastSpring, openWinter, openSpring] = await Promise.all([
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
            createdBy: administrator._id,
        }),
        ensureTerm({
            academicYear: "2024/2025",
            season: "Spring",
            registrationStartDate: new Date("2025-01-05"),
            registrationEndDate: new Date("2025-01-20"),
            advisingDeadline: new Date("2025-01-25"),
            swapDeadline: new Date("2025-01-30"),
            termStartDate: new Date("2025-02-01"),
            termEndDate: new Date("2025-06-15"),
            teachingStartDate: new Date("2025-02-05"),
            teachingEndDate: new Date("2025-05-31"),
            createdBy: administrator._id,
        }),
        ensureTerm({
            academicYear: DEMO_YEAR,
            season: DEMO_SEASON,
            registrationStartDate: daysFromNow(-30),
            registrationEndDate: new Date("2028-08-01"),
            advisingDeadline: new Date("2028-08-20"),
            swapDeadline: new Date("2028-08-25"),
            termStartDate: new Date("2028-09-01"),
            teachingStartDate: new Date("2028-09-08"),
            teachingEndDate: new Date("2028-12-20"),
            termEndDate: new Date("2028-12-31"),
            createdBy: administrator._id,
        }),
        ensureTerm({
            academicYear: DEMO_YEAR,
            season: "Spring",
            registrationStartDate: daysFromNow(-30),
            registrationEndDate: new Date("2029-01-15"),
            advisingDeadline: new Date("2029-01-20"),
            swapDeadline: new Date("2029-01-25"),
            termStartDate: new Date("2029-02-01"),
            teachingStartDate: new Date("2029-02-05"),
            teachingEndDate: new Date("2029-05-31"),
            termEndDate: new Date("2029-06-15"),
            createdBy: administrator._id,
        }),
    ]);

    const winterCatalog = allCourses.filter(
        (course) => ["Winter", "Any"].includes(course.offeringSeason) && course.courseType !== "elective"
    );
    const springCatalog = allCourses.filter(
        (course) => ["Spring", "Any"].includes(course.offeringSeason) && course.courseType !== "elective"
    );
    const [offeringsByCode] = await Promise.all([
        ensureOpenDemoOfferings(openWinter, administrator, winterCatalog),
        ensureOpenDemoOfferings(openSpring, administrator, springCatalog),
    ]);
    const passwordHash = await User.hashPassword(PASSWORD);

    const makeStudent = ({ slug, fullName, studentId, major, currentSemester, gpa, isTransfer = false, walletBalance = 0, advisor }) =>
        Student.create({
            fullName,
            email: emailOf(slug),
            passwordHash,
            studentId,
            studentType: "advising",
            major,
            currentSemester,
            gpa,
            isTransfer,
            walletBalance,
            advisor: advisor._id,
            advisorHistory: [{ advisor: advisor._id, assignedAt: new Date(), assignedBy: coordinator._id }],
        });

    const englishCourses = allCourses.filter(
        (course) => isEnglishCourse(course) && ["BOTH", "CS"].includes(course.majorScope)
    );
    const sem1To6RequiredForCs = allCourses.filter((course) => {
        if (!["BOTH", "CS"].includes(course.majorScope)) return false;
        const sem = course.recommendedSemesterFor("CS");
        if (!Number.isInteger(sem) || sem < 1 || sem > 6) return false;
        if (isEnglishCourse(course) || isGermanCourse(course)) return false;
        return course.courseType === "core" || course.canonicalCode === "MNGT 601";
    });
    const bachelorPassedPool = [...englishCourses, ...sem1To6RequiredForCs];

    // 1. m2.probation (Req 59)
    const probationStudent = await makeStudent({
        slug: "probation",
        fullName: "Omar Probation",
        studentId: "72-20001",
        major: "CS",
        currentSemester: 5,
        gpa: 3.75,
        isTransfer: true,
        advisor: primaryAdvisor,
    });
    await Transcript.create({
        student: probationStudent._id,
        academicTerm: pastWinter._id,
        entries: [
            { course: requireCourse("CSEN 102")._id, outcome: "failed", grade: 5 },
            { course: requireCourse("PHYS 101")._id, outcome: "failed", grade: 5 },
            { course: requireCourse("EDPT 201")._id, outcome: "failed", grade: 5 },
            { course: requireCourse("CHEMP 102")._id, outcome: "unattended", grade: null },
        ],
    });

    // 2. m2.bachelor (Reqs 59 & 60)
    const bachelorStudent = await makeStudent({
        slug: "bachelor",
        fullName: "Laila Bachelor",
        studentId: "72-20002",
        major: "CS",
        currentSemester: 7,
        gpa: 2.3,
        walletBalance: 25000,
        advisor: primaryAdvisor,
    });
    await Transcript.create({
        student: bachelorStudent._id,
        academicTerm: pastSpring._id,
        entries: bachelorPassedPool.map((course) => ({
            course: course._id,
            outcome: "passed",
            grade: 2.0,
        })),
    });
    await StudentSchedule.create({
        student: bachelorStudent._id,
        academicTerm: openWinter._id,
        scheduleType: "advising",
        status: "draft",
        selectedCourses: [],
        createdBy: primaryAdvisor._id,
        updatedBy: primaryAdvisor._id,
    });

    // 3. m2.bachelor2fail (Req 59: 2 failed sem 1-6 courses, still eligible)
    const bachelorTwoFail = await makeStudent({
        slug: "bachelor2fail",
        fullName: "Yassin TwoFails",
        studentId: "72-20003",
        major: "CS",
        currentSemester: 7,
        gpa: 2.45,
        advisor: primaryAdvisor,
    });
    const twoFailCodes = new Set(["CSEN 603", "MNGT 601"]);
    await Transcript.create({
        student: bachelorTwoFail._id,
        academicTerm: pastSpring._id,
        entries: bachelorPassedPool.map((course) => (
            twoFailCodes.has(course.canonicalCode)
                ? { course: course._id, outcome: "failed", grade: 5 }
                : { course: course._id, outcome: "passed", grade: 2.3 }
        )),
    });

    // 4. m2.bachelorblock (Req 59: RPW 401 failed -> bachelor ineligible)
    const bachelorBlocked = await makeStudent({
        slug: "bachelorblock",
        fullName: "Hana RpwBlocked",
        studentId: "72-20004",
        major: "CS",
        currentSemester: 7,
        gpa: 2.5,
        advisor: primaryAdvisor,
    });
    await Transcript.create({
        student: bachelorBlocked._id,
        academicTerm: pastSpring._id,
        entries: bachelorPassedPool.map((course) => (
            course.canonicalCode === "RPW 401"
                ? { course: course._id, outcome: "failed", grade: 5 }
                : { course: course._id, outcome: "passed", grade: 2.3 }
        )),
    });

    // 5. m2.mandatoryfull (Req 63: failed Winter courses totaling exactly 24h for sem 8)
    const mandatoryFull = await makeStudent({
        slug: "mandatoryfull",
        fullName: "Karim MandatoryCap",
        studentId: "72-20005",
        major: "CS",
        currentSemester: 8,
        gpa: 2.4,
        walletBalance: 5000,
        advisor: primaryAdvisor,
    });
    const noPrereqWinterPool = winterCatalog.filter((course) =>
        ["BOTH", "CS"].includes(course.majorScope)
        && course.courseType === "core"
        && course.prerequisites.length === 0
        && (course.recommendedSemesterFor("CS") ?? 99) <= 8
        && offeringsByCode.has(course.canonicalCode)
    );
    const exact24Mandatory = pickExactCreditSubset(noPrereqWinterPool, 24);
    if (!exact24Mandatory) {
        throw new Error("Could not find no-prereq Winter CS courses summing to 24 credit hours.");
    }
    await Transcript.create({
        student: mandatoryFull._id,
        academicTerm: pastWinter._id,
        entries: exact24Mandatory.map((course) => ({
            course: course._id,
            outcome: "failed",
            grade: 5,
        })),
    });
    await StudentSchedule.create({
        student: mandatoryFull._id,
        academicTerm: openWinter._id,
        scheduleType: "advising",
        status: "draft",
        selectedCourses: [],
        createdBy: primaryAdvisor._id,
        updatedBy: primaryAdvisor._id,
    });

    // 6. m2.rem158 (Req 64: >157 completed hours + 2 fails, assigned to secondaryAdvisor for approved Salma fixture)
    const over157Student = await makeStudent({
        slug: "rem158",
        fullName: "Nour OverHours",
        studentId: "72-20006",
        major: "CS",
        currentSemester: 9,
        gpa: 2.2,
        advisor: secondaryAdvisor,
    });
    const targetFailFor158 = requireCourse("CSEN 701");
    const approvedFailFor158 = requireCourse("CHEMP 102");
    let completedHours = 0;
    const passedFor158 = [];
    for (const course of allCourses) {
        if (course.courseType === "elective") continue;
        if (!["BOTH", "CS"].includes(course.majorScope)) continue;
        if (course._id.equals(targetFailFor158._id) || course._id.equals(approvedFailFor158._id)) continue;
        passedFor158.push(course);
        completedHours += course.creditHours;
        if (completedHours >= 162) break;
    }
    if (completedHours <= 157) {
        throw new Error(`Expected >157 completed hours for m2.rem158, got ${completedHours}.`);
    }
    await Transcript.create({
        student: over157Student._id,
        academicTerm: pastWinter._id,
        entries: [
            ...passedFor158.map((course) => ({ course: course._id, outcome: "passed", grade: 2.0 })),
            { course: targetFailFor158._id, outcome: "failed", grade: 5 },
            { course: approvedFailFor158._id, outcome: "failed", grade: 5 },
        ],
    });

    const approvedChemp = await submitMandatoryRemovalRequest(secondaryAdvisor, {
        studentId: over157Student.id,
        academicTermId: openWinter.id,
        courseId: approvedFailFor158.id,
        reasonCategory: "deferral_over_157",
        reason: "Student exceeded 157 completed hours and deferred CHEMP 102.",
    });
    await decideMandatoryRemovalRequest(coordinator, approvedChemp.id, {
        action: "approve",
        responseNote: "Approved prior removal so CHEMP 102 is no longer mandatory.",
        version: approvedChemp.__v,
    });
    await MandatoryCourseRemovalRequest.collection.updateOne(
        { _id: approvedChemp._id },
        { $set: { createdAt: new Date("2026-11-06T12:00:00.000Z") } }
    );

    // 7. m2.rem3fail (Reqs 64-69: 3 open fails + draft w/ reserved slots + pending/rejected requests owned by primaryAdvisor,
    //    plus an approved CHEMP 102 removal so the kept evaluation account shows approved history; see below)
    const removalStudent = await makeStudent({
        slug: "rem3fail",
        fullName: "Salim RemovalQueue",
        studentId: "72-20007",
        major: "CS",
        currentSemester: 4,
        gpa: 2.9,
        advisor: primaryAdvisor,
    });
    const math103 = requireCourse("MATH 103");
    const phys101 = requireCourse("PHYS 101");
    const edpt201 = requireCourse("EDPT 201");
    const chemp102 = requireCourse("CHEMP 102");
    await Transcript.create({
        student: removalStudent._id,
        academicTerm: pastWinter._id,
        entries: [
            { course: requireCourse("CSEN 102")._id, outcome: "passed", grade: 2.3 },
            { course: math103._id, outcome: "failed", grade: 5 },
            { course: phys101._id, outcome: "failed", grade: 5 },
            { course: edpt201._id, outcome: "failed", grade: 5 },
            { course: chemp102._id, outcome: "failed", grade: 5 },
        ],
    });

    const mathOffering = offeringsByCode.get("MATH 103");
    const physOffering = offeringsByCode.get("PHYS 101");
    if (!mathOffering || !physOffering) {
        throw new Error("Expected MATH 103 and PHYS 101 offerings in Winter 2028/2029.");
    }
    const mathLec = mathOffering.slots.find((slot) => slot.type === "lecture");
    const mathTut = mathOffering.slots.find((slot) => slot.type === "tutorial");
    if (mathLec) {
        await CourseOffering.updateOne(
            { _id: mathOffering._id, "slots._id": mathLec._id },
            { $inc: { "slots.$.assignedCount": 1 } }
        );
    }
    if (mathTut) {
        await CourseOffering.updateOne(
            { _id: mathOffering._id, "slots._id": mathTut._id },
            { $inc: { "slots.$.assignedCount": 1 } }
        );
    }
    await StudentSchedule.create({
        student: removalStudent._id,
        academicTerm: openWinter._id,
        scheduleType: "advising",
        status: "draft",
        selectedCourses: [mathOffering._id, physOffering._id],
        entries: [
            {
                course: math103._id,
                offering: mathOffering._id,
                lectureSlot: mathLec?._id ?? null,
                tutorialSlot: mathTut?._id ?? null,
                labSlot: null,
            },
        ],
        createdBy: primaryAdvisor._id,
        updatedBy: primaryAdvisor._id,
    });

    // Approved history on this student (2026-11-27). The approved fixture above belongs to m2.rem158, who is
    // not in the compact 32-account evaluation roster, so compaction deletes it; evaluation:check and the README
    // expect the kept account (Adam Fady) to show approved and rejected history. CHEMP 102 is no longer
    // mandatory for him, so his pending MATH 103 and PHYS 101 cases are unchanged.
    const approvedChempHistory = await submitMandatoryRemovalRequest(primaryAdvisor, {
        studentId: removalStudent.id,
        academicTermId: openWinter.id,
        courseId: chemp102.id,
        reasonCategory: "first_makeup",
        reason: "Student passed the first makeup evaluation before final transcript freeze.",
    });
    await decideMandatoryRemovalRequest(coordinator, approvedChempHistory.id, {
        action: "approve",
        responseNote: "Approved prior removal so CHEMP 102 is no longer mandatory.",
        version: approvedChempHistory.__v,
    });
    await MandatoryCourseRemovalRequest.collection.updateOne(
        { _id: approvedChempHistory._id },
        { $set: { createdAt: new Date("2026-11-06T12:00:00.000Z") } }
    );

    const rejectedEdpt = await submitMandatoryRemovalRequest(primaryAdvisor, {
        studentId: removalStudent.id,
        academicTermId: openWinter.id,
        courseId: edpt201.id,
        reasonCategory: "first_makeup",
        reason: "Advisor initially requested removal while checking workshop makeup score.",
    });
    await decideMandatoryRemovalRequest(coordinator, rejectedEdpt.id, {
        action: "reject",
        responseNote: "Workshop makeup grade is still failing; keep EDPT 201 mandatory.",
        version: rejectedEdpt.__v,
    });
    await MandatoryCourseRemovalRequest.collection.updateOne(
        { _id: rejectedEdpt._id },
        { $set: { createdAt: new Date("2026-11-06T22:30:00.000Z") } }
    );

    const pendingMath = await submitMandatoryRemovalRequest(primaryAdvisor, {
        studentId: removalStudent.id,
        academicTermId: openWinter.id,
        courseId: math103.id,
        reasonCategory: "first_makeup",
        reason: "Approve me to test Req 69: removes MATH 103 from mandatory list & draft and releases its seats.",
    });
    const pendingPhys = await submitMandatoryRemovalRequest(primaryAdvisor, {
        studentId: removalStudent.id,
        academicTermId: openWinter.id,
        courseId: phys101.id,
        reasonCategory: "deferral_restricted_pair",
        reason: "Reject me to test Req 69: verifies PHYS 101 stays mandatory and notifies Ahmed Advisor.",
    });

    // 8. m2.undeclared (Req 59)
    const undeclaredStudent = await makeStudent({
        slug: "undeclared",
        fullName: "Tarek Undeclared",
        studentId: "72-20008",
        major: null,
        currentSemester: 3,
        gpa: 3.1,
        advisor: primaryAdvisor,
    });
    await Transcript.create({
        student: undeclaredStudent._id,
        academicTerm: pastWinter._id,
        entries: [{ course: requireCourse("CSEN 102")._id, outcome: "unattended", grade: null }],
    });

    console.log(`\nMember 2 + Req 69 open demo terms: ${DEMO_SEASON} ${DEMO_YEAR} & Spring ${DEMO_YEAR}. Password for every demo user: ${PASSWORD}`);
    for (const [slug, , studentId, summary] of DEMO_STUDENT_SPECS) {
        console.log(`  ${emailOf(slug).padEnd(36)} ${studentId}  ${summary}`);
    }
    console.log(
        `Staff: ${coordinator.email} (coordinator), ${administrator.email} (admin), `
        + `${primaryAdvisor.email}, ${secondaryAdvisor.email} (advisors)`
    );
    console.log(`Pending Req 69 IDs: MATH 103=${pendingMath.id}, PHYS 101=${pendingPhys.id}`);
}

async function main() {
    const uri = process.env.MONGO_URI;
    if (!uri) throw new Error("MONGO_URI is not set.");
    if (process.env.NODE_ENV === "production") throw new Error("Refusing to run in production.");
    if (uri.startsWith("mongodb+srv:")) dns.setServers(["8.8.8.8", "1.1.1.1"]);

    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
    console.log(`Database: ${mongoose.connection.name} on ${mongoose.connection.host}`);

    if (process.argv.includes("--remove")) {
        const count = await removeDemoData();
        const removedTerm = await removeDemoTermIfUnused();
        console.log(`Removed ${count} Member 2 demo students and their records${removedTerm ? ` (and unused ${DEMO_YEAR} demo terms)` : ""}.`);
    } else if (process.argv.includes("--yes")) {
        await seed();
    } else {
        console.log(
            `Nothing was changed. Run again with --yes to create or reset ${DEMO_STUDENT_SPECS.length} m2.* `
            + `demo students in ${DEMO_SEASON} & Spring ${DEMO_YEAR}, or --remove to delete them.`
        );
    }
}

main()
    .catch((error) => {
        console.error(`Seed failed: ${error.message}`);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
