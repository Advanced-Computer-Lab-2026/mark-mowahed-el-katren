import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import CourseOffering from "../models/CourseOffering.js";
import ScheduleGroup, { SCHEDULE_GROUP_STATUSES } from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { findScheduleClash } from "../utils/scheduleConflicts.js";
import { groupMeetings } from "../utils/schedule.js";

const SLOT_FIELDS = [
    ["lecture", "lectureSlot"],
    ["tutorial", "tutorialSlot"],
    ["lab", "labSlot"],
];
const ALLOWED_FIELDS = new Set(["academicTermId", "major", "semester", "groupNumber", "entries", "status"]);
const POPULATE_GROUP = [
    { path: "academicTerm", select: "academicYear season" },
    {
        path: "entries.offering",
        populate: { path: "course", select: "canonicalCode title courseType" },
    },
];

export async function getScheduleGroupOptions(req, res, next) {
    try {
        const terms = await AcademicTerm.find().sort({ academicYear: -1, season: 1 });
        let offerings = [];

        if (req.query.academicTermId !== undefined) {
            const academicTermId = parseTermId(req.query.academicTermId);
            offerings = await CourseOffering.find({ academicTerm: academicTermId, isPublished: true })
                .populate("course", "canonicalCode title courseType")
                .sort({ course: 1 });
        }

        return res.json({ terms, offerings });
    } catch (error) {
        return next(toHttpError(error));
    }
}

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

const validationError = (message) => httpError(400, message);
const notFoundError = (message) => httpError(404, message);

function toHttpError(error) {
    if (error?.statusCode) {
        return error;
    }

    if (error instanceof mongoose.Error.ValidationError) {
        return validationError(Object.values(error.errors).map((issue) => issue.message).join(" "));
    }

    if (error?.code === 11000) {
        const duplicateFields = Object.keys(error.keyPattern ?? {});
        if (
            duplicateFields.length === 4 &&
            ["academicTerm", "major", "semester", "groupNumber"].every((field) => duplicateFields.includes(field))
        ) {
            return httpError(409, "A schedule group with this term, major, semester, and group number already exists.");
        }
    }

    return error;
}

function requireStringId(value, label) {
    if (typeof value !== "string" || !value.trim() || !mongoose.isValidObjectId(value.trim())) {
        throw validationError(`${label} must be a valid id.`);
    }
    return value.trim().toLowerCase();
}

function parseTermId(value) {
    if (typeof value !== "string" || !value.trim() || !mongoose.isValidObjectId(value.trim())) {
        throw validationError("academicTermId must be a valid id.");
    }
    return value.trim().toLowerCase();
}

function parseMajor(value) {
    if (value !== null && value !== "CS" && value !== "DMET") {
        throw validationError("major must be CS, DMET, or null.");
    }
    return value;
}

function parseMajorFilter(value) {
    if (value === "none") {
        return null;
    }
    return parseMajor(value);
}

function parseSemester(value) {
    if (!Number.isInteger(value) || value < 1 || value > 10) {
        throw validationError("semester must be an integer from 1 to 10.");
    }
    return value;
}

function parseGroupNumber(value) {
    if (typeof value !== "string" || !value.trim()) {
        throw validationError("groupNumber must be a non-empty string.");
    }
    return value.trim();
}

function parseStatus(value) {
    if (!SCHEDULE_GROUP_STATUSES.includes(value)) {
        throw validationError(`status must be one of: ${SCHEDULE_GROUP_STATUSES.join(", ")}.`);
    }
    return value;
}

function parseEntries(value) {
    if (!Array.isArray(value)) {
        throw validationError("entries must be an array.");
    }

    const seenOfferings = new Set();
    return value.map((rawEntry, index) => {
        if (!rawEntry || typeof rawEntry !== "object" || Array.isArray(rawEntry)) {
            throw validationError(`entries[${index}] must be an object.`);
        }

        const offering = requireStringId(rawEntry.offering, `entries[${index}].offering`);
        if (seenOfferings.has(offering)) {
            throw validationError(`entries[${index}] duplicates a course offering already in this group.`);
        }
        seenOfferings.add(offering);

        const entry = { offering };
        let hasSlot = false;
        for (const [, field] of SLOT_FIELDS) {
            const slotId = rawEntry[field];
            if (slotId === undefined || slotId === null || slotId === "") {
                entry[field] = null;
                continue;
            }
            entry[field] = requireStringId(slotId, `entries[${index}].${field}`);
            hasSlot = true;
        }

        if (!hasSlot) {
            throw validationError(`entries[${index}] must reference at least one lecture, tutorial, or lab slot.`);
        }
        return entry;
    });
}

