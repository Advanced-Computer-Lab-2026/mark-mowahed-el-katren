import mongoose from "mongoose";
import OverrideRequest, { OVERRIDE_TYPES, SLOT_CHANGE_TYPES } from "../models/OverrideRequest.js";
import AcademicTerm from "../models/AcademicTerm.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import User, { Student } from "../models/User.js";
import { applyCourseSessions, SESSION_FIELDS } from "../services/sessionAssignment.js";
import { groupMeetings, groupRepresentative, groupRepresentatives } from "../utils/schedule.js";
import { notifyUser } from "../utils/notifyUser.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}
const validationError = (message) => httpError(400, message);
const notFoundError = (message) => httpError(404, message);
const SLOT_CHANGE_NOT_FOUND = "Slot-change request not found.";
const LEGACY_OVERRIDE_FILTER = { $or: [{ requestKind: "override" }, { requestKind: { $exists: false } }] };

function transactionsUnavailable(error) {
    return error?.code === 20 || error?.codeName === "IllegalOperation"
        || /transaction numbers are only allowed|does not support transactions/i.test(error?.message ?? "");
}

function slotChangeUnavailableError() {
    return httpError(503, "Slot-change requests are temporarily unavailable. No schedule or request changes were saved.");
}

function scheduleSlotChangeVersionFilter(schedule) {
    const version = schedule.slotChangeVersion ?? 0;
    return version === 0
        ? { $or: [{ slotChangeVersion: 0 }, { slotChangeVersion: { $exists: false } }] }
        : { slotChangeVersion: version };
}

async function bumpScheduleSlotChangeVersion(schedule, dbSession, expectedStatus) {
    const filter = { _id: schedule._id, ...scheduleSlotChangeVersionFilter(schedule) };
    if (expectedStatus) filter.status = expectedStatus;
    const result = await StudentSchedule.updateOne(
        filter,
        { $inc: { slotChangeVersion: 1 } },
        { session: dbSession, timestamps: false }
    );
    if (result.modifiedCount !== 1) {
        throw httpError(409, "The schedule changed while this request was being processed. Reload and try again.");
    }
}

/**
 * Finds a slot subdocument by its _id inside an offering's slots array.
 * Returns the slot object or null.
 */
function findSlotOnOffering(offering, slotId) {
    if (!offering || !slotId) return null;
    return offering.slots.id(slotId) ?? null;
}

/**
 * Builds a concise slot summary for the client.
 */
function slotSummary(slot) {
    if (!slot) return null;
    return {
        _id: slot._id,
        type: slot.type,
        groupNumber: slot.groupNumber,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        maxCapacity: slot.maxCapacity,
        assignedCount: slot.assignedCount,
        remainingCapacity: slot.maxCapacity - slot.assignedCount,
    };
}

/**
 * Req 119: tells the assigned advisor that their student submitted or withdrew a slot-change
 * request. Call it only once the surrounding transaction has committed: a retried transaction
 * body would send the email again, and an email about a change that then failed to save cannot
 * be taken back. Returns a warning for the student's response, or null when delivery was fine.
 */
async function notifySlotChangeAdvisor(request, student, event) {
    const warning = "Your request was saved, but your advisor could not be notified.";
    if (!request.advisor) return null;
    try {
        const [advisor, course] = await Promise.all([
            User.findById(request.advisor).select("fullName email"),
            Course.findById(request.course).select("canonicalCode"),
        ]);
        if (!advisor) return null;

        const courseLabel = course?.canonicalCode ?? "a course";
        const who = `${student.fullName}${student.studentId ? ` (${student.studentId})` : ""}`;
        const submitted = event === "submitted";
        const result = await notifyUser(advisor, {
            type: submitted ? "slot_change_submitted" : "slot_change_withdrawn",
            title: submitted ? "New slot-change request" : "Slot-change request withdrawn",
            message: submitted
                ? `${who} requested a change to their ${request.slotType} session for ${courseLabel}.`
                    + `${request.preferenceNote ? ` Preference: ${request.preferenceNote}` : ""}`
                : `${who} withdrew their slot-change request for the ${request.slotType} session of ${courseLabel}.`,
            sender: student,
            relatedResource: "slot_change_request",
            relatedResourceId: request._id,
        });
        return result.notificationCreated || result.emailSent ? null : warning;
    } catch (error) {
        // The request is already saved; reporting a failed notification must not fail the call.
        console.error(`[notifications] could not notify the advisor of a slot change:`, error.message);
        return warning;
    }
}

// ─── Req 41: Advising student views their own slot-change requests ───

