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

    console.log("Seeding Academic Term...");
    const term = await AcademicTerm.create({
        academicYear: "2026/2027",
        season: "Winter",
        registrationStartDate: new Date("2026-08-01"),
        registrationEndDate: new Date("2026-08-30"),
        termStartDate: new Date("2026-09-01"),
        termEndDate: new Date("2026-12-31"),
        teachingStartDate: new Date("2026-09-05"),
        teachingEndDate: new Date("2026-12-15"),
        advisingDeadline: new Date("2026-11-15"),
        swapDeadline: new Date("2026-11-30")
    });

    console.log("Seeding Courses...");

    const coreCourseData = [
        ["CSEN", "102", "Introduction to Computer Science", 1, 2, 2, 2],
        ["MATH", "103", "Maths", 1, 4, 4, 0],
        ["CHEMp", "102", "Chemistry", 1, 0, 0, 2],
        ["CHEMt", "102", "Chemistry", 1, 2, 2, 0],
        ["PHYS", "101", "Physics", 1, 3, 2, 0],
        ["EDPT", "201", "Production Technology", 1, 1, 2, 0],
        ["MATH", "203", "Mathematics I", 2, 4, 4, 0],
        ["PHYS", "202", "Physics II", 2, 3, 2, 0],
        ["CSEN", "202", "Introduction to Computer Programming", 2, 2, 2, 2],
        ["ELCT", "201", "Digital Logic Design", 2, 2, 2, 0],
        ["MATH", "301", "Mathematics III", 3, 4, 4, 0],
        ["ELCT", "301", "Electric Circuits I", 3, 2, 2, 2],
        ["CSEN", "301", "Data Structures and Algorithms", 3, 2, 2, 2],
        ["MATH", "401", "Mathematics IV Probability and Statistics", 4, 2, 2, 0],
        ["CSEN", "403", "Concepts of Programming Languages", 4, 2, 2, 0],
        ["CSEN", "401", "Computer Programming Lab", 4, 2, 0, 2],
        ["ELCT", "401", "Electric Circuits II", 4, 2, 2, 2],
        ["COMM", "401", "Signal and System Theory", 4, 2, 2, 2],
        ["MATH", "501", "Mathematics V (Discrete Math)", 5, 2, 2, 0],
        ["DMET", "501", "Introduction to Media Engineering", 5, 2, 2, 0],
        ["CSEN", "501", "Data Base I", 5, 2, 2, 2],
        ["CSEN", "503", "Introduction to Communication Networks", 5, 2, 2, 0],
        ["CSEN", "605", "Digital System Design", 5, 2, 2, 0],
        ["CSEN", "502", "Theory of Computation", 5, 4, 2, 0],
        ["DMET", "502", "Computer Graphics", 5, 2, 2, 2],
        ["CSEN", "601", "Computer System Architecture", 6, 2, 2, 2],
        ["CSEN", "602", "Operating Systems", 6, 2, 2, 0],
        ["DMET", "602", "Network and Media lab", 6, 2, 0, 2],
        ["CSEN", "603", "Software Engineering", 6, 2, 0, 2],
        ["CSEN", "604", "Data Bases II", 6, 2, 0, 2],
        ["DMET", "601", "Web Technologies and Usability", 6, 2, 0, 2],
        ["DMET", "603", "Digital Signal Processing", 6, 2, 2, 0],
        ["CSEN", "701", "Embedded System Architecture", 7, 3, 2, 0],
        ["DMET", "502", "Computer Graphics", 7, 2, 2, 2],
        ["CSEN", "703", "Analysis and Design of Algorithms", 7, 2, 2, 0],
        ["CSEN", "702", "Microprocessors", 7, 3, 2, 0],
        ["CSEN", "704", "Advanced Computer Lab", 7, 0, 0, 4],
        ["DMET", "702", "Visualization and Animation", 7, 3, 2, 2],
        ["DMET", "703", "Video and Audio Technology", 7, 2, 2, 0],
        ["DMET", "704", "Multimedia & Networking", 7, 2, 2, 0],
        ["DMET", "706", "Advanced Media Lab", 7, 0, 0, 4],
        ["DMET", "901", "Computer Vision", 9, 2, 2, 0],
        ["CSEN", "901", "Artificial Intelligence", 9, 2, 2, 0],
        ["CSEN", "903", "Advanced Computer Lab", 9, 0, 0, 4],
        ["DMET", "902", "Advanced Video Processing", 9, 2, 2, 0],
        ["DMET", "904", "Advanced Media Lab", 9, 0, 0, 4],
        ["CSEN", "1001", "Computer and Network Security", 10, 2, 2, 0],
        ["CSEN", "1002", "Advanced Computer Lab", 10, 0, 0, 4],
        ["CSEN", "1003", "Compiler", 10, 2, 2, 0],
        ["DMET", "1001", "Image Processing", 10, 2, 2, 0],
        ["DMET", "1002", "Advanced Media Lab", 10, 0, 0, 4],
        ["DMET", "1003", "Audio and Acoustics", 10, 2, 2, 0],
        ["ENGD", "301", "Engineering Drawing & Design", 2, 1, 2, 0],
        ["CSIS", "402", "Computer Organization and System Programming", 4, 2, 2, 0],
        ["MNGT", "601", "Introduction to Management", 6, 2, 0, 0],
        ["HUMA", "1001", "Project Management", 10, 2, 2, 0],
        ["AS", "102", "English for Academic Pruposes", 1, 2, 0, 0],
        ["SM", "101", "Scientific Methods", 2, 2, 0, 0],
        ["CPS", "402", "Communication and Presentation Skills", 3, 2, 0, 0],
        ["RPW", "401", "Research Paper Writing", 4, 2, 0, 0],
        ["DE", "101", "German 1", 1, 4, 0, 0],
        ["DE", "202", "German 2", 2, 4, 0, 0],
        ["DE", "303", "German 3", 3, 4, 0, 0],
        ["DE", "404", "German 4", 4, 4, 0, 0],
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

    const coreCourses = await Promise.all(uniqueCoreCourseData.map(async ([prefix, num, title, sem, lec, tut, lab]) => {
        return await Course.create({
            codePrefix: prefix,
            codeNumber: num,
            title: title,
            courseType: "core",
            recommendedSemester: sem,
            lectureHours: lec,
            tutorialHours: tut,
            labHours: lab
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
            recommendedSemester: 8,
            lectureHours: 2,
            tutorialHours: 1,
            labHours: 0
        });
    }));

    const seededGroupEligibility = { major: "CS", semester: 5 };

    // Keep references to specific courses for the dummy schedule group
    const cs301 = coreCourses.find(c => c.codePrefix === "CSEN" && c.codeNumber === "301");
    const math202 = coreCourses.find(c => c.codePrefix === "MATH" && c.codeNumber === "301"); // using Math 301 instead
    const swe305 = coreCourses.find(c => c.codePrefix === "CSEN" && c.codeNumber === "603"); // using CSEN 603 instead

    console.log("Seeding Course Offerings...");
    // A course offering needs 'slots' array matching the schema.
    const createOffering = async (course) => {
        // give each offering different slots based on course code to avoid overlap
        const isMath = course.codePrefix === "MATH";
        const isSwe = course.codeNumber === "603";

        const lecStart = isMath ? "08:15" : isSwe ? "11:45" : "10:00";
        const lecEnd = isMath ? "09:45" : isSwe ? "13:15" : "11:30";

        const tutStart = isMath ? "10:00" : isSwe ? "08:15" : "11:45";
        const tutEnd = isMath ? "11:30" : isSwe ? "09:45" : "13:15";

        const labStart = isSwe ? "13:45" : "13:45";
        const labEnd = isSwe ? "15:15" : "15:15";

        const slots = [
            { type: "lecture", groupNumber: "1", day: "Monday", startTime: lecStart, endTime: lecEnd, room: "H1", maxCapacity: 50, assignedCount: 10 },
            { type: "tutorial", groupNumber: "1", day: "Tuesday", startTime: tutStart, endTime: tutEnd, room: "T1", maxCapacity: 25, assignedCount: 10 },
        ];

        // Add lab if course has lab hours
        if (course.labHours > 0) {
            slots.push({ type: "lab", groupNumber: "1", day: "Wednesday", startTime: labStart, endTime: labEnd, room: "L1", maxCapacity: 25, assignedCount: 10 });
        }

        // Add second lecture based on lectureHours
        if (course.lectureHours === 4) {
            slots.push({ type: "lecture", groupNumber: "1", day: "Thursday", startTime: lecStart, endTime: lecEnd, room: "H2", maxCapacity: 50, assignedCount: 10 });
        } else if (course.lectureHours === 3) {
            slots.push({ type: "lecture", groupNumber: "1", day: "Thursday", startTime: lecStart, endTime: lecEnd, room: "H2", maxCapacity: 50, assignedCount: 10, isBiweekly: true });
        }

        // Add second tutorial based on tutorialHours
        if (course.tutorialHours === 4) {
            slots.push({ type: "tutorial", groupNumber: "1", day: "Wednesday", startTime: tutStart, endTime: tutEnd, room: "T2", maxCapacity: 25, assignedCount: 10 });
        } else if (course.tutorialHours === 3) {
            slots.push({ type: "tutorial", groupNumber: "1", day: "Wednesday", startTime: tutStart, endTime: tutEnd, room: "T2", maxCapacity: 25, assignedCount: 10, isBiweekly: true });
        }

        // Add second lab based on labHours
        if (course.labHours === 4) {
            slots.push({ type: "lab", groupNumber: "1", day: "Thursday", startTime: labStart, endTime: labEnd, room: "L2", maxCapacity: 25, assignedCount: 10 });
        } else if (course.labHours === 3) {
            slots.push({ type: "lab", groupNumber: "1", day: "Thursday", startTime: labStart, endTime: labEnd, room: "L2", maxCapacity: 25, assignedCount: 10, isBiweekly: true });
        }

        return await CourseOffering.create({
            course: course._id,
            academicTerm: term._id,
            eligibleGroups: [seededGroupEligibility],
            isPublished: true,
            slots: slots
        });
    };

    const offeringCS301 = await createOffering(cs301);
    const offeringMATH202 = await createOffering(math202);
    const offeringSWE305 = await createOffering(swe305);

    console.log("Seeding Schedule Groups...");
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

    const group1 = await ScheduleGroup.create({
        academicTerm: term._id,
        groupNumber: 1,
        ...seededGroupEligibility,
        status: "published",
        entries: [
            ...getEntriesForOffering(offeringCS301),
            ...getEntriesForOffering(offeringMATH202)
        ]
    });

    const group2 = await ScheduleGroup.create({
        academicTerm: term._id,
        groupNumber: 2,
        ...seededGroupEligibility,
        status: "published",
        entries: [
            ...getEntriesForOffering(offeringCS301),
            ...getEntriesForOffering(offeringSWE305)
        ]
    });

    console.log("Seeding a Student Schedule...");
    const normalStudents = await Student.find({ studentType: "normal" });
    for (const student of normalStudents) {
        await StudentSchedule.create({
            student: student._id,
            academicTerm: term._id,
            scheduleType: "standard",
            scheduleGroup: group1._id,
            status: "processed",
            entries: group1.entries
        });
        console.log(`Created schedule for normal student ${student.email} (Group 1)`);
    }

    const advisingStudents = await Student.find({ studentType: "advising" });
    for (const student of advisingStudents) {
        await StudentSchedule.create({
            student: student._id,
            academicTerm: term._id,
            scheduleType: "standard",
            scheduleGroup: group1._id,
            status: "processed",
            entries: group1.entries
        });
        console.log(`Created schedule for advising student ${student.email} (Group 1)`);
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
