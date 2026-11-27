// Demo students in semesters 1-10, with offerings that have several lecture, tutorial and lab groups.
//
//   node src/seed/seed-demo-students.js          shows the target database and changes nothing
//   node src/seed/seed-demo-students.js --yes    creates the data
//
// `npm run demo` runs it after the other seeds. It refuses any database that isn't on this computer,
// and only adds: it never deletes. docs/demo-students.md lists the accounts.
import "dotenv/config";
import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import Transcript from "../models/Transcript.js";
import User, { Administrator, Advisor, Coordinator, Student } from "../models/User.js";

const PASSWORD = "Password123!";
const MAJORS = ["CS", "DMET"];
const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const PERIODS = [["08:30", "10:00"], ["10:15", "11:45"], ["12:00", "13:30"], ["13:45", "15:15"], ["15:45", "17:15"]];
// A course's lecture groups are shared by the study groups: study group 4 joins lecture group 1.
const STUDY_GROUPS = [1, 2, 3, 4];
const LECTURE_STUDY_GROUPS = { 1: [1, 4], 2: [2], 3: [3] };
const CAPACITY = { lecture: 60, tutorial: 25, lab: 20 };
const SCHEDULE_GROUPS = [1, 2, 3];

// Odd semesters are taught in Winter and even ones in Spring. Not Winter 2026/2027: the server
// rewrites that term's sessions each time it starts (seed-overrides.js).
const OPEN_TERMS = {
    Winter: { academicYear: "2027/2028", registrationStartDate: "2027-07-01", registrationEndDate: "2027-08-20", advisingDeadline: "2027-10-15", swapDeadline: "2027-10-30",
        termStartDate: "2027-09-01", teachingStartDate: "2027-09-05", teachingEndDate: "2027-12-15", termEndDate: "2027-12-31" },
    Spring: { academicYear: "2026/2027" }, // Created by seed-courses.js.
};

// The curriculum's Elective I and II for each major, kept free of clashes with its core courses.
const ELECTIVES = { CS: ["CSEN 801", "CSEN 802"], DMET: ["DMET 801", "DMET 803"] };

const GRADES = [0.7, 1, 1.3, 1.7, 2, 2.3, 2.7, 3, 3.3, 3.7, 4];
const NAMES = ["Omar Khaled", "Mariam Saad", "Youssef Nader", "Habiba Tamer", "Ali Sherif", "Salma Fouad", "Mahmoud Ezzat", "Nour Hisham", "Karim Wagdy", "Laila Ashraf",
    "Hazem Ramy", "Malak Essam", "Tarek Magdy", "Jana Osama", "Amr Helmy", "Farida Sameh", "Seif Hatem", "Hana Gamal", "Adham Reda", "Rana Mostafa",
    "Marwan Bassel", "Yara Ehab", "Sherif Anis", "Dina Labib", "Mostafa Kamel", "Aya Barakat", "Ziad Selim", "Nada Fikry", "Hassan Rizk", "Mai Sobhy",
    "Ibrahim Naguib", "Lina Shawky", "Khaled Morsi", "Sara Hegazy", "Fady Boutros", "Reem Allam", "Bassem Talaat", "Heba Zaki", "Nader Ghali", "Salma Atef",
    "Wael Shaker", "Mona Hafez", "Ramy Samir", "Engy Wahba", "Hady Kassem", "Nancy Adly", "Samer Iskander", "Passant Nabil", "Aly Mansour", "Christine Fahim",
    "Peter Wassef", "Judy Salem", "Mazen Farag", "Nadine Refaat", "Anas Soliman", "Merna Halim", "Yehia Badr", "Carol Maher", "Eyad Lotfy", "Shahd Rashad",
    "Abdallah Yehia", "Maya Sedky", "Loay Hamdy", "Nourhan Galal", "Kirollos Amin", "Rawan Shehata", "Hamza Zidan", "Toqa Fathy", "Samir Nassar", "Joudy Haddad"];