export async function getMyOverrides(req, res, next) {
    try {
        const overrides = await OverrideRequest.find({ student: req.user._id, ...LEGACY_OVERRIDE_FILTER })
            .populate("course", "canonicalCode title")
            .populate("offering")
            .populate("advisor", "fullName email")
            .populate("resolvedBy", "fullName email")
            .populate("academicTerm", "academicYear season")
            .sort({ createdAt: -1 });

        const results = overrides.map((override) => {
            const row = {
                _id: override._id,
                type: override.type,
                status: override.status,
                reason: override.reason,
                course: override.course
                    ? { _id: override.course._id, canonicalCode: override.course.canonicalCode, title: override.course.title }
                    : null,
                academicTerm: override.academicTerm
                    ? { _id: override.academicTerm._id, academicYear: override.academicTerm.academicYear, season: override.academicTerm.season }
                    : null,
                advisor: override.advisor
                    ? { _id: override.advisor._id, fullName: override.advisor.fullName, email: override.advisor.email }
                    : null,
                currentSlot: findSlotOnOffering(override.offering, override.currentSlot)
                    ? slotSummary(findSlotOnOffering(override.offering, override.currentSlot))
                    : null,
                replacementSlot: null,
                resolvedBy: override.resolvedBy
                    ? { _id: override.resolvedBy._id, fullName: override.resolvedBy.fullName, email: override.resolvedBy.email }
                    : null,
                resolvedAt: override.resolvedAt,
                responseNote: override.responseNote,
                createdAt: override.createdAt,
                updatedAt: override.updatedAt,
            };

            if (override.status === "approved" && override.replacementSlot && override.offering) {
                row.replacementSlot = slotSummary(findSlotOnOffering(override.offering, override.replacementSlot));
            }

            return row;
        });

        return res.json({ overrides: results });
    } catch (error) {
        return next(error);
    }
}

// Req 41: advising students see only slot-change requests in their slot-change history.
export async function getMySlotChanges(req, res, next) {
    try {
        const requests = await OverrideRequest.find({ student: req.user._id, requestKind: "slot_change" })
            .populate("course", "canonicalCode title")
            .populate("offering")
            .populate("advisor", "fullName email")
            .populate("resolvedBy", "fullName email")
            .populate("academicTerm", "academicYear season")
            .sort({ createdAt: -1 });

        const overrides = requests.map((request) => {
            const currentSlot = findSlotOnOffering(request.offering, request.currentSlot);
            const replacementSlot = request.status === "approved"
                ? findSlotOnOffering(request.offering, request.replacementSlot)
                : null;
            return {
                _id: request._id,
                requestKind: request.requestKind,
                offeringId: request.offering?._id ?? request.offering,
                slotType: request.slotType,
                preferenceNote: request.preferenceNote,
                status: request.status,
                course: request.course
                    ? { _id: request.course._id, canonicalCode: request.course.canonicalCode, title: request.course.title }
                    : null,
                academicTerm: request.academicTerm
                    ? { _id: request.academicTerm._id, academicYear: request.academicTerm.academicYear, season: request.academicTerm.season }
                    : null,
                advisor: request.advisor
                    ? { _id: request.advisor._id, fullName: request.advisor.fullName, email: request.advisor.email }
                    : null,
                currentSlot: slotSummary(currentSlot),
                replacementSlot: slotSummary(replacementSlot),
                resolvedBy: request.resolvedBy
                    ? { _id: request.resolvedBy._id, fullName: request.resolvedBy.fullName, email: request.resolvedBy.email }
                    : null,
                resolvedAt: request.resolvedAt,
                responseNote: request.responseNote,
                createdAt: request.createdAt,
                updatedAt: request.updatedAt,
            };
        });
        return res.json({ overrides });
    } catch (error) {
        return next(error);
    }
}

// ─── Req 42: Advising student withdraws a pending request ────────────

export async function withdrawOverrideRequest(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError("Course exception request not found.");
        }

        const override = await OverrideRequest.findOne({ _id: id, student: req.user._id, ...LEGACY_OVERRIDE_FILTER });

        if (!override) {
            throw notFoundError("Course exception request not found.");
        }
        if (override.status !== "pending") {
            const labels = { approved: "approved", rejected: "rejected", withdrawn: "already withdrawn" };
            throw httpError(409, `This request has been ${labels[override.status] || override.status} and cannot be withdrawn.`);
        }

        override.status = "withdrawn";
        await override.save();

        let outcomeMessage = "";
        if (override.advisor) {
            const [advisor, course] = await Promise.all([
                User.findById(override.advisor).select("fullName email"),
                Course.findById(override.course).select("canonicalCode"),
            ]);
            if (advisor) {
                const courseLabel = course ? course.canonicalCode : "a course";
                const notifyResult = await notifyUser(advisor, {
                    type: "override_request_withdrawn",
                    title: "Override request withdrawn",
                    message: `${req.user.fullName} (${req.user.studentId}) withdrew their override request for ${courseLabel}.`,
                });
                outcomeMessage = notifyResult.outcomeMessage;
            }
        }

        return res.json({ message: `Course exception request withdrawn.${outcomeMessage}`, override });
    } catch (error) {
        return next(error);
    }
}

// ─── Submit (existing, kept for now — will be enhanced later) ────────

