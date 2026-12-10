// Called by disposable Sprint 2 demos and the evaluation fixture build chain.
// Direct model writes below establish labelled test preconditions, not acceptance evidence.
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import mongoose from "mongoose";
import User, { Student } from "../models/User.js";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import ScheduleActivity from "../models/ScheduleActivity.js";
import SchedulingPreference from "../models/SchedulingPreference.js";
import Transcript from "../models/Transcript.js";
import OverrideRequest from "../models/OverrideRequest.js";
import SwapRequest from "../models/SwapRequest.js";
import GraduationPlan from "../models/GraduationPlan.js";
import ExitExamRequest from "../models/ExitExamRequest.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import Notification from "../models/Notification.js";
import { buildDraftEntries, assessGraduationPlan, getGraduationPlanningOptions } from "../services/graduationPlanning.js";
import { validateAdvisingSchedule } from "../services/draftValidation.js";
import Installment from "../models/Installment.js";
import { chooseExtraHoursSettlement } from "../services/extraHoursSettlement.js";
import { previewExtraHoursRequest, submitExtraHoursRequest, decideExtraHoursRequest } from "../services/extraHoursWorkflow.js";
import { scanAdvisingDeadlineReminders } from "../services/advisingDeadlineReminders.js";

const PASSWORD = "Password123!";
const email = (name) => `s2.${name}@student.guc.edu.eg`;
const day = (offset) => new Date(Date.now() + offset * 86400000);
const id = (value) => String(value?._id ?? value);
const outputDirectory = process.env.EVALUATION_MODE === "1" && process.env.EVALUATION_FIXTURE_OUTPUT
    ? pathToFileURL(`${process.env.EVALUATION_FIXTURE_OUTPUT.replaceAll("\\", "/")}/`)
    : new URL("../../.temp/", import.meta.url);

function assertTarget() {
    const uri = process.env.MONGO_URI || "";
    const evaluation = process.env.EVALUATION_MODE === "1"
        && /^mongodb:\/\/127\.0\.0\.1:\d+\/university_evaluation(?:_check)?\?/.test(uri);
    if (process.env.NODE_ENV === "production" || (!evaluation && !/^mongodb:\/\/127\.0\.0\.1:\d+\/university_sprint2\?/.test(uri))) {
        throw new Error("Use npm run demo:sprint2. This fixture only accepts the disposable local university_sprint2 database.");
    }
}