const ADVISING = [
    { key: "probation", major: "CS", gpa: 3.85, base: 8, failed: 2, reason: "Probation, two failed courses" },
    { key: "transfer", major: "DMET", gpa: 2.1, base: 4, reason: "Transfer, nothing failed" },
    { key: "unattended", major: "DMET", gpa: 2.9, base: 6, unattended: 1, reason: "One unattended course" },
    { key: "failed", major: "CS", gpa: 3.45, base: 7, failed: 3, reason: "Three failed courses in one season" },
];

// The same numbers on every run, so every laptop gets the same data.
let state = 20271125;
function random() {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
}

const key = (id) => String(id?._id ?? id);
const codeOf = (course) => course.canonicalCode;

/* ------------------------------------------------------------------ */
/* Catalogue and terms                                                 */
/* ------------------------------------------------------------------ */

// Where the seeded catalogue differs from the team's curriculum sheet.
async function alignCatalogue() {
    // DMET 901 is listed for both majors.
    await Course.updateOne({ canonicalCode: "DMET 901" }, { $set: { majorScope: "BOTH" } });
    // Electives are 2 + 2 hours and are taken in semesters 9 and 10.
    for (const elective of await Course.find({ courseType: "elective" })) {
        elective.tutorialHours = 2;
        elective.offeringSeason = "Any";
        await elective.save();
    }
    // The sheet lists a Seminar with no code ("xxxx"), so this code is made up.
    if (!await Course.exists({ canonicalCode: "CSEN 1010" })) {
        await Course.create({ codePrefix: "CSEN", codeNumber: "1010", title: "Seminar", courseType: "core", offeringSeason: "Spring", recommendedSemester: 10, lectureHours: 2, tutorialHours: 0, labHours: 0, majorScope: "BOTH" });
    }
}

async function ensureTerm(season, academicYear, dates, createdBy) {
    return (await AcademicTerm.findOne({ season, academicYear })) ?? AcademicTerm.create({ season, academicYear, ...dates, createdBy });
}

function pastTermDates(season, year) {
    const [y, months] = season === "Winter" ? [year, ["08-01", "08-20", "08-25", "08-28", "09-01", "09-05", "12-15", "12-31"]] : [year + 1, ["01-05", "01-20", "01-25", "01-30", "02-01", "02-05", "05-31", "06-15"]];
    const [registrationStartDate, registrationEndDate, advisingDeadline, swapDeadline, termStartDate, teachingStartDate, teachingEndDate, termEndDate] = months.map((date) => `${y}-${date}`);
    return { registrationStartDate, registrationEndDate, advisingDeadline, swapDeadline, termStartDate, teachingStartDate, teachingEndDate, termEndDate };
}

/** The finished term in which a student now in `semester` took semester `taken`. */
function pastTermOf(semester, taken) {
    const back = semester % 2 === 1 ? semester - 1 - taken : semester - taken;
    const year = 2025 - Math.floor(back / 2);
    return { season: back % 2 === 0 ? "Spring" : "Winter", year, academicYear: `${year}/${year + 1}` };
}

/* ------------------------------------------------------------------ */
/* Offerings and their groups                                          */
/* ------------------------------------------------------------------ */

/** The [major, semester] pairs that take this course together. */
function cohortsOf(course, season) {
    if (course.courseType === "elective") {
        const semester = season === "Winter" ? 9 : 10;
        return MAJORS.filter((major) => ELECTIVES[major].includes(codeOf(course))).map((major) => [major, semester]);
    }
    return MAJORS.filter((major) => course.recommendedSemesterFor(major)).map((major) => [major, course.recommendedSemesterFor(major)]);
}

/**
 * Two hours are one weekly session (D02): four lecture hours are two lectures, each its own
 * period, both belonging to the same group. Odd hours add a meeting every other week, so three
 * hours are one weekly and one biweekly meeting and one hour is a biweekly meeting.
 */
const meetingsFor = (hours) => [
    ...Array.from({ length: Math.floor(hours / 2) }, () => false),
    ...(hours % 2 ? [true] : []),
];
const periodsFor = (hours) => meetingsFor(hours).length;