export async function submitOverrideRequest(req, res, next) {
    try {
        const { courseId, academicTermId, type, reason } = req.body ?? {};

        // Validated here so the student reads a sentence, not a database message (2026-11-27).
        if (typeof courseId !== "string" || !mongoose.isValidObjectId(courseId)) throw validationError("Choose one of your courses.");
        if (typeof academicTermId !== "string" || !mongoose.isValidObjectId(academicTermId)) throw validationError("Your schedule's term could not be identified. Reload the page and try again.");
        if (!OVERRIDE_TYPES.includes(type)) throw validationError("Choose the kind of exception you need.");
        if (typeof reason !== "string" || !reason.trim()) throw validationError("Explain why you need this exception.");
        if (reason.trim().length > 1000) throw validationError("Keep the reason to 1000 characters or fewer.");

        const student = await Student.findById(req.user._id);
        if (!student) {
            throw notFoundError("Student not found.");
        }

        if (!student.advisor) {
            throw validationError("You do not have an assigned advisor to review this request.");
        }

        const [termExists, courseExists] = await Promise.all([AcademicTerm.exists({ _id: academicTermId }), Course.exists({ _id: courseId })]);
        if (!termExists || !courseExists) throw notFoundError("That course or term no longer exists. Reload the page.");

        // One open exception per course and term, so the advisor never decides the same thing twice.
        const duplicate = await OverrideRequest.exists({ student: student._id, course: courseId, academicTerm: academicTermId, status: "pending", ...LEGACY_OVERRIDE_FILTER });
        if (duplicate) throw httpError(409, "You already have a pending exception request for this course. Withdraw it first if you want to change it.");

        const override = await OverrideRequest.create({
            student: student._id,
            course: courseId,
            academicTerm: academicTermId,
            requestKind: "override",
            type,
            reason: reason.trim(),
            advisor: student.advisor || null,
        });

        let outcomeMessage = "";
        if (student.advisor) {
            const [advisor, course] = await Promise.all([
                User.findById(student.advisor).select("fullName email"),
                Course.findById(courseId).select("canonicalCode"),
            ]);
            if (advisor) {
                const courseLabel = course ? course.canonicalCode : "a course";
                const notifyResult = await notifyUser(advisor, {
                    type: "override_request_submitted",
                    title: "New override request",
                    message: `${student.fullName} (${student.studentId}) submitted an override request for ${courseLabel}. Reason: ${reason}`,
                });
                outcomeMessage = notifyResult.outcomeMessage;
            }
        }

        res.status(201).json({ message: `Course exception request sent to your advisor.${outcomeMessage}`, override });
    } catch (error) {
        next(error);
    }
}

// Req 40: request a change to one assigned session in a review-ready advising schedule.
export async function submitSlotChangeRequest(req, res, next) {
    const { academicTermId, offeringId, slotType, preferenceNote } = req.body ?? {};
    if (typeof academicTermId !== "string" || !mongoose.isValidObjectId(academicTermId)
        || typeof offeringId !== "string" || !mongoose.isValidObjectId(offeringId)) {
        return next(validationError("Choose a valid academic term and course."));
    }
    if (!SLOT_CHANGE_TYPES.includes(slotType)) {
        return next(validationError("Choose a lecture, tutorial or lab session to change."));
    }
    if (preferenceNote !== undefined && (typeof preferenceNote !== "string" || preferenceNote.trim().length > 1000)) {
        return next(validationError("The preference note must be 1000 characters or fewer."));
    }

    const dbSession = await mongoose.startSession();
    let createdRequest;
    let createdCurrentSlot;
    let createdCourse;
    let createdTerm;
    try {
        await dbSession.withTransaction(async () => {
            const student = await Student.findById(req.user._id).session(dbSession);
            if (!student || student.studentType !== "advising") {
                throw notFoundError("Advising student not found.");
            }

            const term = await AcademicTerm.findById(academicTermId).session(dbSession);
            if (!term) throw notFoundError("Academic term not found.");
            if (Date.now() > term.advisingDeadline.getTime()) {
                throw httpError(409, `The advising deadline for ${term.season} ${term.academicYear} has passed. You can't request a slot change now.`);
            }

            const schedule = await StudentSchedule.findOne({
                student: student._id,
                academicTerm: term._id,
                scheduleType: "advising",
            }).session(dbSession);
            if (!schedule) throw notFoundError("No advising schedule was found for this term.");
            if (schedule.status !== "ready_for_student_review") {
                throw httpError(409, "A slot change can be requested only while your schedule is ready for student review and before it is processed.");
            }

            const offering = await CourseOffering.findById(offeringId).populate("course").session(dbSession);
            if (!offering?.course || !offering.academicTerm.equals(term._id)) {
                throw notFoundError("That course isn't part of this term's schedule.");
            }
            const isSelected = schedule.selectedCourses.some((id) => id.equals(offering._id));
            const entry = schedule.entries.find((item) => item.offering.equals(offering._id));
            if (!isSelected || !entry) {
                throw httpError(409, "You can request a change only for a course in your current schedule.");
            }

            const slotField = `${slotType}Slot`;
            const assignedSlotId = entry[slotField];
            const currentSlot = assignedSlotId ? offering.slots.id(assignedSlotId) : null;
            if (!currentSlot || currentSlot.type !== slotType) {
                throw httpError(409, `You don't have an assigned ${slotType} session for this course to change.`);
            }

            await bumpScheduleSlotChangeVersion(schedule, dbSession, "ready_for_student_review");

            const [request] = await OverrideRequest.create([{
                student: student._id,
                course: offering.course._id,
                offering: offering._id,
                academicTerm: term._id,
                requestKind: "slot_change",
                slotType,
                preferenceNote: preferenceNote?.trim() || null,
                advisor: student.advisor ?? null,
                currentSlot: currentSlot._id,
                status: "pending",
            }], { session: dbSession });
            createdRequest = request;
            createdCurrentSlot = slotSummary(currentSlot);
            createdCourse = { _id: offering.course._id, canonicalCode: offering.course.canonicalCode, title: offering.course.title };
            createdTerm = { _id: term._id, academicYear: term.academicYear, season: term.season };
        });

        const notificationWarning = await notifySlotChangeAdvisor(createdRequest, req.user, "submitted");

        return res.status(201).json({
            message: "Your slot-change request was sent for review.",
            notificationWarning,
            request: {
                _id: createdRequest._id,
                status: createdRequest.status,
                offeringId: createdRequest.offering,
                course: createdCourse,
                academicTerm: createdTerm,
                slotType: createdRequest.slotType,
                preferenceNote: createdRequest.preferenceNote,
                currentSlot: createdCurrentSlot,
                createdAt: createdRequest.createdAt,
            },
        });
    } catch (error) {
        return next(transactionsUnavailable(error) ? slotChangeUnavailableError() : error);
    } finally {
        await dbSession.endSession();
    }
}

