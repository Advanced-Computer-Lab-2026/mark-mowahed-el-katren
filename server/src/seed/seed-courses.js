import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { Student } from "../models/User.js";
import OverrideRequest from "../models/OverrideRequest.js";

async function seedCourses() {
    await connectDB();

    console.log("Clearing courses and schedules collections...");
    await AcademicTerm.deleteMany({});
    await Course.deleteMany({});
    await CourseOffering.deleteMany({});
    await ScheduleGroup.deleteMany({});
    await StudentSchedule.deleteMany({});
    await OverrideRequest.deleteMany({});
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

    const seededGroupEligibility = { major: "CS", semester: 5 };


    console.log("Seeding Course Offerings and Schedules...");
    const getEntriesForOffering = (offering) => {
        const entries = [];
        const lectures = offering.slots.filter(s => s.type === "lecture");
        const tutorials = offering.slots.filter(s => s.type === "tutorial");
        const labs = offering.slots.filter(s => s.type === "lab");
        const maxSlots = Math.max(lectures.length, tutorials.length, labs.length);
        for (let i = 0; i < maxSlots; i++) {
            entries.push({
                offering: offering._id,
                lectureSlot: lectures[i] ? lectures[i]._id : null,
                tutorialSlot: tutorials[i] ? tutorials[i]._id : null,
                labSlot: labs[i] ? labs[i]._id : null,
            });
        }
        return entries;
    };

    const createOffering = async (course, term) => {
        const existing = await CourseOffering.findOne({ course: course._id, academicTerm: term._id });
        if (existing) return existing;

        const lecStart = "10:00";
        const lecEnd = "11:30";
        const tutStart = "11:45";
        const tutEnd = "13:15";
        const labStart = "13:45";
        const labEnd = "15:15";

        const slots = [
            { type: "lecture", groupNumber: "1", day: "Monday", startTime: lecStart, endTime: lecEnd, room: "H1", maxCapacity: 50, assignedCount: 10 },
            { type: "tutorial", groupNumber: "1", day: "Tuesday", startTime: tutStart, endTime: tutEnd, room: "T1", maxCapacity: 25, assignedCount: 10 },
        ];
        if (course.labHours > 0) {
            slots.push({ type: "lab", groupNumber: "1", day: "Wednesday", startTime: labStart, endTime: labEnd, room: "L1", maxCapacity: 25, assignedCount: 10 });
        }
        return await CourseOffering.create({
            course: course._id,
            academicTerm: term._id,
            isPublished: true,
            slots: slots
        });
    };

    const allStudents = await Student.find();
    
    // Create a group for each (major, semester) combination
    const groupMap = new Map();

    for (const student of allStudents) {
        if (!student.major || student.major === "") continue; // skip null major
        const key = student.major + "_" + student.currentSemester;
        if (!groupMap.has(key)) {
            // Find 2 courses for this major and semester
            const eligibleCourses = coreCourses.filter(c => 
                (c.majorScope === "BOTH" || c.majorScope === student.major) && 
                c.recommendedSemester === student.currentSemester
            );
            
            const termToUse = student.currentSemester % 2 === 1 ? winterTerm : springTerm;
            
            // Create offerings for all eligible courses
            const entries = [];
            for (let i = 0; i < eligibleCourses.length; i++) {
                const offering = await createOffering(eligibleCourses[i], termToUse);
                entries.push(...getEntriesForOffering(offering));
            }
            
            // Electives for semester 8
            if (student.currentSemester === 8) {
                const ele = electiveCourses[0]; // first elective
                const eleOffering = await createOffering(ele, termToUse);
                entries.push(...getEntriesForOffering(eleOffering));
            }

            const group = await ScheduleGroup.create({
                academicTerm: termToUse._id,
                groupNumber: 1,
                major: student.major,
                semester: student.currentSemester,
                status: "published",
                entries: entries
            });
            groupMap.set(key, { group, termToUse });
        }

        const { group, termToUse } = groupMap.get(key);
        
        await StudentSchedule.create({
            student: student._id,
            academicTerm: termToUse._id,
            scheduleType: "standard",
            scheduleGroup: group._id,
            status: "processed",
            entries: group.entries
        });
        console.log(`Created schedule for ${student.studentType} student ${student.email} (${student.major} Sem ${student.currentSemester})`);
    }

    console.log("Course and Schedule Seed Complete!");
}

seedCourses()
    .catch((error) => {
        console.error("Seed failed:", error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await mongoose.disconnect();
    });