async function createOfferings(term, season, administrator) {
    const courses = (await Course.find({ isActive: true, offeringSeason: { $in: [season, "Any"] } })).sort((a, b) => codeOf(a).localeCompare(codeOf(b)));
    const busy = new Map();
    const rooms = new Map();
    const cellsOf = (id) => busy.get(id) ?? busy.set(id, new Set()).get(id);

    const weight = (course) => ["lectureHours", "tutorialHours", "labHours"].reduce((sum, field) => sum + (course[field] ? periodsFor(course[field]) : 0), 0);
    const planned = courses.map((course) => ({ course, cohorts: cohortsOf(course, season) }))
        .sort((a, b) => b.cohorts.length - a.cohorts.length || weight(b.course) - weight(a.course) || codeOf(a.course).localeCompare(codeOf(b.course)));

    // Finds a time free for every student who would be in this group.
    function place(cohorts, studyGroups, length, taken, avoid) {
        const ids = cohorts.flatMap(([major, semester]) => studyGroups.map((group) => `${major}-${semester}-${group}`));
        const avoidIds = avoid.flatMap(([major, semester]) => studyGroups.map((group) => `${major}-${semester}-${group}`));
        let best = null;
        for (let day = 0; day < DAYS.length; day += 1) {
            for (let period = 0; period + length <= PERIODS.length; period += 1) {
                const cells = Array.from({ length }, (_, index) => `${day}-${period + index}`);
                if (cells.some((cell) => taken.has(cell) || [...ids, ...avoidIds].some((id) => cellsOf(id).has(cell)))) continue;
                const load = ids.reduce((sum, id) => sum + [...cellsOf(id)].filter((cell) => cell.startsWith(`${day}-`)).length, 0);
                const score = load * 10 + period + random() * 6;
                if (!best || score < best.score) best = { day, period, cells, score };
            }
        }
        if (!best) return null;
        for (const id of ids) for (const cell of best.cells) cellsOf(id).add(cell);
        for (const cell of best.cells) taken.add(cell);
        return best;
    }

    const roomFor = (type, cells) => {
        const prefix = { lecture: "H", tutorial: "C3.", lab: "C7." }[type];
        const numbers = cells.map((cell) => rooms.get(`${type}-${cell}`) ?? 0);
        const number = Math.max(...numbers) + 1;
        for (const cell of cells) rooms.set(`${type}-${cell}`, number);
        return `${prefix}${type === "lecture" ? number : 200 + number}`;
    };

    const offerings = [];
    for (const { course, cohorts } of planned) {
        // Electives outside a major's usual two may clash with each other, but not with core courses.
        const avoid = cohorts.length ? [] : MAJORS.flatMap((major) => [8, 9, 10].map((semester) => [major, semester]));
        const slots = [];
        for (const [type, hours] of [["lecture", course.lectureHours], ["tutorial", course.tutorialHours], ["lab", course.labHours]]) {
            if (!hours) continue;
            const taken = new Set();
            const groups = type === "lecture" ? Object.entries(LECTURE_STUDY_GROUPS).map(([number, members]) => [number, members]) : STUDY_GROUPS.map((group) => [String(group), [group]]);
            for (const [groupNumber, members] of groups) {
                for (const isBiweekly of meetingsFor(hours)) {
                    const cell = place(cohorts, members, 1, taken, avoid);
                    if (!cell) throw new Error(`No free time for ${codeOf(course)} ${type} group ${groupNumber} in ${season}.`);
                    slots.push({ type, groupNumber, day: DAYS[cell.day], startTime: PERIODS[cell.period][0], endTime: PERIODS[cell.period][1], room: roomFor(type, cell.cells), maxCapacity: CAPACITY[type], isBiweekly });
                }
            }
        }
        const semesters = cohorts.length ? cohorts : MAJORS.flatMap((major) => [9, 10].filter((semester) => (semester % 2 === 1) === (season === "Winter")).map((semester) => [major, semester]));
        offerings.push(await CourseOffering.create({ course: course._id, academicTerm: term._id, slots, eligibleGroups: semesters.map(([major, semester]) => ({ major, semester })),
            isPublished: true, publishedAt: new Date(), publishedBy: administrator._id, createdBy: administrator._id }));
    }
    return Promise.all(offerings.map((offering) => offering.populate("course")));
}

/**
 * Member 9's demo term has one group of everything, meeting once a week, so group 1 first gets
 * the meetings its hours need (D02) and then three more groups are copied from it.
 */