// Req 42: a student may withdraw only their own pending slot-change request.
export async function withdrawSlotChangeRequest(req, res, next) {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return next(notFoundError(SLOT_CHANGE_NOT_FOUND));
    const dbSession = await mongoose.startSession();
    let withdrawn;
    try {
        await dbSession.withTransaction(async () => {
            const request = await OverrideRequest.findOne({ _id: id, requestKind: "slot_change", student: req.user._id }).session(dbSession);
            if (!request) throw notFoundError(SLOT_CHANGE_NOT_FOUND);
            if (request.status !== "pending") throw httpError(409, "Only a pending slot-change request can be withdrawn.");

            const schedule = await StudentSchedule.findOne({ student: request.student, academicTerm: request.academicTerm, scheduleType: "advising" }).session(dbSession);
            if (!schedule) throw notFoundError("The schedule for this request could not be found.");
            await bumpScheduleSlotChangeVersion(schedule, dbSession);

            request.status = "withdrawn";
            await request.save({ session: dbSession });
            withdrawn = request;
        });
        const notificationWarning = await notifySlotChangeAdvisor(withdrawn, req.user, "withdrawn");
        return res.json({ message: "Slot-change request withdrawn.", notificationWarning, request: withdrawn });
    } catch (error) {
        return next(transactionsUnavailable(error) ? slotChangeUnavailableError() : error);
    } finally {
        await dbSession.endSession();
    }
}

// ─── Req 43-45: Advisor/Coordinator list, search, filter slot-change requests ─

export async function listOverrideRequests(req, res, next) {
    try {
        const role = req.user.permissionRole;
        if (role === "advisor" && !req.user.inAdvisingSystem) {
            throw httpError(403, "This advisor is not in the advising system.");
        }
        const filter = { requestKind: "slot_change" };

        if (role === "advisor") {
            filter.advisor = req.user._id;
        }

        // Req 45: status filter
        if (req.query.status) {
            const allowed = ["pending", "approved", "rejected", "withdrawn"];
            if (!allowed.includes(req.query.status)) {
                throw validationError(`Invalid status. Allowed: ${allowed.join(", ")}`);
            }
            filter.status = req.query.status;
        }

        // Component type is distinct from the legacy override category.
        if (req.query.slotType) {
            if (!SLOT_CHANGE_TYPES.includes(req.query.slotType)) {
                throw validationError(`Choose a lecture, tutorial or lab session.`);
            }
            filter.slotType = req.query.slotType;
        }

        // Req 45: filter by advisor
        if (req.query.advisorId) {
            if (!mongoose.isValidObjectId(req.query.advisorId)) {
                throw validationError("Invalid advisor ID.");
            }
            filter.advisor = req.query.advisorId;
        }

        // Req 45: filter by course
        if (req.query.courseId) {
            if (!mongoose.isValidObjectId(req.query.courseId)) {
                throw validationError("Invalid course ID.");
            }
            filter.course = req.query.courseId;
        }

        // Req 45: filter by submission date range
        if (req.query.dateFrom || req.query.dateTo) {
            filter.createdAt = {};
            if (req.query.dateFrom) {
                const from = new Date(req.query.dateFrom);
                if (isNaN(from.getTime())) throw validationError("dateFrom must be a valid date.");
                filter.createdAt.$gte = from;
            }
            if (req.query.dateTo) {
                const to = new Date(req.query.dateTo);
                if (isNaN(to.getTime())) throw validationError("dateTo must be a valid date.");
                to.setHours(23, 59, 59, 999);
                filter.createdAt.$lte = to;
            }
        }

        const overrides = await OverrideRequest.find(filter)
            .populate("student", "fullName studentId email major currentSemester")
            .populate("course", "canonicalCode title")
            .populate("advisor", "fullName email")
            .populate("academicTerm", "academicYear season")
            .populate("offering")
            .sort({ createdAt: -1 });

        // Req 44: search by student ID, name, email, or course code/title
        let filtered = overrides;
        const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
        if (q.length > 0) {
            if (q.length > 100) {
                throw validationError("Search query must be 100 characters or fewer.");
            }
            const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            const re = new RegExp(escaped, "i");
            filtered = overrides.filter((o) =>
                (o.student?.fullName && re.test(o.student.fullName)) ||
                (o.student?.studentId && re.test(o.student.studentId)) ||
                (o.student?.email && re.test(o.student.email)) ||
                (o.course?.canonicalCode && re.test(o.course.canonicalCode)) ||
                (o.course?.title && re.test(o.course.title))
            );
        }

        const results = filtered.map((override) => ({
            _id: override._id,
            requestKind: override.requestKind,
            slotType: override.slotType,
            preferenceNote: override.preferenceNote,
            status: override.status,
            reason: override.reason,
            student: override.student
                ? {
                      _id: override.student._id,
                      fullName: override.student.fullName,
                      studentId: override.student.studentId,
                      email: override.student.email,
                  }
                : null,
            course: override.course
                ? { _id: override.course._id, canonicalCode: override.course.canonicalCode, title: override.course.title }
                : null,
            academicTerm: override.academicTerm
                ? { _id: override.academicTerm._id, academicYear: override.academicTerm.academicYear, season: override.academicTerm.season }
                : null,
            advisor: override.advisor
                ? { _id: override.advisor._id, fullName: override.advisor.fullName, email: override.advisor.email }
                : null,
            currentSlot: slotSummary(findSlotOnOffering(override.offering, override.currentSlot)),
            resolvedAt: override.resolvedAt,
            responseNote: override.responseNote,
            createdAt: override.createdAt,
        }));

        return res.json({ overrides: results });
    } catch (error) {
        return next(error);
    }
}

