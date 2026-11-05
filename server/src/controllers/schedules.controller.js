import mongoose from "mongoose";
import CourseOffering from "../models/CourseOffering.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { Student } from "../models/User.js";
import {
    buildSessions,
    buildWeeklyCalendar,
    courseCodeSet,
    entrySlotRefs,
    sameCourseSet,
    slotKeys,
} from "../utils/schedule.js";
import { streamSchedulePdf } from "../services/schedulePdf.js";
import { getMandatoryCourseDecisions } from "../services/mandatoryCourses.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}
const validationError = (message) => httpError(400, message);
const notFoundError = (message) => httpError(404, message);
const forbiddenError = (message) => httpError(403, message);

const ENTRY_POPULATE = {
    path: "entries.offering",
    populate: [{ path: "course" }, { path: "instructors", select: "fullName email" }],
};

function assertValidId(id, label) {
    if (!mongoose.isValidObjectId(id)) {
        throw validationError(`${label} is not a valid id.`);
    }
}

/* ------------------------------------------------------------------ */
/* Visibility (Req 31)                                                 */
/* ------------------------------------------------------------------ */

// Whether `viewer` may see `schedule` (owned by `student`). Returns false -> caller answers 404
// for the student themselves (so hidden drafts are indistinguishable from "no schedule") and 403
// for staff outside their scope.
function canViewSchedule(viewer, student, schedule) {
    const role = viewer.permissionRole;

    if (viewer._id.equals(student._id)) {
        if (role === "normal_student") {
            return schedule.status === "processed";
        }
        if (role === "advising_student") {
            return schedule.status === "ready_for_student_review" || schedule.status === "processed";
        }
        return false;
    }

    if (role === "coordinator" || role === "administrator") {
        return true;
    }

    // Req 31: Advisors may view any advising student's schedule, not only their own
    // advisees' (Reqs 50, 53). Normal students' schedules stay out of their reach.
    if (role === "advisor") {
        return Boolean(viewer.inAdvisingSystem) && student.studentType === "advising";
    }

    return false;
}

async function findStudentSchedule(studentId, academicTermId) {
    const filter = { student: studentId };
    if (academicTermId) {
        assertValidId(academicTermId, "academicTermId");
        filter.academicTerm = academicTermId;
    }
    return StudentSchedule.findOne(filter).sort({ createdAt: -1 }).populate(ENTRY_POPULATE).populate("academicTerm");
}

function serializeSchedule(schedule) {
    const sessions = buildSessions(schedule.entries);
    return {
        id: schedule._id,
        academicTerm: schedule.academicTerm,
        scheduleType: schedule.scheduleType,
        status: schedule.status,
        scheduleGroup: schedule.scheduleGroup,
        calendar: buildWeeklyCalendar(sessions),
        sessions,
    };
}

async function serializeStaffSchedule(schedule, student, viewer) {
    const mandatory = schedule.scheduleType === "advising"
        ? await getMandatoryCourseDecisions(student._id, schedule.academicTerm)
        : new Map();
    const canEditDraft = student.studentType === "advising" && student.isActive
        && schedule.scheduleType === "advising" && schedule.status === "draft"
        && (viewer.permissionRole === "coordinator"
            || (viewer.permissionRole === "advisor" && viewer.inAdvisingSystem
                && student.advisor?.equals(viewer._id)));
    const courses = new Map();
    for (const entry of schedule.entries) {
        const offering = entry.offering;
        const course = offering?.course;
        if (!course || courses.has(String(offering._id))) continue;
        const decision = mandatory.get(String(course._id));
        const isMandatory = decision?.isMandatory ?? false;
        courses.set(String(offering._id), {
            offeringId: offering._id,
            courseId: course._id,
            courseCode: course.canonicalCode,
            courseName: course.title,
            creditHours: course.creditHours,
            isMandatory,
            mandatoryReason: isMandatory ? decision.basis : null,
            canRemove: Boolean(canEditDraft && !isMandatory),
        });
    }
    return {
        ...serializeSchedule(schedule),
        version: schedule.__v ?? 0,
        canEditDraft: Boolean(canEditDraft),
        courses: [...courses.values()],
        totalCreditHours: [...courses.values()].reduce((sum, course) => sum + (course.creditHours ?? 0), 0),
    };
}

// Loads the viewer's own schedule, enforcing the same visibility rules as Req 31.
async function loadOwnSchedule(req) {
    const schedule = await findStudentSchedule(req.user._id, req.query.academicTermId);
    if (!schedule || !canViewSchedule(req.user, req.user, schedule)) {
        throw notFoundError("No schedule is available for you yet.");
    }
    return schedule;
}

/* ------------------------------------------------------------------ */
/* Req 31: view schedule                                               */
/* ------------------------------------------------------------------ */