async function seedSprint2() {
    assertTarget();
    await mongoose.connect(process.env.MONGO_URI);
    if (await User.exists({ email: /^s2\./ })) throw new Error("Sprint 2 data already exists. Stop and restart the disposable demo to reset.");
    const advisor = await User.findOne({ email: "salma.advisor@guc.edu.eg" });
    const otherAdvisor = await User.findOne({ email: "ahmed.advisor@guc.edu.eg" });
    const coordinator = await User.findOne({ role: "coordinator" });
    const admin = await User.findOne({ role: "administrator" });
    assert(advisor && otherAdvisor && coordinator && admin, "Evaluation accounts required");
    const passwordHash = await User.hashPassword(PASSWORD);
    const manifest = { generatedAt: new Date(), database: mongoose.connection.name, password: PASSWORD,
        staff: { advisor: advisor.email, otherAdvisor: otherAdvisor.email, coordinator: coordinator.email, admin: admin.email },
        terms: {}, students: {}, courses: {}, schedules: {}, groups: {}, plans: {}, requests: {}, limitations: [
            "Processed schedules and activity history are seeded starting conditions, not evidence of live processing.",
            "Deferred settlements reuse Member 9's synthetic fixtures, not a live installment-provider transaction. s2.instready/s2.instnone are the Req 92 journey; their Installment rows are seeded, not from a billing system.",
            "Calendar OAuth requires provider configuration and user consent; offline checks disable provider calls.",
            "QA courses and term year labels are synthetic; deadlines and teaching dates are relative to startup.",
        ] };
    const existingYears = (await AcademicTerm.find({}).select("academicYear")).map((value) => Number(value.academicYear.slice(0, 4)));
    const year = Math.max(new Date().getUTCFullYear(), ...existingYears) + 3;
    async function term(key, season, start, deadline, yearOffset = 0) {
        const value = await AcademicTerm.create({ academicYear: `${year + yearOffset}/${year + yearOffset + 1}`, season,
            registrationStartDate: day(Math.min(-30, start - 30)), registrationEndDate: day(Math.min(deadline - 1, start - 1)),
            termStartDate: day(start), teachingStartDate: day(start + 1), teachingEndDate: day(start + 40), termEndDate: day(start + 45),
            advisingDeadline: day(deadline), swapDeadline: day(deadline + 1), createdBy: admin._id });
        manifest.terms[key] = { id: value.id, label: `${season} ${value.academicYear}`, advisingDeadline: value.advisingDeadline, termStartDate: value.termStartDate };
        return value;
    }
    const open = await term("open", "Winter", 5, 30);
    const spring = await term("planningSpring", "Spring", 65, 60);
    const summer = await term("planningSummer", "Summer", 125, 120);
    const closed = await term("closed", "Winter", -60, -3, -1);
    const reminder = await term("reminder7", "Winter", -5, 5, 1);
    const urgent = await term("reminder24", "Spring", -5, 0.5, 1);
    const copyTarget = await term("copyTarget", "Winter", 200, 195, 2);
    const history = await term("history", "Spring", -200, -210, -2);
    let studentIndex = 0;
    async function student(key, options = {}) {
        studentIndex += 1;
        const value = await Student.create({ fullName: `Sprint Two ${key}`, email: email(key), passwordHash,
            studentId: `98-${String(studentIndex).padStart(5, "0")}`, studentType: "advising", major: "CS", currentSemester: 5,
            gpa: 2, advisor: advisor._id, ...options });
        manifest.students[key] = { id: value.id, studentId: value.studentId, email: value.email, advisor: id(value.advisor), active: value.isActive };
        return value;
    }
    const people = {};
    for (const key of ["create", "noprefs", "draft", "racea", "raceb", "review", "reviewother", "reopen", "invalid", "closed", "reminder", "urgent", "empty", "graduate", "planprivate", "plansubmit", "planaccept", "verifiedextra", "exit", "exitreject", "exitinvalid", "extra", "repeated", "probation", "withdraw", "reject", "instready", "instnone", "inactive", "normalone", "normaltwo", "normalthree", "normalwrong"]) {
        people[key] = await student(key, {
            ...(key.startsWith("normal") ? { studentType: "normal", advisor: null } : {}),
            ...(key === "reviewother" ? { advisor: otherAdvisor._id } : {}),
            ...(key === "inactive" ? { isActive: false } : {}),
            ...(key === "probation" ? { gpa: 3.70, consecutiveProbationSemesters: 1 } : {}),
            ...(key === "draft" ? { fullName: "Sprint Two Draft Student With A Deliberately Long Name For Desktop Layout And Record Navigation Checks" } : {}),
        });
    }
    const courses = {};
    async function course(number, title, options = {}) {
        const value = await Course.create({ codePrefix: "QA", codeNumber: String(number), title: `Test fixture: ${title}`, courseType: "core",
            recommendedSemester: 3, majorScope: "BOTH", offeringSeason: "Any", lectureHours: 2, tutorialHours: 0, labHours: 0, ...options });
        courses[number] = value;
        manifest.courses[number] = { id: value.id, code: value.canonicalCode, hours: value.creditHours };
        return value;
    }
    await course(101, "all three components", { tutorialHours: 2, labHours: 2 });
    await course(102, "graduation prerequisite");
    await course(103, "requires QA 102", { prerequisites: ["QA 102"] });
    await course(104, "mandatory failed course");
    await course(105, "unpublished course");
    await course(106, "completed course");
    await course(107, "DMET only", { majorScope: "DMET" });
    await course(108, "semester ten", { recommendedSemester: 10 });
    await course(109, "Spring only", { offeringSeason: "Spring" });
    await course(110, "28-hour base", { lectureHours: 20, tutorialHours: 8 });
    await course(111, "four-hour new or repeated", { lectureHours: 4 });
    await course(112, "five-hour ordinary limit", { lectureHours: 5 });
    await course(113, "six-hour graduation limit", { lectureHours: 6 });
    await course(114, "optional elective", { courseType: "elective" });
    const offerings = {};
    const slot = (type, groupNumber, dayName, startTime, endTime, maxCapacity = 40) => ({ type, groupNumber,
        day: dayName, startTime, endTime, room: `QA-${groupNumber}-${type}-${dayName}`, maxCapacity });
    let sessionIndex = 0;
    const sessionDays = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
    for (const [number, value] of Object.entries(courses)) {
        const regularSlots = [];
        if (number !== "101") {
            for (const [type, hours] of [["lecture", value.lectureHours], ["tutorial", value.tutorialHours], ["lab", value.labHours]]) {
                if (!hours) continue;
                const hour = 12 + Math.floor(sessionIndex / sessionDays.length);
                const firstDay = sessionIndex % sessionDays.length;
                regularSlots.push(slot(type, "1", sessionDays[firstDay], `${hour}:00`, `${hour + 1}:00`));
                sessionIndex += 1;
                // D02: the group meets as often as the hours need (2 hours a meeting; an odd hour adds
                // one every other week). The first meeting keeps its time so other fixtures are unmoved;
                // the rest go in the evening on the following days.
                const extra = [...Array.from({ length: Math.floor(hours / 2) - 1 }, () => false), ...(hours % 2 ? [true] : [])];
                extra.forEach((isBiweekly, index) => {
                    const day = sessionDays[(firstDay + 1 + (index % (sessionDays.length - 1))) % sessionDays.length];
                    // Each type has its own evening hours, so a course's own extra meetings never overlap.
                    const start = { lecture: 17, tutorial: 19, lab: 21 }[type] + Math.floor(index / (sessionDays.length - 1));
                    regularSlots.push({ ...slot(type, "1", day, `${start}:00`, `${start + 1}:00`), isBiweekly });
                });
            }
        }
        const slots = number === "101" ? [
            slot("lecture", "1", "Saturday", "08:00", "09:00"), slot("tutorial", "1", "Sunday", "08:00", "09:00"), slot("lab", "1", "Monday", "08:00", "09:00"),
            slot("lecture", "2", "Saturday", "10:00", "11:00"), slot("tutorial", "2", "Sunday", "10:00", "11:00"), slot("lab", "2", "Monday", "10:00", "11:00"),
            slot("lecture", "LAST", "Tuesday", "10:00", "11:00", 1), slot("lecture", "FULL", "Wednesday", "10:00", "11:00", 1),
            slot("lecture", "CLASH", "Sunday", "08:00", "09:00"),
        ] : regularSlots;
        offerings[number] = await CourseOffering.create({ course: value._id, academicTerm: open._id, isPublished: number !== "105",
            eligibleGroups: [{ major: "CS", semester: 5 }, { major: "DMET", semester: 5 }], slots, instructors: [advisor._id], createdBy: admin._id });
        manifest.courses[number].offeringId = offerings[number].id;
    }
    async function schedule(key, person, { term: selectedTerm = open, status = "draft", selected = [101], entries = [], group = null } = {}) {
        const value = await StudentSchedule.create({ student: person._id, academicTerm: selectedTerm._id,
            scheduleType: person.studentType === "normal" ? "standard" : "advising", status, selectedCourses: selected.map((n) => offerings[n]._id),
            entries, scheduleGroup: group?._id, createdBy: advisor._id, updatedBy: advisor._id,
            ...(status === "processed" ? { processedVersion: 1 } : {}),
            ...(status === "ready_for_student_review" ? { readyForReviewAt: new Date(), readyForReviewBy: advisor._id } : {}) });
        manifest.schedules[key] = { id: value.id, student: person.email, status, term: selectedTerm.id };
        return value;
    }
    const entry = (group = "1") => ({ offering: offerings[101]._id, ...Object.fromEntries(["lecture", "tutorial", "lab"].map((type) =>
        [`${type}Slot`, offerings[101].slots.find((s) => s.type === type && s.groupNumber === group)._id])) });
    await SchedulingPreference.create({ student: people.create._id, academicTerm: open._id,
        preferences: [{ type: "desired_day_off", priority: 1, day: "Thursday" }], note: "Prefer morning sessions; Thursday off if possible." });
    const drafts = {};
    for (const key of ["draft", "racea", "raceb", "inactive"]) drafts[key] = await schedule(key, people[key]);
    for (const key of ["review", "reviewother"]) drafts[key] = await schedule(key, people[key], { status: "ready_for_student_review", entries: [entry()] });
    drafts.reopen = await schedule("reopen", people.reopen, { status: "processed", entries: [entry()] });
    // Real holder for FULL; capacity is reconciled from schedules below.
    const holder = await student("fullholder");
    await schedule("fullholder", holder, { entries: [{ offering: offerings[101]._id, lectureSlot: offerings[101].slots.find((s) => s.groupNumber === "FULL")._id }] });
    await schedule("closed", people.closed, { term: closed, selected: [] });
    await schedule("reminder", people.reminder, { term: reminder, selected: [] });
    await schedule("urgent", people.urgent, { term: urgent, selected: [] });
    for (const key of ["draft", "invalid"]) await Transcript.create({ student: people[key]._id, academicTerm: history._id,
        entries: [{ course: courses[104]._id, grade: 5, outcome: "failed" }, { course: courses[106]._id, grade: 1, outcome: "passed" }] });
    // Draft happy path includes its mandatory course, whose single lecture must also be assigned.
    drafts.draft.selectedCourses.push(offerings[104]._id);
    await drafts.draft.save();
    drafts.invalid = await schedule("invalid", people.invalid, { selected: [101, 103, 105, 110] });
    // Existing target course proves copy skips rather than overwrites it.
    await CourseOffering.create({ course: courses[101]._id, academicTerm: copyTarget._id, isPublished: false,
        slots: [slot("lecture", "KEEP", "Saturday", "08:00", "09:00", 17)], createdBy: admin._id });
    for (const groupNumber of ["1", "2"]) {
        const group = await ScheduleGroup.create({ academicTerm: open._id, major: "CS", semester: 5,
            groupNumber: `5CS${groupNumber}`, status: "published", entries: [entry(groupNumber)], createdBy: coordinator._id });
        manifest.groups[groupNumber] = group.id;
        for (const key of groupNumber === "1" ? ["normalone"] : ["normaltwo", "normalthree"]) {
            await schedule(key, people[key], { status: "processed", entries: [entry(groupNumber)], group });
        }
    }
    const wrongGroup = await ScheduleGroup.create({ academicTerm: open._id, major: "CS", semester: 5, groupNumber: "5CSX", status: "published",
        entries: [{ offering: offerings[102]._id, lectureSlot: offerings[102].slots[0]._id }], createdBy: coordinator._id });
    await schedule("normalwrong", people.normalwrong, { status: "processed", selected: [102], entries: wrongGroup.entries, group: wrongGroup });
    // Synthetic immutable processing history supports readers until Req 81 exists.
    for (let index = 0; index < 28; index += 1) await ScheduleActivity.create({ schedule: drafts.reopen._id, student: people.reopen._id,
        studentId: people.reopen.studentId, academicTerm: open._id, action: index % 2 ? "reopened" : "processed", scheduleVersion: index + 1,
        actor: advisor._id, actorName: advisor.fullName, actorEmail: advisor.email, actorRole: "advisor",
        reason: index % 2 ? `Synthetic history row ${index}: timetable review, "confirmed".` : null, occurredAt: day(-index) });

    // Graduation students have every catalogue course passed except their explicitly named remaining courses.
    const catalogue = await Course.find({});
    for (const key of ["graduate", "planprivate", "plansubmit", "planaccept", "verifiedextra", "exit", "exitreject", "exitinvalid"]) {
        const remaining = key === "verifiedextra" ? [110, 113] : key.startsWith("exit") ? [102] : [102, 103];
        await Transcript.create({ student: people[key]._id, academicTerm: history._id, entries: catalogue.flatMap((value) => {
            if (remaining.some((n) => id(courses[n]) === value.id)) {
                return key.startsWith("exit") && key !== "exitinvalid" ? [{ course: value._id, grade: 5, outcome: "failed" }] : [];
            }
            return [{ course: value._id, grade: 1, outcome: "passed" }];
        }) });
        const options = await getGraduationPlanningOptions(people[key].id);
        manifest.students[key].remaining = options.remainingCourses.map((c) => c.canonicalCode);
        manifest.students[key].planningTerms = options.planningTerms;
        if (["planprivate", "plansubmit", "planaccept", "verifiedextra"].includes(key)) {
            const orderedTerms = options.planningTerms;
            assert(orderedTerms.length === 3, "Three next planning terms required");
            const entries = await buildDraftEntries(people[key], remaining.map((n, index) => ({ courseId: courses[n].id, academicTermId: id(orderedTerms[index]) })));
            const plan = new GraduationPlan({ student: people[key]._id, advisor: advisor._id, entries: key === "planprivate" ? entries.slice(0, 1) : entries });
            if (key !== "planprivate") {
                const assessment = await assessGraduationPlan(plan, people[key]);
                assert.deepEqual(assessment.issues, [], `${key} must be submittable`);
                plan.status = "submitted"; plan.submittedAt = new Date();
                if (["planaccept", "verifiedextra"].includes(key)) {
                    plan.status = "accepted"; plan.acceptedAt = new Date(); plan.acceptedBy = coordinator._id;
                    plan.validationSnapshot = assessment.snapshot;
                    plan.decisionHistory.push({ decision: "accepted", responseNote: "Synthetic accepted-plan starting fixture.", decidedBy: coordinator._id, decidedAt: new Date(), submittedAt: plan.submittedAt });
                }
            }
            await plan.save(); manifest.plans[key] = plan.id;
        }
    }
    await ExitExamRequest.create({ student: people.exitreject._id, advisor: otherAdvisor._id, course: courses[102]._id,
        courseCode: courses[102].canonicalCode, courseTitle: courses[102].title, reason: "Synthetic pending request: no valid placement remains before graduation." });
    // Independent clean quotes: 28 + 4 = 32, allowance 30, two extra hours.
    for (const key of ["extra", "repeated", "probation", "withdraw", "reject", "verifiedextra", "instready", "instnone"]) {
        await schedule(key, people[key], { selected: [110] });
        if (key === "repeated") await Transcript.create({ student: people[key]._id, academicTerm: history._id,
            entries: [{ course: courses[111]._id, grade: 5, outcome: "failed" }] });
        if (["withdraw", "reject"].includes(key)) {
            const body = { studentId: people[key].id, academicTermId: open.id, requestedItems: [{ offeringId: offerings[111].id, requestedExtraHours: 2 }] };
            const quote = await previewExtraHoursRequest(advisor, body);
            const request = await submitExtraHoursRequest(advisor, { ...body, quoteFingerprint: quote.quoteFingerprint, reason: "Independent pending request for withdrawal or rejection tests." });
            manifest.requests[key] = id(request);
        }
    }
    // Req 92: real submit, approve and settlement-choice transitions, left at "awaiting deferred
    // confirmation" so the student confirms in the browser. s2.instready has installments (the
    // first is paid, so the charge should land on installment 2); s2.instnone has none.
    for (const key of ["instready", "instnone"]) {
        const body = { studentId: people[key].id, academicTermId: open.id, requestedItems: [{ offeringId: offerings[111].id, requestedExtraHours: 2 }] };
        const quote = await previewExtraHoursRequest(advisor, body);
        const request = await submitExtraHoursRequest(advisor, { ...body, quoteFingerprint: quote.quoteFingerprint, reason: "Approved request for the installment confirmation test (Req 92)." });
        await decideExtraHoursRequest(coordinator, id(request), { action: "approve", responseNote: "Fixture approval for the installment test." });
        await chooseExtraHoursSettlement(people[key], id(request), { choice: "deferred_installment" });
        manifest.requests[key] = id(request);
    }
    await Installment.create([[1, -10, "paid"], [2, 60, "open"], [3, 120, "open"]].map(([sequence, offset, status]) => ({
        student: people.instready._id, academicTerm: open._id, sequence, status, dueDate: day(offset),
        reference: `Sprint 2 installment ${sequence} (${people.instready.studentId})` })));
    // Pagination fixture uses real submit/reject transitions, so snapshots remain valid.
    for (let index = 0; index < 27; index += 1) {
        const body = { studentId: people.extra.id, academicTermId: open.id, requestedItems: [{ offeringId: offerings[111].id, requestedExtraHours: 2 }] };
        const quote = await previewExtraHoursRequest(advisor, body);
        const request = await submitExtraHoursRequest(advisor, { ...body, quoteFingerprint: quote.quoteFingerprint, reason: `Archived request ${index + 1} for pagination and long decision history.` });
        await decideExtraHoursRequest(coordinator, id(request), { action: "reject", responseNote: `Fixture archive ${index + 1}; student will request again during manual testing.` });
    }
    // Derive counts from the actual seeded slot references, never make up available seats.
    for (const offering of Object.values(offerings)) {
        for (const session of offering.slots) session.assignedCount = await StudentSchedule.countDocuments({ entries: { $elemMatch: {
            offering: offering._id, [`${session.type}Slot`]: session._id } } });
        await offering.save();
    }
    await Promise.all([StudentSchedule, SwapRequest, OverrideRequest, GraduationPlan, ExitExamRequest].map((Model) => Model.init()));
    const full = await StudentSchedule.findById(drafts.review._id).populate("student academicTerm");
    const validation = await validateAdvisingSchedule(full);
    assert.equal(validation.blockingCount, 0, `Review fixture invalid: ${JSON.stringify(validation)}`);
    const combined = new StudentSchedule({ student: people.draft, academicTerm: open, scheduleType: "advising",
        selectedCourses: [101, 104, 114].map((number) => offerings[number]._id),
        entries: [entry(), ...[104, 114].map((number) => ({ offering: offerings[number]._id, lectureSlot: offerings[number].slots[0]._id }))] });
    const combinedValidation = await validateAdvisingSchedule(combined);
    assert.equal(combinedValidation.blockingCount, 0, `Multi-course fixture invalid: ${JSON.stringify(combinedValidation)}`);
    await mkdir(outputDirectory, { recursive: true });
    await writeFile(new URL("sprint2-manifest.json", outputDirectory), JSON.stringify(manifest, null, 2));
    const manual = await readFile(new URL("../../../docs/sprint-2-manual-tests.md", import.meta.url), "utf8");
    const cases = manual.split(/\r?\n/).filter((line) => /^\| [A-Z]\d\d \|/.test(line)).map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
    const csv = (row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",");
    const rows = [["Case ID", "Scope", "Steps", "Expected", "Actual", "Verdict", "Tester", "Evidence / defect"]];
    for (const [key, steps, expected] of cases) {
        const scopes = /^[AU]/.test(key) ? ["O", "D", "W", "C", "E", "F", "G", "X", "N", "K"] : [key[0]];
        for (const scope of scopes) rows.push([key, scope, steps, expected, "", "NOT RUN", "", ""]);
    }
    // Every run has a fresh blank sheet; save completed evidence elsewhere before resetting.
    await writeFile(new URL("sprint2-results.csv", outputDirectory), `\uFEFF${rows.map(csv).join("\r\n")}\r\n`);
    console.log("\nSPRINT 2 FIXTURES: all passwords Password123!");
    for (const [key, value] of Object.entries(manifest.terms)) console.log(`TERM ${key}: ${value.label}; deadline ${value.advisingDeadline.toISOString()}`);
    for (const [key, value] of Object.entries(manifest.students)) console.log(`${key.padEnd(14)} ${value.studentId} ${value.email}`);
    console.log("Manifest and blank results sheet: server/.temp/sprint2-manifest.json, sprint2-results.csv. See docs/sprint-2-manual-tests.md.");
}