// ─── Req 46: Advisor/Coordinator view single request details ─────────

export async function getOverrideRequestDetail(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError("Slot-change request not found.");
        }

        const override = await OverrideRequest.findById(id)
            .populate("student", "fullName studentId email major currentSemester gpa academicStanding")
            .populate("course", "canonicalCode title creditHours courseType majorScope")
            .populate("offering")
            .populate("advisor", "fullName email")
            .populate("resolvedBy", "fullName email")
            .populate("academicTerm", "academicYear season");

        if (!override) {
            throw notFoundError("Slot-change request not found.");
        }
        if (override.requestKind !== "slot_change") {
            throw notFoundError(SLOT_CHANGE_NOT_FOUND);
        }

        const role = req.user.permissionRole;
        if (role === "advisor" && (!req.user.inAdvisingSystem || !override.advisor?._id.equals(req.user._id))) {
            throw notFoundError("Slot-change request not found.");
        }

        const result = {
            _id: override._id,
            requestKind: override.requestKind,
            slotType: override.slotType,
            preferenceNote: override.preferenceNote,
            status: override.status,
            reason: override.reason,
            student: override.student
                ? {
                      _id: override.student._id,
                      fullName: override.student.fullName,
                      studentId: override.student.studentId,
                      email: override.student.email,
                      major: override.student.major,
                      currentSemester: override.student.currentSemester,
                      gpa: override.student.gpa,
                      academicStanding: override.student.academicStanding,
                  }
                : null,
            course: override.course
                ? {
                      _id: override.course._id,
                      canonicalCode: override.course.canonicalCode,
                      title: override.course.title,
                      creditHours: override.course.creditHours,
                      courseType: override.course.courseType,
                      majorScope: override.course.majorScope,
                  }
                : null,
            academicTerm: override.academicTerm
                ? { _id: override.academicTerm._id, academicYear: override.academicTerm.academicYear, season: override.academicTerm.season }
                : null,
            advisor: override.advisor
                ? { _id: override.advisor._id, fullName: override.advisor.fullName, email: override.advisor.email }
                : null,
            currentSlot: slotSummary(findSlotOnOffering(override.offering, override.currentSlot)),
            replacementSlot: override.replacementSlot && override.offering
                ? slotSummary(findSlotOnOffering(override.offering, override.replacementSlot))
                : null,
            resolvedBy: override.resolvedBy
                ? { _id: override.resolvedBy._id, fullName: override.resolvedBy.fullName, email: override.resolvedBy.email }
                : null,
            resolvedAt: override.resolvedAt,
            responseNote: override.responseNote,
            createdAt: override.createdAt,
            updatedAt: override.updatedAt,
        };

        return res.json({ override: result });
    } catch (error) {
        return next(error);
    }
}

// ─── Req 47: Compare alternatives — remaining seats + timetable clashes ──

function timesOverlap(startA, endA, startB, endB) {
    return startA < endB && startB < endA;
}