async function addGroupsToMember9Term() {
    const term = await AcademicTerm.findOne({ season: "Winter", academicYear: "2029/2030" });
    if (!term) return 0;
    const offerings = await CourseOffering.find({ academicTerm: term._id }).populate("course");
    for (const offering of offerings) {
        for (const type of ["lecture", "tutorial", "lab"]) {
            const first = offering.slots.find((item) => item.type === type && item.groupNumber === "1");
            const wanted = meetingsFor(offering.course?.[`${type}Hours`] ?? 0);
            if (!first || wanted.length <= 1) continue;
            first.isBiweekly = wanted[0];
            wanted.slice(1).forEach((isBiweekly, index) => {
                const step = index + 2;
                const period = (PERIODS.findIndex(([start]) => start === first.startTime) + step) % PERIODS.length;
                offering.slots.push({ type, groupNumber: "1", day: DAYS[(DAYS.indexOf(first.day) + step) % DAYS.length], startTime: PERIODS[period][0], endTime: PERIODS[period][1], room: first.room, maxCapacity: first.maxCapacity, isBiweekly });
            });
        }
        for (const slot of offering.slots.filter((item) => item.groupNumber === "1").map((item) => item.toObject())) {
            for (const extra of [1, 2, 3]) {
                const period = (PERIODS.findIndex(([start]) => start === slot.startTime) + extra) % PERIODS.length;
                offering.slots.push({ type: slot.type, groupNumber: String(1 + extra), day: DAYS[(DAYS.indexOf(slot.day) + extra) % DAYS.length], startTime: PERIODS[period][0], endTime: PERIODS[period][1], room: `${slot.room}-${1 + extra}`, maxCapacity: slot.maxCapacity, isBiweekly: slot.isBiweekly });
            }
        }
        await offering.save();
    }
    return offerings.length;
}

const slotOf = (offering, type, groupNumber) => offering.slots.find((slot) => slot.type === type && slot.groupNumber === String(groupNumber))?._id ?? null;

async function createScheduleGroups(terms, offeringsBySeason, coordinator) {
    const groups = new Map();
    for (let semester = 1; semester <= 10; semester += 1) {
        const season = semester % 2 === 1 ? "Winter" : "Spring";
        for (const major of MAJORS) {
            const offerings = offeringsBySeason[season].filter((offering) => cohortsOf(offering.course, season).some(([m, s]) => m === major && s === semester));
            if (offerings.length === 0) continue; // Semester 8 is the bachelor project.
            for (const number of SCHEDULE_GROUPS) {
                const entries = offerings.map((offering) => ({ offering: offering._id, lectureSlot: slotOf(offering, "lecture", number), tutorialSlot: slotOf(offering, "tutorial", number), labSlot: slotOf(offering, "lab", number) }));
                groups.set(`${major}-${semester}-${number}`, await ScheduleGroup.create({ academicTerm: terms[season]._id, major, semester, groupNumber: String(number), entries, status: "published", createdBy: coordinator._id, updatedBy: coordinator._id }));
            }
        }
    }
    return groups;
}

/* ------------------------------------------------------------------ */
/* Students                                                            */
/* ------------------------------------------------------------------ */

function curriculum(courses, major, semester) {
    return courses.filter((course) => course.courseType !== "elective" && course.recommendedSemesterFor(major) === semester).sort((a, b) => codeOf(a).localeCompare(codeOf(b)));
}

/** Which semester a student's failed or missed courses come from: the latest one taught in the same season as theirs. */
const troubleSemester = (semester) => (semester === 10 ? 6 : semester - 2);

function gradeNear(base) {
    const index = Math.min(GRADES.length - 1, Math.max(0, base + Math.floor(random() * 3) - 1));
    return GRADES[index];
}