export async function getMySchedule(req, res, next) {
    try {
        const schedule = await loadOwnSchedule(req);
        return res.json({ schedule: serializeSchedule(schedule) });
    } catch (error) {
        return next(error);
    }
}

// Req 49: download the viewer's own *processed* schedule as a PDF.
export async function downloadMySchedulePdf(req, res, next) {
    try {
        const schedule = await loadOwnSchedule(req);
        if (schedule.status !== "processed") {
            throw forbiddenError("Only a processed schedule can be downloaded or printed.");
        }
        return streamSchedulePdf(res, {
            student: req.user,
            schedule: serializeSchedule(schedule),
        });
    } catch (error) {
        return next(error);
    }
}

export async function getStudentSchedule(req, res, next) {
    try {
        const { studentId } = req.params;
        assertValidId(studentId, "studentId");

        const student = await Student.findById(studentId);
        if (!student) {
            throw notFoundError("Student not found.");
        }

        const schedule = await findStudentSchedule(student._id, req.query.academicTermId);
        if (!schedule) {
            throw notFoundError("This student has no schedule yet.");
        }

        if (!canViewSchedule(req.user, student, schedule)) {
            throw forbiddenError("You do not have permission to view this schedule.");
        }

        return res.json({
            student: { id: student._id, fullName: student.fullName, studentId: student.studentId },
            schedule: await serializeStaffSchedule(schedule, student, req.user),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 72: remove a non-mandatory course from an advising draft         */
/* ------------------------------------------------------------------ */

export async function removeNonMandatoryCourse(req, res, next) {
    try {
        const { studentId, offeringId } = req.params;
        const { academicTermId, version } = req.query;
        assertValidId(studentId, "studentId");
        assertValidId(offeringId, "offeringId");
        if (typeof academicTermId !== "string" || !academicTermId) {
            throw validationError("academicTermId is required.");
        }
        assertValidId(academicTermId, "academicTermId");
        if (version !== undefined && (typeof version !== "string" || !/^\d+$/.test(version)
            || !Number.isSafeInteger(Number(version)))) {
            throw validationError("version must be a non-negative integer.");
        }

        const student = await Student.findById(studentId);
        if (!student) throw notFoundError("Student not found.");
        if (req.user.permissionRole === "advisor"
            && (!req.user.inAdvisingSystem || !student.advisor?.equals(req.user._id))) {
            throw forbiddenError("Only the student's assigned advisor in the advising system can edit this draft.");
        }
        if (student.studentType !== "advising" || !student.isActive) {
            throw validationError("An active advising student is required.");
        }

        const schedule = await findStudentSchedule(student._id, academicTermId);
        if (!schedule) throw notFoundError("No schedule exists for this student and academic term.");
        if (schedule.scheduleType !== "advising" || schedule.status !== "draft") {
            throw httpError(409, "Only an advising draft can be edited. Reload the schedule.");
        }
        if (version !== undefined && Number(version) !== (schedule.__v ?? 0)) {
            throw httpError(409, "The draft has changed. Reload it before removing a course.");
        }
        const entry = schedule.entries.find((item) => item.offering?._id.equals(offeringId));
        if (!entry) throw notFoundError("This offering is not in the selected draft.");
        if (!entry.offering.course || !schedule.academicTerm
            || !entry.offering.academicTerm.equals(schedule.academicTerm._id)) {
            throw validationError("The draft contains an invalid course or academic-term reference.");
        }
        const mandatory = await getMandatoryCourseDecisions(student._id, schedule.academicTerm);
        if (mandatory.get(String(entry.offering.course._id))?.isMandatory) {
            throw validationError("Mandatory courses cannot be removed directly. Use the mandatory-course removal request workflow.");
        }

        // Draft entries select slots but do not reserve seats. Capacity belongs to
        // the assignment/processing flow; never decrement another student's seat.
        // Match the exact entries as well as __v so legacy writers that don't bump
        // the version cannot silently overwrite a simultaneous draft edit.
        const updated = await StudentSchedule.findOneAndUpdate(
            {
                _id: schedule._id,
                student: student._id,
                academicTerm: academicTermId,
                scheduleType: "advising",
                status: "draft",
                __v: schedule.__v === undefined ? { $exists: false } : schedule.__v,
                entries: schedule.entries.map((item) => ({
                    offering: item.offering?._id,
                    lectureSlot: item.lectureSlot,
                    tutorialSlot: item.tutorialSlot,
                    labSlot: item.labSlot,
                    ...(item.extraHoursRequest !== undefined && { extraHoursRequest: item.extraHoursRequest }),
                })),
            },
            { $pull: { entries: { offering: offeringId } }, $inc: { __v: 1 } },
            { new: true, runValidators: true }
        ).populate(ENTRY_POPULATE).populate("academicTerm");
        if (!updated) throw httpError(409, "The draft changed while saving. Reload it and try again.");

        return res.json({
            message: "Course removed from the draft.",
            schedule: await serializeStaffSchedule(updated, student, req.user),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 32: registered courses and credit hours                         */
/* ------------------------------------------------------------------ */

export async function getMyCourses(req, res, next) {
    try {
        const schedule = await loadOwnSchedule(req);

        const uniqueOfferings = new Map();
        schedule.entries.forEach((entry) => {
            if (entry.offering?.course && !uniqueOfferings.has(entry.offering._id.toString())) {
                const { course } = entry.offering;
                uniqueOfferings.set(entry.offering._id.toString(), {
                    offeringId: entry.offering._id,
                    courseId: course._id,
                    courseCode: course.canonicalCode,
                    courseName: course.title,
                    creditHours: course.creditHours,
                });
            }
        });

        const courses = Array.from(uniqueOfferings.values());
        const totalCreditHours = courses.reduce((sum, course) => sum + (course.creditHours ?? 0), 0);

        return res.json({ academicTerm: schedule.academicTerm, courses, totalCreditHours });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 33: one registered course's lecture / tutorial / lab details    */
/* ------------------------------------------------------------------ */

export async function getMyCourseDetails(req, res, next) {
    try {
        const { offeringId } = req.params;
        assertValidId(offeringId, "offeringId");

        const schedule = await loadOwnSchedule(req);
        const entries = schedule.entries.filter((e) => e.offering?._id.equals(offeringId));
        if (entries.length === 0) {
            throw notFoundError("You are not registered in this course.");
        }

        const { course } = entries[0].offering;
        const sessions = buildSessions(entries);
        
        const filterSessions = (type) => sessions.filter((s) => s.type === type);

        return res.json({
            course: {
                offeringId: entries[0].offering._id,
                courseCode: course.canonicalCode,
                courseName: course.title,
                creditHours: course.creditHours,
                instructors: entries[0].offering.instructors,
            },
            lectures: filterSessions("lecture"),
            tutorials: filterSessions("tutorial"),
            labs: filterSessions("lab"),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 34: eligible destination groups for a whole-schedule swap       */
/* ------------------------------------------------------------------ */

export async function getMySwapOptions(req, res, next) {
    try {
        const schedule = await loadOwnSchedule(req);

        if (schedule.scheduleType !== "standard" || !schedule.scheduleGroup) {
            throw validationError("Whole-schedule swaps are only available for standard schedules.");
        }

        const myCodes = courseCodeSet(schedule.entries);

        const candidates = await ScheduleGroup.find({
            academicTerm: schedule.academicTerm._id,
            status: "published",
            _id: { $ne: schedule.scheduleGroup },
        })
            .populate(ENTRY_POPULATE)
            .sort({ major: 1, semester: 1, groupNumber: 1 });

        const options = candidates
            .filter((group) => group.entries.every((entry) => entry.offering?.isPublished))
            .filter((group) => sameCourseSet(courseCodeSet(group.entries), myCodes))
            .map((group) => {
                const sessions = buildSessions(group.entries);
                return {
                    scheduleGroupId: group._id,
                    groupNumber: group.groupNumber,
                    major: group.major,
                    semester: group.semester,
                    calendar: buildWeeklyCalendar(sessions),
                    sessions,
                };
            });

        return res.json({ academicTerm: schedule.academicTerm, courseCodes: myCodes, options });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 30: coordinator assigns / reassigns a normal student to a group */
/* ------------------------------------------------------------------ */

async function incrementSlot(offeringId, slotId) {
    // Atomic capacity guard: the filter only matches while assignedCount is still below
    // maxCapacity, so two concurrent assignments can never overfill a slot.
    const offering = await CourseOffering.findById(offeringId).select("slots");
    const slot = offering?.slots.id(slotId);
    if (!slot) {
        return { ok: false, reason: "missing" };
    }
    const result = await CourseOffering.updateOne(
        { _id: offeringId, slots: { $elemMatch: { _id: slotId, assignedCount: { $lt: slot.maxCapacity } } } },
        { $inc: { "slots.$.assignedCount": 1 } }
    );
    return result.modifiedCount === 1
        ? { ok: true }
        : { ok: false, reason: "full", slot };
}

async function decrementSlot(offeringId, slotId) {
    await CourseOffering.updateOne(
        { _id: offeringId, slots: { $elemMatch: { _id: slotId, assignedCount: { $gt: 0 } } } },
        { $inc: { "slots.$.assignedCount": -1 } }
    );
}

const parseKey = (key) => key.split(":");

export async function assignStudentToGroup(req, res, next) {
    const appliedIncrements = [];
    try {
        const { studentId } = req.params;
        assertValidId(studentId, "studentId");

        const scheduleGroupId = req.body?.scheduleGroupId;
        if (typeof scheduleGroupId !== "string" || !scheduleGroupId.trim()) {
            throw validationError("scheduleGroupId is required.");
        }
        assertValidId(scheduleGroupId.trim(), "scheduleGroupId");

        const student = await Student.findById(studentId);
        if (!student) {
            throw notFoundError("Student not found.");
        }
        if (student.studentType !== "normal") {
            throw validationError("Only normal students can be assigned to a standard schedule group.");
        }
        if (!student.isActive) {
            throw validationError("This student's account is deactivated.");
        }

        const group = await ScheduleGroup.findById(scheduleGroupId.trim()).populate({
            path: "entries.offering",
            select: "isPublished academicTerm slots",
        });
        if (!group) {
            throw notFoundError("Schedule group not found.");
        }
        if (group.status !== "published") {
            throw validationError("Only published schedule groups can be assigned.");
        }
        if (group.semester !== student.currentSemester || (group.major ?? null) !== (student.major ?? null)) {
            throw validationError(
                `This group is for ${group.major ?? "no major"} semester ${group.semester}, but the student is in ${
                    student.major ?? "no major"
                } semester ${student.currentSemester}.`
            );
        }

        // Every referenced offering must still be published, in the group's term, and own the referenced slots.
        for (const entry of group.entries) {
            const offering = entry.offering;
            if (!offering) {
                throw validationError("The group references an offering that no longer exists.");
            }
            if (!offering.isPublished) {
                throw validationError("The group contains an unpublished course offering.");
            }
            if (!offering.academicTerm.equals(group.academicTerm)) {
                throw validationError("The group contains an offering from a different academic term.");
            }
            for (const [type, slotId] of entrySlotRefs(entry)) {
                const slot = offering.slots.id(slotId);
                if (!slot || slot.type !== type) {
                    throw validationError(`The group references a missing or mismatched ${type} slot.`);
                }
            }
        }

        const existing = await StudentSchedule.findOne({ student: student._id, academicTerm: group.academicTerm });
        if (existing?.status === "processed" && existing.scheduleGroup?.equals(group._id)) {
            throw validationError("The student is already assigned to this group.");
        }

        const oldKeys = existing ? slotKeys(existing.entries) : new Set();
        const newKeys = slotKeys(group.entries);
        const toAdd = [...newKeys].filter((key) => !oldKeys.has(key));
        const toRemove = [...oldKeys].filter((key) => !newKeys.has(key));

        // Reserve seats first; any full slot blocks the assignment and rolls back what was reserved.
        for (const key of toAdd) {
            const [offeringId, slotId] = parseKey(key);
            const result = await incrementSlot(offeringId, slotId);
            if (!result.ok) {
                const detail = result.slot ? `${result.slot.type} ${result.slot.groupNumber}` : "a slot";
                throw validationError(`Cannot assign: ${detail} is at full capacity.`);
            }
            appliedIncrements.push(key);
        }

        const entries = group.entries.map((entry) => ({
            offering: entry.offering._id,
            lectureSlot: entry.lectureSlot,
            tutorialSlot: entry.tutorialSlot,
            labSlot: entry.labSlot,
        }));

        const schedule = await StudentSchedule.findOneAndUpdate(
            { student: student._id, academicTerm: group.academicTerm },
            {
                $set: {
                    scheduleType: "standard",
                    scheduleGroup: group._id,
                    entries,
                    status: "processed",
                    assignedBy: req.user._id,
                    assignedAt: new Date(),
                },
            },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );

        for (const key of toRemove) {
            const [offeringId, slotId] = parseKey(key);
            await decrementSlot(offeringId, slotId);
        }

        return res.status(existing ? 200 : 201).json({
            message: existing ? "Student reassigned to the new schedule group." : "Student assigned to the schedule group.",
            schedule: { id: schedule._id, student: schedule.student, scheduleGroup: schedule.scheduleGroup, status: schedule.status },
        });
    } catch (error) {
        for (const key of appliedIncrements) {
            const [offeringId, slotId] = parseKey(key);
            await decrementSlot(offeringId, slotId).catch(() => {});
        }
        return next(error);
    }
}

// Coordinator helper for the Req 30 assignment form: published standard groups to pick from.
export async function listScheduleGroups(req, res, next) {
    try {
        const groups = await ScheduleGroup.find({ status: "published" })
            .select("major semester groupNumber academicTerm")
            .sort({ semester: 1, major: 1, groupNumber: 1 });
        const standard = await StudentSchedule.find({ scheduleType: "standard" })
            .sort({ updatedAt: -1 })
            .select("student scheduleGroup");
        const assignments = {};
        for (const item of standard) {
            const key = String(item.student);
            if (!(key in assignments) && item.scheduleGroup) assignments[key] = String(item.scheduleGroup);
        }
        return res.json({ groups, assignments });
    } catch (error) {
        return next(error);
    }
}