export async function getSlotAlternatives(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError("Slot-change request not found.");
        }

        const override = await OverrideRequest.findById(id)
            .populate("offering")
            .populate("course", "canonicalCode title");

        if (!override) {
            throw notFoundError("Slot-change request not found.");
        }
        if (override.requestKind !== "slot_change") {
            throw notFoundError(SLOT_CHANGE_NOT_FOUND);
        }

        const role = req.user.permissionRole;
        if (role === "advisor" && (!req.user.inAdvisingSystem || !override.advisor?.equals(req.user._id))) {
            throw notFoundError("Slot-change request not found.");
        }

        if (!override.offering) {
            return res.json({ currentSlot: null, alternatives: [], studentSlots: [] });
        }

        const currentSlot = findSlotOnOffering(override.offering, override.currentSlot);
        if (!currentSlot) {
            return res.json({ currentSlot: null, alternatives: [], studentSlots: [] });
        }

        // Other groups of the same type on the same offering, one per group with every meeting (D02).
        const currentGroup = groupRepresentative(override.offering, currentSlot);
        const alternatives = groupRepresentatives(override.offering, currentSlot.type)
            .filter((s) => !s._id.equals(currentGroup._id))
            .map((s) => ({
                ...slotSummary(s),
                meetings: groupMeetings(override.offering, s).map(({ _id, day, startTime, endTime, room }) => ({ _id, day, startTime, endTime, room })),
            }));

        // Load the student's schedule for the same term to detect timetable clashes
        const schedule = await StudentSchedule.findOne({
            student: override.student,
            academicTerm: override.academicTerm,
        }).populate("entries.offering");

        const studentSlots = [];
        if (schedule) {
            for (const entry of schedule.entries) {
                if (!entry.offering) continue;
                const offeringDoc = entry.offering;
                const slotFields = ["lectureSlot", "tutorialSlot", "labSlot"];
                for (const field of slotFields) {
                    if (!entry[field]) continue;
                    const meetings = groupMeetings(offeringDoc, entry[field]);
                    // Skip the group being changed — it won't stay in the schedule
                    if (meetings.length === 0 || meetings[0]._id.equals(currentGroup._id)) continue;
                    for (const slot of meetings) studentSlots.push({
                        ...slotSummary(slot),
                        courseCode: offeringDoc.course?.toString() === override.course?._id?.toString()
                            ? override.course.canonicalCode
                            : undefined,
                        offeringId: offeringDoc._id,
                    });
                }
            }
        }

        // Populate course codes for student slots from other offerings
        const missingOfferingIds = [...new Set(
            studentSlots.filter((s) => !s.courseCode).map((s) => s.offeringId.toString())
        )];
        if (missingOfferingIds.length > 0) {
            const offerings = await CourseOffering.find({ _id: { $in: missingOfferingIds } }).populate("course", "canonicalCode");
            const codeMap = new Map();
            for (const o of offerings) {
                if (o.course) codeMap.set(o._id.toString(), o.course.canonicalCode);
            }
            for (const s of studentSlots) {
                if (!s.courseCode && s.offeringId) {
                    s.courseCode = codeMap.get(s.offeringId.toString()) || "Unknown";
                }
            }
        }

        // Clean up offeringId from response
        for (const s of studentSlots) {
            delete s.offeringId;
        }

        // Mark clashes on each alternative
        for (const alt of alternatives) {
            alt.clashes = studentSlots
                .filter((ss) => alt.meetings.some((m) => ss.day === m.day && timesOverlap(ss.startTime, ss.endTime, m.startTime, m.endTime)))
                .map((ss) => ({
                    courseCode: ss.courseCode,
                    type: ss.type,
                    day: ss.day,
                    startTime: ss.startTime,
                    endTime: ss.endTime,
                    room: ss.room,
                }));
        }

        return res.json({
            currentSlot: slotSummary(currentSlot),
            alternatives,
            studentSlots: studentSlots.map(({ _id, type, groupNumber, day, startTime, endTime, room, courseCode }) => ({
                _id, type, groupNumber, day, startTime, endTime, room, courseCode,
            })),
        });
    } catch (error) {
        return next(error);
    }
}

// ─── Legacy advisor endpoint (kept for backward compat) ──────────────

export async function getAdvisorOverrides(req, res, next) {
    try {
        const overrides = await OverrideRequest.find({ advisor: req.user._id, ...LEGACY_OVERRIDE_FILTER })
            .populate("student", "fullName studentId email")
            .populate("course", "canonicalCode title")
            .sort({ createdAt: -1 });

        res.status(200).json({ overrides });
    } catch (error) {
        next(error);
    }
}