/** Every semester before this one, in order. A course is skipped while a prerequisite isn't passed. */
function buildTranscripts(courses, { major, semester, base, failed = 0, unattended = 0 }) {
    const dependents = (course) => courses.filter((other) => other.prerequisites.includes(codeOf(course))).length;
    const trouble = new Map();
    if (failed || unattended) {
        const candidates = curriculum(courses, major, troubleSemester(semester)).filter((course) => course.courseType === "core").sort((a, b) => dependents(a) - dependents(b) || codeOf(a).localeCompare(codeOf(b)));
        candidates.slice(0, failed).forEach((course) => trouble.set(key(course), "failed"));
        candidates.slice(failed, failed + unattended).forEach((course) => trouble.set(key(course), "unattended"));
    }
    const passed = new Set();
    const result = [];
    for (let taken = 1; taken < semester; taken += 1) {
        const entries = curriculum(courses, major, taken).filter((course) => course.prerequisites.every((code) => passed.has(code))).map((course) => {
            const outcome = trouble.get(key(course)) ?? "passed";
            return { course, outcome, grade: outcome === "passed" ? gradeNear(base) : outcome === "failed" ? 5 : null };
        });
        for (const entry of entries) if (entry.outcome === "passed") passed.add(codeOf(entry.course));
        if (entries.length) result.push({ taken, entries });
    }
    return { transcripts: result, trouble: courses.filter((course) => trouble.has(key(course))).map((course) => ({ code: codeOf(course), outcome: trouble.get(key(course)) })) };
}

