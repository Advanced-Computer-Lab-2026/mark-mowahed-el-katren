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
        advisingDeadline: new Date("2026-09-10"),
        swapDeadline: new Date("2026-09-15")
    });

    console.log("Seeding Courses...");
    const cs301 = await Course.create({
        codePrefix: "CSEN",
        codeNumber: "301",
        title: "Operating Systems",
        courseType: "core",
        recommendedSemester: 5,
        lectureHours: 2,
        tutorialHours: 1,
        labHours: 1
    });

    const math202 = await Course.create({
        codePrefix: "MATH",
        codeNumber: "202",
        title: "Linear Algebra",
        courseType: "core",
        recommendedSemester: 3,
        lectureHours: 2,
        tutorialHours: 1,
        labHours: 0
    });

    const swe305 = await Course.create({
        codePrefix: "CSEN",
        codeNumber: "305",
        title: "Software Engineering",
        courseType: "core",
        recommendedSemester: 5,
        lectureHours: 2,
        tutorialHours: 1,
        labHours: 1
    });

    console.log("Seeding Course Offerings...");
    // A course offering needs 'slots' array matching the schema.
    const createOffering = async (course) => {
        return await CourseOffering.create({
            course: course._id,
            academicTerm: term._id,
            isPublished: true,
            slots: [
                { type: "lecture", groupNumber: "1", day: "Monday", startTime: "10:00", endTime: "11:50", room: "H1", maxCapacity: 50, assignedCount: 10 },
                { type: "tutorial", groupNumber: "1", day: "Tuesday", startTime: "10:00", endTime: "11:50", room: "T1", maxCapacity: 25, assignedCount: 10 },
                { type: "lab", groupNumber: "1", day: "Wednesday", startTime: "10:00", endTime: "11:50", room: "L1", maxCapacity: 25, assignedCount: 10 },
            ]
        });
    };

    const offeringCS301 = await createOffering(cs301);
    const offeringMATH202 = await createOffering(math202);
    const offeringSWE305 = await createOffering(swe305);

    console.log("Seeding Schedule Groups...");
    const group1 = await ScheduleGroup.create({
        academicTerm: term._id,
        groupNumber: 1,
        major: "CS",
        semester: 5,
        status: "published",
        entries: [
            {
                offering: offeringCS301._id,
                lectureSlot: offeringCS301.slots[0]._id,
                tutorialSlot: offeringCS301.slots[1]._id,
                labSlot: offeringCS301.slots[2]._id,
            },
            {
                offering: offeringMATH202._id,
                lectureSlot: offeringMATH202.slots[0]._id,
                tutorialSlot: offeringMATH202.slots[1]._id,
                labSlot: null, // Math may not have lab
            }
        ]
    });

    const group2 = await ScheduleGroup.create({
        academicTerm: term._id,
        groupNumber: 2,
        major: "CS",
        semester: 5,
        status: "published",
        entries: [
            {
                offering: offeringCS301._id,
                lectureSlot: offeringCS301.slots[0]._id,
                tutorialSlot: offeringCS301.slots[1]._id,
                labSlot: offeringCS301.slots[2]._id,
            },
            {
                offering: offeringSWE305._id, // Group 2 takes SWE305 instead of MATH202
                lectureSlot: offeringSWE305.slots[0]._id,
                tutorialSlot: offeringSWE305.slots[1]._id,
                labSlot: offeringSWE305.slots[2]._id,
            }
        ]
    });

    console.log("Seeding a Student Schedule...");
    const normalStudent = await Student.findOne({ studentType: "normal" });
    if (normalStudent) {
        await StudentSchedule.create({
            student: normalStudent._id,
            academicTerm: term._id,
            scheduleType: "standard",
            scheduleGroup: group1._id,
            status: "processed",
            entries: group1.entries
        });
        console.log(`Created schedule for normal student ${normalStudent.email} (Group 1)`);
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