async function resolveSlotChangeRequest(req, overrideId, action, replacementSlotId, responseNote) {
    if (responseNote !== undefined && (typeof responseNote !== "string" || responseNote.trim().length > 1000)) {
        throw validationError("The response note must be 1000 characters or fewer.");
    }
    if (action === "approve" && (typeof replacementSlotId !== "string" || !mongoose.isValidObjectId(replacementSlotId))) {
        throw validationError("Select a valid replacement session before approving this request.");
    }

    const dbSession = await mongoose.startSession();
    let resultMessage = "";
    let notification = null;
    let resolvedRequest = null;
    try {
        await dbSession.withTransaction(async () => {
            const request = await OverrideRequest.findOne({ _id: overrideId, requestKind: "slot_change" }).session(dbSession);
            if (!request) throw notFoundError(SLOT_CHANGE_NOT_FOUND);
            if (request.status !== "pending") throw httpError(409, "This slot-change request has already been decided.");

            const role = req.user.permissionRole;
            if (role === "advisor" && (!req.user.inAdvisingSystem || !request.advisor?.equals(req.user._id))) {
                throw httpError(403, "You can decide slot-change requests only for your assigned students.");
            }

            const schedule = await StudentSchedule.findOne({
                student: request.student,
                academicTerm: request.academicTerm,
                scheduleType: "advising",
            }).populate({ path: "entries.offering", populate: { path: "course" } }).session(dbSession);
            if (!schedule) throw notFoundError("The schedule for this request could not be found.");
            if (schedule.status !== "ready_for_student_review") {
                throw httpError(409, "This schedule is no longer ready for review, so the request can't be decided.");
            }

            const slotField = `${request.slotType}Slot`;
            const entry = schedule.entries.find((item) => String(item.offering?._id ?? item.offering) === String(request.offering));
            if (!entry || String(entry[slotField] ?? "") !== String(request.currentSlot)) {
                throw httpError(409, "The student's assigned session has changed. Reload this request before deciding it.");
            }

            const offering = await CourseOffering.findById(request.offering).populate("course").session(dbSession);
            const currentSlot = findSlotOnOffering(offering, request.currentSlot);
            if (!offering?.course || !currentSlot || currentSlot.type !== request.slotType) {
                throw httpError(409, "The current session is no longer available, so this request can't be completed.");
            }

            let replacementSlot = null;
            if (action === "approve") {
                // Any meeting picks its whole group (D02).
                replacementSlot = groupRepresentative(offering, replacementSlotId);
                if (!replacementSlot || replacementSlot.type !== request.slotType) {
                    throw validationError(`Choose an available ${request.slotType} session for this course.`);
                }
                if (String(replacementSlot._id) === String(groupRepresentative(offering, currentSlot)._id)) {
                    throw validationError("Choose a different session from the one currently assigned.");
                }

                const choice = Object.fromEntries(SESSION_FIELDS.map(({ field }) => [field, entry[field] ?? null]));
                choice[slotField] = replacementSlot._id;
                await applyCourseSessions({ schedule, offering, choice, actorId: req.user._id, dbSession });
                await bumpScheduleSlotChangeVersion(schedule, dbSession, "ready_for_student_review");
                request.status = "approved";
                request.replacementSlot = replacementSlot._id;
                resultMessage = "Slot-change request approved and the student's schedule was updated.";
            } else {
                await bumpScheduleSlotChangeVersion(schedule, dbSession, "ready_for_student_review");
                request.status = "rejected";
                request.replacementSlot = null;
                resultMessage = "Slot-change request rejected.";
            }

            request.resolvedBy = req.user._id;
            request.resolvedAt = new Date();
            request.responseNote = responseNote?.trim() || null;
            await request.save({ session: dbSession });
            resolvedRequest = request;
            notification = {
                studentId: request.student,
                courseCode: offering.course.canonicalCode,
                slotType: request.slotType,
                replacementSlot,
                action: request.status,
            };
        });

        const student = await User.findById(notification.studentId).select("fullName email");
        if (student) {
            const message = notification.action === "approved"
                ? `Your ${notification.slotType} change for ${notification.courseCode} was approved. The replacement session is Group ${notification.replacementSlot.groupNumber} (${notification.replacementSlot.day} ${notification.replacementSlot.startTime}–${notification.replacementSlot.endTime}, ${notification.replacementSlot.room}).`
                : `Your ${notification.slotType} change for ${notification.courseCode} was rejected.${resolvedRequest.responseNote ? ` Note: ${resolvedRequest.responseNote}` : ""}`;
            await notifyUser(student, {
                type: notification.action === "approved" ? "slot_change_approved" : "slot_change_rejected",
                title: notification.action === "approved" ? "Slot-change request approved" : "Slot-change request rejected",
                message,
            });
        }
        return { message: resultMessage, request: resolvedRequest };
    } catch (error) {
        throw transactionsUnavailable(error) ? slotChangeUnavailableError() : error;
    } finally {
        await dbSession.endSession();
    }
}

// ─── Req 48: Approve/reject with replacement slot, atomic capacity, notify ──

async function incrementSlot(offeringId, slotId) {
    const offering = await CourseOffering.findById(offeringId).select("slots");
    const slot = offering?.slots.id(slotId);
    if (!slot) return { ok: false, reason: "missing" };
    const result = await CourseOffering.updateOne(
        { _id: offeringId, slots: { $elemMatch: { _id: slotId, assignedCount: { $lt: slot.maxCapacity } } } },
        { $inc: { "slots.$.assignedCount": 1 } }
    );
    return result.modifiedCount === 1 ? { ok: true } : { ok: false, reason: "full", slot };
}

async function decrementSlot(offeringId, slotId) {
    await CourseOffering.updateOne(
        { _id: offeringId, slots: { $elemMatch: { _id: slotId, assignedCount: { $gt: 0 } } } },
        { $inc: { "slots.$.assignedCount": -1 } }
    );
}