async function validateEntries({ academicTermId, major, semester, entries }) {
    const offeringIds = [...new Set(entries.map((entry) => String(entry.offering?._id ?? entry.offering)))];
    const offerings = await CourseOffering.find({ _id: { $in: offeringIds } })
        .populate("course", "canonicalCode");
    const offeringsById = new Map(offerings.map((offering) => [String(offering._id), offering]));
    const selectedSessions = [];
    const seenCourses = new Set();

    for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        const offeringId = String(entry.offering?._id ?? entry.offering);
        const offering = offeringsById.get(offeringId);
        if (!offering) {
            throw notFoundError("A selected course offering no longer exists.");
        }
        if (!offering.isPublished) {
            throw validationError(`${offering.course?.canonicalCode || "A selected course"} is no longer published. Remove it from this group.`);
        }
        if (String(offering.academicTerm) !== String(academicTermId)) {
            throw validationError(`${offering.course?.canonicalCode || "A selected course"} belongs to a different academic term.`);
        }

        const courseId = String(offering.course?._id ?? offering.course);
        if (seenCourses.has(courseId)) {
            throw validationError(`${offering.course?.canonicalCode || "A course"} is in this group twice.`);
        }
        seenCourses.add(courseId);

        const isEligible = !offering.eligibleGroups || offering.eligibleGroups.length === 0 || offering.eligibleGroups.some(
            (group) => group.semester === semester && (group.major ?? null) === major
        );
        if (!isEligible) {
            throw validationError(
                `${offering.course?.canonicalCode || "A selected course"} is not open to ${major ?? "no major"} semester ${semester}.`
            );
        }

        for (const [type, field] of SLOT_FIELDS) {
            const slotId = entry[field];
            if (!slotId) {
                continue;
            }
            // A group is assigned with all its meetings; the entry keeps the representative (D02).
            const meetings = groupMeetings(offering, slotId);
            const slot = meetings[0];
            if (!slot || slot.type !== type) {
                throw validationError(`The ${type} chosen for ${offering.course?.canonicalCode || "a course"} is no longer available.`);
            }
            entry[field] = slot._id;
            for (const meeting of meetings) {
                selectedSessions.push({
                    ...meeting.toObject(),
                    courseId,
                    courseCode: offering.course?.canonicalCode,
                    type,
                });
            }
        }
    }

    const clash = findScheduleClash(selectedSessions);
    if (clash) {
        const describeSession = (session) =>
            `${session.courseCode || "Course"} ${session.type[0].toUpperCase()}${session.type.slice(1)}`;
        throw validationError(
            `Timetable clash detected between ${describeSession(clash.first)} and ${describeSession(clash.second)} on ${clash.first.day} (${clash.first.startTime}-${clash.first.endTime} overlaps ${clash.second.startTime}-${clash.second.endTime}).`
        );
    }
}

function rejectUnknownFields(body) {
    const unknown = Object.keys(body).filter((field) => !ALLOWED_FIELDS.has(field));
    if (unknown.length) {
        throw validationError(`Unsupported schedule group field(s): ${unknown.join(", ")}.`);
    }
}

export async function listScheduleGroupTemplates(req, res, next) {
    try {
        const filter = {};
        if (req.query.academicTermId !== undefined) {
            filter.academicTerm = parseTermId(req.query.academicTermId);
        }
        if (req.query.status !== undefined) {
            filter.status = parseStatus(req.query.status);
        }
        if (req.query.major !== undefined) {
            filter.major = parseMajorFilter(req.query.major);
        }
        if (req.query.semester !== undefined) {
            if (!/^(?:[1-9]|10)$/.test(req.query.semester)) {
                throw validationError("semester must be an integer from 1 to 10.");
            }
            filter.semester = parseSemester(Number(req.query.semester));
        }

        const groups = await ScheduleGroup.find(filter)
            .populate(POPULATE_GROUP)
            .sort({ academicTerm: 1, semester: 1, major: 1, groupNumber: 1 });
        const counts = await StudentSchedule.aggregate([
            { $match: { scheduleGroup: { $in: groups.map((group) => group._id) } } },
            { $group: { _id: "$scheduleGroup", count: { $sum: 1 } } },
        ]);
        const countsById = new Map(counts.map((item) => [String(item._id), item.count]));
        return res.json({
            groups: groups.map((group) => ({ ...group.toJSON(), assignedCount: countsById.get(String(group._id)) ?? 0 })),
        });
    } catch (error) {
        return next(toHttpError(error));
    }
}

