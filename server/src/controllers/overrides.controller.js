import mongoose from "mongoose";
import OverrideRequest from "../models/OverrideRequest.js";
import Course from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import User, { Student } from "../models/User.js";
import { notifyUser } from "../utils/notifyUser.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}
const validationError = (message) => httpError(400, message);
const notFoundError = (message) => httpError(404, message);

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

// ─── Req 41: Advising student views their own slot-change requests ───

export async function getMyOverrides(req, res, next) {
    try {
        const overrides = await OverrideRequest.find({ student: req.user._id })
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

// ─── Req 42: Advising student withdraws a pending request ────────────

export async function withdrawOverrideRequest(req, res, next) {
    try {
        const { id } = req.params;

        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError("Slot-change request not found.");
        }

        const override = await OverrideRequest.findById(id);

        if (!override) {
            throw notFoundError("Slot-change request not found.");
        }

        if (!override.student.equals(req.user._id)) {
            throw notFoundError("Slot-change request not found.");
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
                    type: "slot_change_withdrawn",
                    title: "Slot-change request withdrawn",
                    message: `${req.user.fullName} (${req.user.studentId}) withdrew their slot-change request for ${courseLabel}.`,
                });
                outcomeMessage = notifyResult.outcomeMessage;
            }
        }

        return res.json({ message: `Slot-change request withdrawn.${outcomeMessage}`, override });
    } catch (error) {
        return next(error);
    }
}

// ─── Submit (existing, kept for now — will be enhanced later) ────────

export async function submitOverrideRequest(req, res, next) {
    try {
        const { courseId, academicTermId, type, reason } = req.body;

        if (!courseId || !academicTermId || !type || !reason) {
            throw validationError("courseId, academicTermId, type, and reason are required.");
        }

        const student = await Student.findById(req.user._id);
        if (!student) {
            throw notFoundError("Student not found.");
        }

        if (!student.advisor) {
            throw validationError("You do not have an assigned advisor to review this request.");
        }

        const override = await OverrideRequest.create({
            student: student._id,
            course: courseId,
            academicTerm: academicTermId,
            type,
            reason,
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
                    type: "slot_change_submitted",
                    title: "New slot-change request",
                    message: `${student.fullName} (${student.studentId}) submitted a slot-change request for ${courseLabel}. Reason: ${reason}`,
                });
                outcomeMessage = notifyResult.outcomeMessage;
            }
        }

        res.status(201).json({ message: `Override request submitted successfully.${outcomeMessage}`, override });
    } catch (error) {
        next(error);
    }
}

// ─── Req 43-45: Advisor/Coordinator list, search, filter slot-change requests ─

export async function listOverrideRequests(req, res, next) {
    try {
        const role = req.user.permissionRole;
        const filter = {};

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

        // Req 45: type filter
        if (req.query.type) {
            const allowed = ["capacity", "prerequisite", "time_conflict"];
            if (!allowed.includes(req.query.type)) {
                throw validationError(`Invalid type. Allowed: ${allowed.join(", ")}`);
            }
            filter.type = req.query.type;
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
            type: override.type,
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

        const role = req.user.permissionRole;
        if (role === "advisor" && override.advisor && !override.advisor._id.equals(req.user._id)) {
            throw notFoundError("Slot-change request not found.");
        }

        const result = {
            _id: override._id,
            type: override.type,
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

        const role = req.user.permissionRole;
        if (role === "advisor" && override.advisor && !override.advisor.equals(req.user._id)) {
            throw notFoundError("Slot-change request not found.");
        }

        if (!override.offering) {
            return res.json({ currentSlot: null, alternatives: [], studentSlots: [] });
        }

        const currentSlot = findSlotOnOffering(override.offering, override.currentSlot);
        if (!currentSlot) {
            return res.json({ currentSlot: null, alternatives: [], studentSlots: [] });
        }

        // Find alternative slots of the same type on the same offering, excluding the current one
        const alternatives = override.offering.slots
            .filter((s) => s.type === currentSlot.type && !s._id.equals(currentSlot._id))
            .map((s) => slotSummary(s));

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
                    const slot = offeringDoc.slots.id(entry[field]);
                    if (!slot) continue;
                    // Skip the current slot being changed — it won't stay in the schedule
                    if (slot._id.equals(currentSlot._id)) continue;
                    studentSlots.push({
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
                .filter((ss) => ss.day === alt.day && timesOverlap(ss.startTime, ss.endTime, alt.startTime, alt.endTime))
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
        const overrides = await OverrideRequest.find({ advisor: req.user._id })
            .populate("student", "fullName studentId email")
            .populate("course", "canonicalCode title")
            .sort({ createdAt: -1 });

        res.status(200).json({ overrides });
    } catch (error) {
        next(error);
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
                    type: "slot_change_rejected",
                    title: "Slot-change request rejected",
                    message: `Your slot-change request for ${courseLabel} has been rejected.${override.responseNote ? ` Note: ${override.responseNote}` : ""}`,
                });
            }

            return res.json({ message: "Slot-change request rejected.", override });
        }

        // ── Approval ──
        if (!override.offering || !override.currentSlot) {
            throw validationError("This request does not reference a specific slot and cannot be approved with a slot swap.");
        }

        if (!replacementSlotId || !mongoose.isValidObjectId(replacementSlotId)) {
            throw validationError("replacementSlotId is required to approve a slot-change request.");
        }

        if (override.currentSlot.toString() === replacementSlotId) {
            throw validationError("The replacement slot cannot be the same as the current slot.");
        }

        const currentSlot = findSlotOnOffering(override.offering, override.currentSlot);
        const newSlot = findSlotOnOffering(override.offering, replacementSlotId);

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