export async function resolveOverrideRequest(req, res, next) {
    try {
        const { overrideId } = req.params;
        const { action, replacementSlotId, responseNote } = req.body;

        if (!mongoose.isValidObjectId(overrideId)) {
            throw validationError("Invalid overrideId.");
        }

        if (action !== "approve" && action !== "reject") {
            throw validationError("Action must be 'approve' or 'reject'.");
        }

        const slotChange = await OverrideRequest.exists({ _id: overrideId, requestKind: "slot_change" });
        if (slotChange) {
            const result = await resolveSlotChangeRequest(req, overrideId, action, replacementSlotId, responseNote);
            return res.json(result);
        }

        const override = await OverrideRequest.findById(overrideId)
            .populate("offering")
            .populate("course", "canonicalCode title");

        if (!override) {
            throw notFoundError("Override request not found.");
        }

        if (override.status !== "pending") {
            throw httpError(409, `This request has already been ${override.status} and cannot be resolved.`);
        }

        const role = req.user.permissionRole;
        if (role === "advisor" && override.advisor && !override.advisor.equals(req.user._id)) {
            throw httpError(403, "You do not have permission to resolve this override.");
        }

        // ── Rejection ──
        if (action === "reject") {
            override.status = "rejected";
            override.resolvedBy = req.user._id;
            override.resolvedAt = new Date();
            override.responseNote = typeof responseNote === "string" ? responseNote.trim() || null : null;
            await override.save();

            // Notify student
            const student = await User.findById(override.student).select("fullName email");
            if (student) {
                const courseLabel = override.course ? override.course.canonicalCode : "a course";
                await notifyUser(student, {
                    type: "override_request_rejected",
                    title: "Course exception rejected",
                    message: `Your exception request for ${courseLabel} was rejected.${override.responseNote ? ` Note: ${override.responseNote}` : ""}`,
                });
            }

            return res.json({ message: "Course exception rejected.", override });
        }

        // ── Approval ──
        // A course exception names no session (2026-11-27). Approving it records the advisor's
        // decision; the advisor then places the course in the student's draft as usual. Previously
        // this branch refused every such approval, so the dashboard's Approve could only fail.
        if (!override.offering || !override.currentSlot) {
            override.status = "approved";
            override.resolvedBy = req.user._id;
            override.resolvedAt = new Date();
            override.responseNote = typeof responseNote === "string" ? responseNote.trim() || null : null;
            await override.save();
            const student = await User.findById(override.student).select("fullName email");
            let outcomeMessage = "";
            if (student) {
                const courseLabel = override.course ? override.course.canonicalCode : "a course";
                const notifyResult = await notifyUser(student, {
                    type: "override_request_approved",
                    title: "Course exception approved",
                    message: `Your exception request for ${courseLabel} was approved. Your advisor will reflect it when preparing your schedule.${override.responseNote ? ` Note: ${override.responseNote}` : ""}`,
                });
                outcomeMessage = notifyResult?.outcomeMessage ?? "";
            }
            return res.json({ message: `Course exception approved.${outcomeMessage}`, override });
        }

        if (!replacementSlotId || !mongoose.isValidObjectId(replacementSlotId)) {
            throw validationError("replacementSlotId is required to approve a slot-change request.");
        }

        if (override.currentSlot.toString() === replacementSlotId) {
            throw validationError("The replacement slot cannot be the same as the current slot.");
        }

        const currentSlot = findSlotOnOffering(override.offering, override.currentSlot);
        const newSlot = groupRepresentative(override.offering, replacementSlotId);

        if (newSlot && currentSlot && newSlot._id.equals(groupRepresentative(override.offering, currentSlot)._id)) {
            throw validationError("The replacement slot cannot be in the same group as the current slot.");
        }
        if (!newSlot) {
            throw notFoundError("The selected replacement slot was not found on this offering.");
        }

        if (currentSlot && newSlot.type !== currentSlot.type) {
            throw validationError(`The replacement slot must be the same type (${currentSlot.type}) as the current slot.`);
        }

        // Atomic: increment new slot first (fails if full)
        const incResult = await incrementSlot(override.offering._id, newSlot._id);
        if (!incResult.ok) {
            if (incResult.reason === "full") {
                throw httpError(409, "The selected replacement slot is full.");
            }
            throw httpError(500, "Could not update slot capacity.");
        }

        // Decrement old slot
        if (currentSlot) {
            await decrementSlot(override.offering._id, currentSlot._id);
        }

        // Update student schedule entry to point to the new slot
        const slotField = `entries.$.${newSlot.type}Slot`;
        await StudentSchedule.updateOne(
            {
                student: override.student,
                academicTerm: override.academicTerm,
                "entries.offering": override.offering._id,
            },
            { $set: { [slotField]: newSlot._id } }
        );

        // Save the override
        override.status = "approved";
        override.replacementSlot = newSlot._id;
        override.resolvedBy = req.user._id;
        override.resolvedAt = new Date();
        override.responseNote = typeof responseNote === "string" ? responseNote.trim() || null : null;
        await override.save();

        // Notify student
        const student = await User.findById(override.student).select("fullName email");
        if (student) {
            const courseLabel = override.course ? override.course.canonicalCode : "a course";
            await notifyUser(student, {
                type: "slot_change_approved",
                title: "Slot-change request approved",
                message: `Your slot-change request for ${courseLabel} has been approved. Your ${newSlot.type} has been moved to Group ${newSlot.groupNumber} (${newSlot.day} ${newSlot.startTime}–${newSlot.endTime}, ${newSlot.room}).`,
            });
        }

        return res.json({ message: "Slot-change request approved. Slot swap completed.", override });
    } catch (error) {
        return next(error);
    }
}