export async function getScheduleGroupTemplate(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            throw notFoundError("Schedule group not found.");
        }
        const group = await ScheduleGroup.findById(req.params.id).populate(POPULATE_GROUP);
        if (!group) {
            throw notFoundError("Schedule group not found.");
        }
        const schedules = await StudentSchedule.find({ scheduleGroup: group._id })
            .populate("student", "fullName studentId isActive");
        const assignedStudents = schedules
            .filter((schedule) => schedule.student)
            .map(({ student }) => ({ _id: student._id, fullName: student.fullName, studentId: student.studentId, isActive: student.isActive }))
            .sort((a, b) => a.fullName.localeCompare(b.fullName));
        return res.json({ group: { ...group.toJSON(), assignedCount: schedules.length, assignedStudents } });
    } catch (error) {
        return next(toHttpError(error));
    }
}

export async function createScheduleGroupTemplate(req, res, next) {
    try {
        const body = req.body ?? {};
        rejectUnknownFields(body);
        const academicTermId = parseTermId(body.academicTermId);
        if (!Object.prototype.hasOwnProperty.call(body, "major")) {
            throw validationError("major is required; use null for an undeclared major.");
        }
        const major = parseMajor(body.major);
        const semester = parseSemester(body.semester);
        const groupNumber = parseGroupNumber(body.groupNumber);
        const entries = body.entries === undefined ? [] : parseEntries(body.entries);
        const status = body.status === undefined ? "draft" : parseStatus(body.status);

        if (!(await AcademicTerm.exists({ _id: academicTermId }))) {
            throw notFoundError("Academic term not found.");
        }
        if (status === "published" && entries.length === 0) {
            throw validationError("A schedule group must contain at least one course offering before it can be published.");
        }
        await validateEntries({ academicTermId, major, semester, entries });

        const group = await ScheduleGroup.create({
            academicTerm: academicTermId,
            major,
            semester,
            groupNumber,
            entries,
            status,
            createdBy: req.user._id,
            updatedBy: req.user._id,
        });

        await group.populate(POPULATE_GROUP);
        return res.status(201).json({ message: "Schedule group created successfully.", group });
    } catch (error) {
        return next(toHttpError(error));
    }
}

// Only an unpublished group with no students can go, so a mistaken draft doesn't stay forever.
export async function deleteScheduleGroupTemplate(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            throw notFoundError("Schedule group not found.");
        }
        const group = await ScheduleGroup.findById(req.params.id);
        if (!group) {
            throw notFoundError("Schedule group not found.");
        }
        if (group.status !== "draft") {
            throw httpError(409, "Only draft schedule groups can be deleted. Move this group to draft first.");
        }
        const assignedCount = await StudentSchedule.countDocuments({ scheduleGroup: group._id });
        if (assignedCount > 0) {
            throw httpError(409, `This schedule group has ${assignedCount} assigned student(s) and cannot be deleted.`);
        }
        await group.deleteOne();
        return res.json({ message: "Schedule group deleted successfully." });
    } catch (error) {
        return next(toHttpError(error));
    }
}

export async function updateScheduleGroupTemplate(req, res, next) {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            throw notFoundError("Schedule group not found.");
        }
        const body = req.body ?? {};
        rejectUnknownFields(body);

        const group = await ScheduleGroup.findById(req.params.id);
        if (!group) {
            throw notFoundError("Schedule group not found.");
        }

        const assignedCount = await StudentSchedule.countDocuments({ scheduleGroup: group._id });
        if (assignedCount > 0) {
            throw httpError(
                409,
                `This schedule group has ${assignedCount} assigned student(s) and cannot be edited. Reassign them first.`
            );
        }

        const academicTermId =
            body.academicTermId === undefined ? String(group.academicTerm) : parseTermId(body.academicTermId);
        const major = body.major === undefined ? group.major ?? null : parseMajor(body.major);
        const semester = body.semester === undefined ? group.semester : parseSemester(body.semester);
        const groupNumber =
            body.groupNumber === undefined ? group.groupNumber : parseGroupNumber(body.groupNumber);
        const entries = body.entries === undefined ? group.entries : parseEntries(body.entries);
        const status = body.status === undefined ? group.status : parseStatus(body.status);

        if (body.academicTermId !== undefined && !(await AcademicTerm.exists({ _id: academicTermId }))) {
            throw notFoundError("Academic term not found.");
        }
        if (status === "published" && entries.length === 0) {
            throw validationError("A schedule group must contain at least one course offering before it can be published.");
        }
        await validateEntries({ academicTermId, major, semester, entries });

        group.academicTerm = academicTermId;
        group.major = major;
        group.semester = semester;
        group.groupNumber = groupNumber;
        group.entries = entries;
        group.status = status;
        group.updatedBy = req.user._id;
        await group.save();
        await group.populate(POPULATE_GROUP);

        return res.json({ message: "Schedule group updated successfully.", group });
    } catch (error) {
        return next(toHttpError(error));
    }
}
