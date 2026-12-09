import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import OverrideRequest from "../models/OverrideRequest.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import ExtraHoursFinancialRecord from "../models/ExtraHoursFinancialRecord.js";
import ExtraHoursInstallmentCharge from "../models/ExtraHoursInstallmentCharge.js";
import Installment from "../models/Installment.js";
import CalendarConnection from "../models/CalendarConnection.js";
import CalendarOAuthState from "../models/CalendarOAuthState.js";
import GraduationPlan from "../models/GraduationPlan.js";
import ExitExamRequest from "../models/ExitExamRequest.js";

async function seedCourses() {
    await connectDB();

    console.log("Clearing courses and schedules collections...");
    await AcademicTerm.deleteMany({});
    await Course.deleteMany({});
    await CourseOffering.deleteMany({});
    await ScheduleGroup.deleteMany({});
    await StudentSchedule.deleteMany({});
    await OverrideRequest.deleteMany({});
    // Extra-hours records point at the schedules, offerings and students cleared here.
    await ExtraHoursRequest.deleteMany({});
    await ExtraHoursFinancialRecord.deleteMany({});
    await ExtraHoursInstallmentCharge.deleteMany({});
    await Installment.deleteMany({});
    // Synchronized event mappings point to the schedules and terms cleared here.
    await CalendarConnection.deleteMany({});
    await CalendarOAuthState.deleteMany({});
    await GraduationPlan.deleteMany({});
    await ExitExamRequest.deleteMany({});
    const Transcript = (await import('../models/Transcript.js')).default;
    await Transcript.deleteMany({});

    console.log("Seeding Academic Term...");
    const winterTerm = await AcademicTerm.create({ academicYear: '2026/2027', season: 'Winter', registrationStartDate: new Date('2026-08-01'), registrationEndDate: new Date('2026-08-30'), termStartDate: new Date('2026-09-01'), termEndDate: new Date('2026-12-31'), teachingStartDate: new Date('2026-09-05'), teachingEndDate: new Date('2026-12-15'), advisingDeadline: new Date('2026-11-15'), swapDeadline: new Date('2026-11-30') }); const springTerm = await AcademicTerm.create({ academicYear: '2026/2027', season: 'Spring', registrationStartDate: new Date('2027-01-05'), registrationEndDate: new Date('2027-01-30'), termStartDate: new Date('2027-02-01'), termEndDate: new Date('2027-06-30'), teachingStartDate: new Date('2027-02-05'), teachingEndDate: new Date('2027-06-15'), advisingDeadline: new Date('2027-03-15'), swapDeadline: new Date('2027-03-30') });

    console.log("Seeding Courses...");

    const coreCourseData = [
        ["CSEN", "102", "Introduction to Computer Science", 1, 2, 2, 2, "core", []],
        ["MATH", "103", "Maths", 1, 4, 4, 0, "core", []],
        ["CHEMp", "102", "Chemistry", 1, 0, 0, 2, "core", []],
        ["CHEMt", "102", "Chemistry", 1, 2, 2, 0, "core", []],
        ["PHYS", "101", "Physics", 1, 3, 2, 0, "core", []],
        ["EDPT", "201", "Production Technology", 1, 1, 2, 0, "core", []],
        ["MATH", "203", "Mathematics I", 2, 4, 4, 0, "core", ["MATH 103"]],
        ["PHYS", "202", "Physics II", 2, 3, 2, 0, "core", ["PHYS 101"]],
        ["CSEN", "202", "Introduction to Computer Programming", 2, 2, 2, 2, "core", ["CSEN 102"]],
        ["ENGD", "301", "Engineering Drawing & Design", 2, 1, 2, 0, "core", []],
        ["ELCT", "201", "Digital Logic Design", 2, 2, 2, 0, "core", []],
        ["MATH", "301", "Mathematics III", 3, 4, 4, 0, "core", ["MATH 103", "MATH 203"]],
        ["PHYSp", "301", "Physics III (p)", 3, 0, 0, 2, "core", []],
        ["PHYSt", "301", "Physics III (t)", 3, 3, 2, 0, "core", ["PHYS 101", "PHYS 202"]],
        ["ELCT", "301", "Electric Circuits I", 3, 2, 2, 2, "core", []],
        ["CSEN", "301", "Data Structures and Algorithms", 3, 2, 2, 2, "core", ["CSEN 102", "CSEN 202"]],
        ["MATH", "401", "Mathematics IV Probability and Statistics", 4, 2, 2, 0, "core", ["MATH 103", "MATH 203", "MATH 301"]],
        ["CSEN", "403", "Concepts of Programming Languages", 4, 2, 2, 0, "core", ["CSEN 202"]],
        ["CSIS", "402", "Computer Organization and System Programming", 4, 2, 2, 0, "core", ["ELCT 201"]],
        ["CSEN", "401", "Computer Programming Lab", 4, 2, 0, 2, "core", ["CSEN 202", "CSEN 301"]],
        ["ELCT", "401", "Electric Circuits II", 4, 2, 2, 2, "core", ["ELCT 301"]],
        ["COMM", "401", "Signal and System Theory", 4, 2, 2, 2, "core", ["MATH 103"]],
        ["MATH", "501", "Mathematics V (Discrete Math)", 5, 2, 2, 0, "core", []],
        ["DMET", "501", "Introduction to Media Engineering", 5, 2, 2, 0, "core", ["CSEN 202"]],
        ["CSEN", "501", "Data Base I", 5, 2, 2, 2, "core", []],
        ["CSEN", "503", "Introduction to Communication Networks", 5, 2, 2, 0, "core", ["CSEN 301"]],
        ["CSEN", "605", "Digital System Design", 5, 2, 2, 0, "core", []],
        ["CSEN", "502", "Theory of Computation", 5, 4, 2, 0, "core", ["CSEN 202"]],
        ["DMET", "502", "Computer Graphics", 5, 2, 2, 2, "core", ["CSEN 202", "CSEN 301"]],
        ["CSEN", "601", "Computer System Architecture", 6, 2, 2, 2, "core", ["ELCT 201", "CSIS 402"]],
        ["CSEN", "602", "Operating Systems", 6, 2, 2, 0, "core", ["CSEN 301"]],
        ["MNGT", "601", "Introduction to Management", 6, 2, 0, 0, "huma", []],
        ["DMET", "602", "Network and Media lab", 6, 2, 0, 2, "core", ["CSEN 503"]],
        ["CSEN", "603", "Software Engineering", 6, 2, 0, 2, "core", []],
        ["CSEN", "604", "Data Bases II", 6, 2, 0, 2, "core", ["CSEN 501"]],
        ["DMET", "601", "Web Technologies and Usability", 6, 2, 0, 2, "core", ["CSEN 202"]],
        ["DMET", "603", "Digital Signal Processing", 6, 2, 2, 0, "core", ["COMM 401"]],
        ["CSEN", "701", "Embedded System Architecture", 7, 3, 2, 0, "core", []],
        ["DMET", "502", "Computer Graphics", 7, 2, 2, 2, "core", ["CSEN 202", "CSEN 301"]],
        ["CSEN", "703", "Analysis and Design of Algorithms", 7, 2, 2, 0, "core", []],
        ["CSEN", "702", "Microprocessors", 7, 3, 2, 0, "core", ["CSEN 601"]],
        ["CSEN", "704", "Advanced Computer Lab", 7, 0, 0, 4, "core", []],
        ["DMET", "702", "Visualization and Animation", 7, 3, 2, 2, "core", ["CSEN 202", "CSEN 301", "DMET 502"]],
        ["DMET", "703", "Video and Audio Technology", 7, 2, 2, 0, "core", ["DMET 603"]],
        ["DMET", "704", "Multimedia & Networking", 7, 2, 2, 0, "core", ["CSEN 503"]],
        ["DMET", "706", "Advanced Media Lab", 7, 0, 0, 4, "core", []],
        ["DMET", "901", "Computer Vision", 9, 2, 2, 0, "core", ["DMET 502"]],
        ["CSEN", "901", "Artificial Intelligence", 9, 2, 2, 0, "core", ["CSEN 301"]],
        ["CSEN", "903", "Advanced Computer Lab", 9, 0, 0, 4, "core", []],
        ["DMET", "902", "Advanced Video Processing", 9, 2, 2, 0, "core", ["DMET 603", "DMET 703"]],
        ["DMET", "904", "Advanced Media Lab", 9, 0, 0, 4, "core", []],
        ["HUMA", "1001", "Project Management", 10, 2, 2, 0, "huma", []],
        ["CSEN", "1001", "Computer and Network Security", 10, 2, 2, 0, "core", []],
        ["CSEN", "1002", "Advanced Computer Lab", 10, 0, 0, 4, "core", []],
        ["CSEN", "1003", "Compiler", 10, 2, 2, 0, "core", ["CSEN 502"]],
        ["DMET", "1001", "Image Processing", 10, 2, 2, 0, "core", ["DMET 603"]],
        ["DMET", "1002", "Advanced Media Lab", 10, 0, 0, 4, "core", []],
        ["DMET", "1003", "Audio and Acoustics", 10, 2, 2, 0, "core", ["DMET 603", "COMM 401"]],
        ["AS", "102", "English for Academic Pruposes", 1, 2, 0, 0, "huma", []],
        ["SM", "101", "Scientific Methods", 2, 2, 0, 0, "huma", []],
        ["CPS", "402", "Communication and Presentation Skills", 3, 2, 0, 0, "huma", []],
        ["RPW", "401", "Research Paper Writing", 4, 2, 0, 0, "huma", []],
        ["DE", "101", "German 1", 1, 4, 0, 0, "huma", []],
        ["DE", "202", "German 2", 2, 4, 0, 0, "huma", []],
        ["DE", "303", "German 3", 3, 4, 0, 0, "huma", []],
        ["DE", "404", "German 4", 4, 4, 0, 0, "huma", []],
    ];

    const uniqueCoreCourseData = [];
    const seenCore = new Set();
    for (const data of coreCourseData) {
        const canonicalCode = `${data[0]} ${data[1]}`;
        if (!seenCore.has(canonicalCode)) {
            seenCore.add(canonicalCode);
            uniqueCoreCourseData.push(data);
        }
    }

    const coreCourses = await Promise.all(uniqueCoreCourseData.map(async ([prefix, num, title, sem, lec, tut, lab, ctype, prereqs]) => {
        let majorScope = "BOTH";
        let overrides = undefined;

        const code = `${prefix} ${num}`;

        const csOnly = ["CSEN 502", "CSEN 603", "CSEN 604", "CSEN 702", "CSEN 703", "CSEN 704", "CSEN 901", "CSEN 903", "CSEN 1001", "CSEN 1002", "CSEN 1003"];
        const dmetOnly = ["DMET 601", "DMET 603", "DMET 702", "DMET 703", "DMET 704", "DMET 706", "DMET 901", "DMET 902", "DMET 904", "DMET 1001", "DMET 1002", "DMET 1003"];

        if (csOnly.includes(code)) {
            majorScope = "CS";
        } else if (dmetOnly.includes(code)) {
            majorScope = "DMET";
        } else if (code === "DMET 502") {
            majorScope = "BOTH";
            overrides = { DMET: 5, CS: 7 };
        }

        return await Course.create({
            codePrefix: prefix,
            codeNumber: num,
            title: title,
            courseType: ctype,
            offeringSeason: sem % 2 === 1 ? "Winter" : "Spring",
            recommendedSemester: sem,
            lectureHours: lec,
            tutorialHours: tut,
            labHours: lab,
            majorScope: majorScope,
            majorSemesterOverrides: overrides,
            prerequisites: prereqs
        });
    }));

    // 10 Electives
    const electiveData = [
        ["CSEN", "801", "Advanced Algorithms"],
        ["CSEN", "802", "Cryptography"],
        ["CSEN", "803", "Machine Learning"],
        ["CSEN", "804", "Data Mining"],
        ["CSEN", "805", "Distributed Systems"],
        ["DMET", "801", "Virtual Reality"],
        ["DMET", "802", "Audio Processing"],
        ["DMET", "803", "Advanced Graphics"],
        ["DMET", "804", "Game Engine Development"],
        ["DMET", "805", "Multimedia Networking"],
    ];

    const electiveCourses = await Promise.all(electiveData.map(async ([prefix, num, title]) => {
        return await Course.create({
            codePrefix: prefix,
            codeNumber: num,
            title: title,
            courseType: "elective",
            offeringSeason: "Spring",
            recommendedSemester: 8,
            lectureHours: 2,
            tutorialHours: 1,
            labHours: 0
        });
    }));

    // Intentionally NOT seeding offerings, schedule groups or student schedules.
    // The Coordinator builds the general group schedules (Req 28/29) and each
    // student imports their group's schedule (Req 30). This seed only provides
    // the courses (catalog) taken each semester.
    console.log(`Seeded ${coreCourses.length} core courses and ${electiveCourses.length} electives.`);
    console.log("Course Seed Complete! Create offerings + schedule groups through the Coordinator dashboard.");
}

seedCourses()
    .catch((error) => {
        console.error("Seed failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