async function seed() {
    const [coordinator, administrator, advisors] = await Promise.all([
        Coordinator.findOne({ isActive: true }), Administrator.findOne({ isActive: true }), Advisor.find({ isActive: true, inAdvisingSystem: true }).sort({ fullName: 1 })]);
    if (!coordinator || !administrator || advisors.length === 0 || !await Course.exists({})) throw new Error("Run npm run seed:evaluation first: accounts or courses are missing.");
    if (await Student.exists({ email: /^sem\d+\./ })) throw new Error("The demo students are already here. Start the demo again for a fresh copy.");

    await alignCatalogue();
    const terms = {};
    for (const season of ["Winter", "Spring"]) {
        const { academicYear, ...dates } = OPEN_TERMS[season];
        terms[season] = await ensureTerm(season, academicYear, dates, administrator._id);
        if (await CourseOffering.exists({ academicTerm: terms[season]._id })) throw new Error(`${season} ${academicYear} already has offerings.`);
    }
    const offeringsBySeason = { Winter: await createOfferings(terms.Winter, "Winter", administrator), Spring: await createOfferings(terms.Spring, "Spring", administrator) };
    const member9Offerings = await addGroupsToMember9Term();
    const groups = await createScheduleGroups(terms, offeringsBySeason, coordinator);
    const courses = await Course.find({ isActive: true });
    const passwordHash = await User.hashPassword(PASSWORD);
    const pastTerms = new Map();
    const rows = [];
    let serial = 0;

    async function addStudent({ email, semester, major, gpa, base, type, group, reason, ...persona }) {
        const advising = type === "advising";
        const advisor = advising ? advisors[serial % advisors.length] : null;
        const student = await Student.create({
            fullName: NAMES[serial % NAMES.length], email: `${email}@student.guc.edu.eg`, passwordHash, studentId: `${70 + semester}-${10001 + serial}`, studentType: type, major, currentSemester: semester, gpa,
            ...(persona.key === "transfer" && { isTransfer: true, transferNote: "Transferred from another university; earlier courses were accepted." }),
            ...(advisor && { advisor: advisor._id, advisorHistory: [{ advisor: advisor._id, assignedAt: new Date(), assignedBy: coordinator._id }] }),
        });
        serial += 1;

        const { transcripts, trouble } = buildTranscripts(courses, { major, semester, base, failed: persona.failed, unattended: persona.unattended });
        for (const { taken, entries } of transcripts) {
            const { season, year, academicYear } = pastTermOf(semester, taken);
            const termKey = `${season} ${academicYear}`;
            if (!pastTerms.has(termKey)) pastTerms.set(termKey, await ensureTerm(season, academicYear, pastTermDates(season, year), administrator._id));
            await Transcript.create({ student: student._id, academicTerm: pastTerms.get(termKey)._id, entries: entries.map(({ course, outcome, grade }) => ({ course: course._id, outcome, grade })) });
        }

        const season = semester % 2 === 1 ? "Winter" : "Spring";
        const template = group ? groups.get(`${major}-${semester}-${group}`) : null;
        if (template) {
            await StudentSchedule.create({ student: student._id, academicTerm: terms[season]._id, scheduleType: "standard", scheduleGroup: template._id, status: "processed",
                entries: template.entries.map(({ offering, lectureSlot, tutorialSlot, labSlot }) => ({ offering, lectureSlot, tutorialSlot, labSlot })), assignedBy: coordinator._id, assignedAt: new Date(), createdBy: coordinator._id, updatedBy: coordinator._id });
            for (const { offering, lectureSlot, tutorialSlot, labSlot } of template.entries) {
                for (const slot of [lectureSlot, tutorialSlot, labSlot].filter(Boolean)) await CourseOffering.updateOne({ _id: offering, "slots._id": slot }, { $inc: { "slots.$.assignedCount": 1 } });
            }
        }
        rows.push({ semester, name: student.fullName, email: student.email, studentId: student.studentId, type, major, gpa: student.gpa, standing: student.academicStanding, advisor: advisor?.fullName ?? "", group: template?.groupNumber ?? "",
            term: `${season} ${terms[season].academicYear}`, reason: reason ?? "", trouble: trouble.map(({ code, outcome }) => `${code} ${outcome}`).join(", "), passed: transcripts.reduce((sum, item) => sum + item.entries.filter((entry) => entry.outcome === "passed").length, 0) });
    }

    for (let semester = 1; semester <= 10; semester += 1) {
        for (const major of MAJORS) {
            for (const [letter, group] of semester === 8 ? [["a", null]] : [["a", 1], ["b", 2]]) {
                const gpa = Math.round((1.4 + random() * 1.4) * 100) / 100;
                await addStudent({ email: `sem${semester}.${major.toLowerCase()}.${letter}`, semester, major, gpa, base: 4, type: "normal", group });
            }
        }
        // The credit-hour allowance is defined only for semesters 3-10, so advising starts there.
        if (semester >= 3) for (const persona of ADVISING) await addStudent({ ...persona, email: `sem${semester}.${persona.key}`, semester, type: "advising" });
    }

    // One full group per semester, to see how a full group looks: as many seats as students already in it.
    const full = [];
    for (let semester = 1; semester <= 10; semester += 1) {
        const season = semester % 2 === 1 ? "Winter" : "Spring";
        const candidates = await CourseOffering.find({ academicTerm: terms[season]._id, eligibleGroups: { $elemMatch: { semester } } }).populate("course");
        const offering = candidates.sort((a, b) => codeOf(a.course).localeCompare(codeOf(b.course))).find((item) => item.slots.some((slot) => slot.type === "tutorial" && slot.groupNumber === "1" && slot.assignedCount > 0));
        if (!offering) continue;
        const slot = offering.slots.find((item) => item.type === "tutorial" && item.groupNumber === "1");
        slot.maxCapacity = slot.assignedCount;
        await offering.save();
        full.push(`semester ${semester}: ${codeOf(offering.course)} tutorial 1`);
    }

    console.log(`\nDemo students: ${rows.length} (${rows.filter((row) => row.type === "normal").length} normal, ${rows.filter((row) => row.type === "advising").length} advising). Password: ${PASSWORD}`);
    console.log(`Offerings: ${offeringsBySeason.Winter.length} in Winter ${terms.Winter.academicYear}, ${offeringsBySeason.Spring.length} in Spring ${terms.Spring.academicYear}; ${groups.size} schedule groups; extra groups in ${member9Offerings} Winter 2029/2030 offerings.`);
    console.log("  normal    sem1.cs.a, sem1.cs.b, sem1.dmet.a, sem1.dmet.b ... sem10.dmet.b (semester 8: .a only, no schedule)");
    console.log("  advising  sem3.probation, sem3.transfer, sem3.unattended, sem3.failed ... sem10.failed");
    console.log("  All at @student.guc.edu.eg. Full list: docs/demo-students.md");
    if (process.argv.includes("--json")) console.log(`JSON ${JSON.stringify({ rows, full })}`);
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
    else console.log("Nothing was changed. Run again with --yes to create the demo students.");
}

main().catch((error) => { console.error(`Seed failed: ${error.message}`); process.exitCode = 1; }).finally(() => mongoose.disconnect());