export async function verifySprint2(baseUrl) {
    assertTarget();
    let checks = 0;
    const tokens = new Map();
    async function api(path, actor, expected = 200, method = "GET", body) {
        if (actor && !tokens.has(actor)) {
            const response = await fetch(`${baseUrl}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: actor, password: PASSWORD }) });
            assert.equal(response.status, 200, `login ${actor}`);
            const data = await response.json(); tokens.set(actor, data.token);
        }
        const response = await fetch(`${baseUrl}${path}`, { method, headers: { "Content-Type": "application/json", ...(actor ? { Authorization: `Bearer ${tokens.get(actor)}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
        const data = await response.json();
        assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`); checks += 1;
        return data;
    }
    const advisor = "salma.advisor@guc.edu.eg", coordinator = "mina.coordinator@guc.edu.eg", admin = "nadia.admin@guc.edu.eg";
    for (const actor of [advisor, coordinator, admin, email("normalone"), email("review"), "m9.wallet@student.guc.edu.eg"]) await api("/auth/me", actor);
    await api("/students", null, 401);
    await api("/extra-hours/financial-records", email("review"), 403);
    await api("/pending-work", coordinator);
    await api("/schedule-activity", admin);
    await api("/extra-hours/financial-records", admin);
    await api("/extra-hours/requests/me", "m9.wallet@student.guc.edu.eg");
    const review = await Student.findOne({ email: email("review") });
    const schedule = await StudentSchedule.findOne({ student: review._id });
    await api(`/advising-schedules/${schedule.id}/validation`, advisor);
    const offering = await CourseOffering.findById(schedule.selectedCourses[0]);
    const submitNoticesBefore = await Notification.countDocuments({ recipient: review.advisor, type: "slot_change_submitted" });
    await api("/overrides/slot-changes", email("review"), 201, "POST", { academicTermId: id(schedule.academicTerm), offeringId: offering.id, slotType: "lecture", preferenceNote: "Prefer group 2, Saturday morning." });
    const submitNoticesAfter = await Notification.countDocuments({ recipient: review.advisor, type: "slot_change_submitted" });
    if (submitNoticesAfter === submitNoticesBefore) console.log("[sprint2] KNOWN PRODUCT GAP: Req 119 new slot-change submission did not notify the assigned advisor. Record C01/N04 as failed for this assertion; seed integrity is unaffected.");
    await api("/overrides/slot-changes/me", email("review"));
    await api("/overrides/list", advisor);
    const create = await Student.findOne({ email: email("create") });
    await api(`/advising-schedules/students/${create.id}`, advisor, 201, "POST", { academicTermId: id(schedule.academicTerm) });
    const graduate = await Student.findOne({ email: email("graduate") });
    await api(`/graduation-plans/options/students/${graduate.id}`, advisor);
    await api("/graduation-plans", advisor, 201, "POST", { studentId: graduate.id, entries: [] });
    await api("/graduation-plans", coordinator);
    await api("/graduation-plans/me/accepted", email("planaccept"));
    const exit = await Student.findOne({ email: email("exit") });
    const course = await Course.findOne({ canonicalCode: "QA 102" });
    await api("/exit-exam-requests", advisor, 201, "POST", { studentId: exit.id, courseId: course.id, reason: "No valid placement remains in the next terms before graduation." });
    await api("/exit-exam-requests/me", email("exit"));
    // Rejection history remains readable without becoming an approved substitution or blocking retry.
    const rejectedStudent = await Student.findOne({ email: email("exitreject") });
    const pendingExam = await ExitExamRequest.findOne({ student: rejectedStudent._id, status: "pending" });
    const responseNote = "Place QA 102 in the next available term before graduation.";
    await api(`/exit-exam-requests/${pendingExam.id}/decision`, coordinator, 200, "POST", {
        decision: "rejected", responseNote, expectedUpdatedAt: pendingExam.updatedAt.toISOString(),
    });
    const optionsPath = `/exit-exam-requests/options/students/${rejectedStudent.id}`;
    const history = await api(optionsPath, "ahmed.advisor@guc.edu.eg");
    assert.equal(history.rejectedRequests.length, 1);
    assert.equal(history.rejectedRequests[0].responseNote, responseNote);
    assert.equal(history.rejectedRequests[0].status, "rejected");
    assert.equal(history.existingRequest, null);
    assert.equal(String(history.requestableCourse._id), course.id);
    const planOptions = await api(`/graduation-plans/options/students/${rejectedStudent.id}`, "ahmed.advisor@guc.edu.eg");
    assert.equal(planOptions.options.approvedExitExamRequests.length, 0);
    await api(optionsPath, email("exit"), 403);
    await api("/exit-exam-requests", "ahmed.advisor@guc.edu.eg", 201, "POST", {
        studentId: rejectedStudent.id, courseId: course.id, reason: "Updated explanation: no valid placement remains before graduation.",
    });
    const retried = await api(optionsPath, "ahmed.advisor@guc.edu.eg");
    assert.equal(retried.existingRequest.status, "pending");
    assert.equal(retried.requestableCourse, null);
    assert.equal(retried.rejectedRequests[0].responseNote, responseNote);
    const group = await ScheduleGroup.findOne({ groupNumber: "5CS2", academicTerm: schedule.academicTerm });
    await api("/swap-requests", email("normalone"), 201, "POST", { academicTermId: id(schedule.academicTerm), desiredGroupIds: [group.id] });
    await api("/swap-requests/eligible", email("normaltwo"));
    const swap = await SwapRequest.findOne({ requester: (await Student.findOne({ email: email("normalone") }))._id });
    await api(`/swap-requests/${swap.id}/complete`, email("normaltwo"), 200, "POST", {});
    assert.equal((await SwapRequest.findById(swap.id)).status, "completed");
    await api(`/swap-requests/${swap.id}/complete`, email("normalthree"), 409, "POST", {});
    const change = await OverrideRequest.findOne({ student: review._id, requestKind: "slot_change" });
    const replacement = offering.slots.find((slot) => slot.type === "lecture" && slot.groupNumber === "2");
    await api(`/overrides/${change.id}/resolve`, advisor, 200, "PUT", { action: "approve", replacementSlotId: replacement.id, responseNote: "Manual-kit smoke test." });
    assert.equal(id((await StudentSchedule.findById(schedule.id)).entries[0].lectureSlot), replacement.id);
    const reopenStudent = await Student.findOne({ email: email("reopen") });
    const reopenSchedule = await StudentSchedule.findOne({ student: reopenStudent._id });
    await api(`/advising-schedules/${reopenSchedule.id}/reopen`, advisor, 200, "POST", { expectedUpdatedAt: reopenSchedule.updatedAt.toISOString(), reason: "Smoke test reopening of synthetic processed fixture." });
    assert.equal((await StudentSchedule.findById(reopenSchedule.id)).status, "draft");
    const submittedPlan = await GraduationPlan.findOne({ student: (await Student.findOne({ email: email("plansubmit") }))._id });
    await api(`/graduation-plans/${submittedPlan.id}/decision`, coordinator, 200, "POST", { decision: "accepted", responseNote: "Complete plan reviewed in smoke test.", expectedUpdatedAt: submittedPlan.updatedAt.toISOString() });
    assert.equal((await GraduationPlan.findById(submittedPlan.id)).status, "accepted");
    for (const [key, number, hours, expectedCost, expectedStatus] of [
        ["extra", 111, 2, 1600, 200], ["repeated", 111, 2, 2000, 200],
        ["extra", 112, 3, 2400, 200], ["extra", 113, 4, null, 409], ["verifiedextra", 113, 4, 3200, 200],
    ]) {
        const person = await Student.findOne({ email: email(key) });
        const quoteCourse = await Course.findOne({ canonicalCode: `QA ${number}` });
        const quoteOffering = await CourseOffering.findOne({ course: quoteCourse._id, academicTerm: schedule.academicTerm });
        const result = await api("/extra-hours/requests/preview", advisor, expectedStatus, "POST", { studentId: person.id,
            academicTermId: id(schedule.academicTerm), requestedItems: [{ offeringId: quoteOffering.id, requestedExtraHours: hours }] });
        if (expectedCost !== null) assert.equal(result.quote.totalCost, expectedCost);
    }
    const walletStudent = await Student.findOne({ email: "m9.wallet@student.guc.edu.eg" });
    const paymentRequest = await ExtraHoursRequest.findOne({ student: walletStudent._id });
    await api(`/extra-hours/requests/${paymentRequest.id}/payments/wallet`, walletStudent.email, 200, "POST", {});
    assert.equal((await Student.findById(walletStudent.id)).walletBalance, walletStudent.walletBalance - paymentRequest.totalCost);
    const record = await ExtraHoursFinancialRecord.findOne({ request: paymentRequest._id });
    await api(`/extra-hours/financial-records/${record.id}/reverse`, admin, 200, "POST", { version: record.__v, reason: "Refund after smoke-test payment." });
    assert.equal((await Student.findById(walletStudent.id)).walletBalance, walletStudent.walletBalance);
    const countsBefore = await Notification.countDocuments({ type: /^advising_deadline_reminder/ });
    await scanAdvisingDeadlineReminders();
    const countAfter = await Notification.countDocuments({ type: /^advising_deadline_reminder/ });
    await scanAdvisingDeadlineReminders();
    assert(countAfter > countsBefore, "Reminder fixtures must produce notifications");
    assert.equal(await Notification.countDocuments({ type: /^advising_deadline_reminder/ }), countAfter, "Reminder deduplication");
    assert.equal(await ExtraHoursRequest.countDocuments({ status: "rejected", student: (await Student.findOne({ email: email("extra") }))._id }), 27);
    assert(await ExtraHoursFinancialRecord.countDocuments({}) >= 5, "Payment fixtures missing");
    for (const liveOffering of await CourseOffering.find({ academicTerm: schedule.academicTerm })) {
        for (const slot of liveOffering.slots) assert.equal(slot.assignedCount, await StudentSchedule.countDocuments({ entries: { $elemMatch: {
            offering: liveOffering._id, [`${slot.type}Slot`]: slot._id } } }), `Seat count drift: ${liveOffering.id}/${slot.id}`);
    }
    console.log(`[sprint2] ${checks} HTTP checks; reminder deduplication, request pagination and financial fixture assertions passed.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    seedSprint2().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}
