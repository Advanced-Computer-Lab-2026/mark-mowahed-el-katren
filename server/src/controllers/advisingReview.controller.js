import mongoose from "mongoose";
import ExtraHoursRequest, { UNRESOLVED_EXTRA_HOURS_STATUSES } from "../models/ExtraHoursRequest.js";
import MandatoryCourseRemovalRequest from "../models/MandatoryCourseRemovalRequest.js";
import OverrideRequest from "../models/OverrideRequest.js";
import ScheduleActivity from "../models/ScheduleActivity.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { hasBlockingIssues, validateAdvisingSchedule } from "../services/draftValidation.js";
import { STALE_SCHEDULE_MESSAGE } from "../services/sessionAssignment.js";
import { notifyUser } from "../utils/notifyUser.js";
import { editBlockedReason, findDraft, serializeDraft } from "./advisingSchedules.controller.js";

/**
 * Req 80 (Member 3): mark a completed, valid advising draft Ready for Student Review.
 *
 * Allowed only when the draft is editable (draft status, student active, before the term's
 * advising deadline), has at least one course, and Member 1's Req 79 validation finds no blocking
 * issue. Missing mandatory courses and missing or deleted lecture, tutorial and lab sessions are
 * blocking issues there, so "every required course and slot is assigned" is part of that check.
 *
 * The new status gives the advising student read-only access (Req 31 already shows
 * `ready_for_student_review` to the student, who has no write route) and is the status in which
 * pre-processing slot-change requests (Reqs 40-48) may be submitted. Editing is locked from here
 * on: `editBlockedReason` refuses any status but draft.
 */

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function readExpectedUpdatedAt(body) {
    const value = body?.expectedUpdatedAt;
    const time = typeof value === "string" ? new Date(value).getTime() : Number.NaN;
    if (Number.isNaN(time)) {
        throw httpError(400, "The draft's last saved time is missing. Reload the draft and try again.");
    }
    return new Date(time);
}

function termLabel(term) {
    return `${term.season} ${term.academicYear}`;
}

function transactionsUnavailable(error) {
    return error?.code === 20 || error?.codeName === "IllegalOperation"
        || /transaction numbers are only allowed|does not support transactions/i.test(error?.message ?? "");
}

function slotChangeVersionFilter(schedule) {
    const version = schedule.slotChangeVersion ?? 0;
    return version === 0
        ? { $or: [{ slotChangeVersion: 0 }, { slotChangeVersion: { $exists: false } }] }
        : { slotChangeVersion: version };
}

/**
 * Req 81: finalize a valid schedule after student review. All blocker checks,
 * the processed state, version bump and activity record share one transaction.
 */
export async function processSchedule(req, res, next) {
    const dbSession = await mongoose.startSession();
    try {
        const { scheduleId } = req.params;
        if (!mongoose.isValidObjectId(scheduleId)) throw httpError(404, "Schedule not found.");
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body);
        let student;
        let term;
        let processedVersion;

        await dbSession.withTransaction(async () => {
            const schedule = await StudentSchedule.findOne({ _id: scheduleId, scheduleType: "advising" })
                .populate("student")
                .populate("academicTerm")
                .session(dbSession);
            if (!schedule?.student || !schedule.academicTerm) throw httpError(404, "Schedule not found.");
            ({ student, academicTerm: term } = schedule);
            if (schedule.status !== "ready_for_student_review") {
                throw httpError(409, `Only a schedule ready for student review can be processed. This schedule is ${STATUS_PHRASES[schedule.status] ?? schedule.status}.`);
            }
            if (!student.isActive) throw httpError(409, "This student's account is deactivated, so the schedule can't be processed.");
            if (expectedUpdatedAt.getTime() !== schedule.updatedAt.getTime()) {
                throw httpError(409, "This schedule changed since you opened it. Reload it and try again.");
            }

            const pendingSlotChange = await OverrideRequest.exists({
                student: student._id,
                academicTerm: term._id,
                requestKind: "slot_change",
                status: "pending",
            }).session(dbSession);
            if (pendingSlotChange) throw httpError(409, "Resolve all pending slot-change requests before processing this schedule.");

            const pendingRemoval = await MandatoryCourseRemovalRequest.exists({
                student: student._id,
                academicTerm: term._id,
                status: "pending",
            }).session(dbSession);
            if (pendingRemoval) throw httpError(409, "A mandatory-course removal request is awaiting a Coordinator decision. Resolve it before processing this schedule.");

            const unresolvedExtraHours = await ExtraHoursRequest.exists({
                student: student._id,
                academicTerm: term._id,
                status: { $in: UNRESOLVED_EXTRA_HOURS_STATUSES },
            }).session(dbSession);
            if (unresolvedExtraHours) throw httpError(409, "Resolve the extra-hours approval and settlement choice before processing this schedule.");

            const validation = await validateAdvisingSchedule(schedule, { session: dbSession });
            if (hasBlockingIssues(validation)) {
                const count = validation.blockingCount;
                throw Object.assign(
                    httpError(409, `${count} ${count === 1 ? "issue blocks" : "issues block"} this schedule. Fix ${count === 1 ? "it" : "them"} before processing.`),
                    { issues: validation.issues.filter((item) => item.blocking) }
                );
            }

            const now = new Date();
            processedVersion = (schedule.processedVersion ?? 0) + 1;
            const processed = await StudentSchedule.updateOne(
                {
                    _id: schedule._id,
                    status: "ready_for_student_review",
                    updatedAt: schedule.updatedAt,
                    ...slotChangeVersionFilter(schedule),
                },
                {
                    $set: { status: "processed", processedVersion, updatedBy: req.user._id },
                    $inc: { slotChangeVersion: 1, __v: 1 },
                },
                { session: dbSession }
            );
            if (processed.modifiedCount !== 1) {
                throw httpError(409, "This schedule changed while it was being processed. Reload it and try again.");
            }

            await ScheduleActivity.create([{
                schedule: schedule._id,
                student: student._id,
                studentId: student.studentId ?? null,
                academicTerm: term._id,
                action: "processed",
                scheduleVersion: processedVersion,
                actor: req.user._id,
                actorName: req.user.fullName,
                actorEmail: req.user.email,
                actorRole: req.user.role,
                occurredAt: now,
            }], { session: dbSession });
        });

        const { outcomeMessage } = await notifyUser(student, {
            type: "advising_schedule_processed",
            title: "Your advising schedule is finalized",
            message: `Your advising schedule for ${termLabel(term)} has been processed. You can now view and download your final schedule.`,
            sender: req.user,
        });
        const saved = await findDraft(scheduleId);
        return res.status(200).json({
            message: `The advising schedule for ${student.fullName} is processed and available to the student.${outcomeMessage ?? ""}`,
            schedule: await serializeDraft(saved),
        });
    } catch (error) {
        if (transactionsUnavailable(error)) {
            return next(httpError(503, "Schedules can't be processed because the database doesn't support transactions. Nothing was changed. Contact the system administrator."));
        }
        return next(error);
    } finally {
        await dbSession.endSession();
    }
}

export async function markReadyForReview(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body);

        const blockedReason = editBlockedReason(schedule);
        if (blockedReason) {
            throw httpError(409, blockedReason);
        }
        if (expectedUpdatedAt.getTime() !== schedule.updatedAt.getTime()) {
            throw httpError(409, STALE_SCHEDULE_MESSAGE);
        }
        if (schedule.selectedCourses.length === 0 && !schedule.bachelorProject) {
            throw httpError(409, "Add the student's courses and assign their sessions before marking the schedule ready for review.");
        }

        const validation = await validateAdvisingSchedule(schedule);
        if (hasBlockingIssues(validation)) {
            const count = validation.blockingCount;
            return res.status(409).json({
                status: "error",
                message: `${count} ${count === 1 ? "issue blocks" : "issues block"} this schedule. Fix ${count === 1 ? "it" : "them"} before marking it ready for review.`,
                issues: validation.issues.filter((item) => item.blocking),
            });
        }

        // The status and updatedAt filter makes "still the draft that was validated" and the
        // write one step: a session or course change since then refuses this instead.
        const now = new Date();
        const updated = await StudentSchedule.findOneAndUpdate(
            { _id: schedule._id, status: "draft", updatedAt: schedule.updatedAt },
            {
                $set: {
                    status: "ready_for_student_review",
                    readyForReviewAt: now,
                    readyForReviewBy: req.user._id,
                    updatedBy: req.user._id,
                },
                $inc: { __v: 1 },
            },
            { new: true }
        );
        if (!updated) {
            throw httpError(409, STALE_SCHEDULE_MESSAGE);
        }

        // Sent after the change is saved; notifyUser never throws, so mail can't undo it.
        const term = schedule.academicTerm;
        const { outcomeMessage } = await notifyUser(schedule.student, {
            type: "advising_schedule_ready_for_review",
            title: "Your schedule is ready for review",
            message: `Your advising schedule for ${termLabel(term)} is ready for you to review. Open My schedule to see your courses and weekly sessions. It is read-only; if a session doesn't work for you, contact your advisor before the schedule is processed.`,
            sender: req.user,
        });

        const saved = await findDraft(updated._id);
        return res.status(200).json({
            message: `The schedule is ready for ${schedule.student.fullName} to review.${outcomeMessage ?? ""}`,
            schedule: await serializeDraft(saved),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 82: reopen a processed advising schedule                        */
/* ------------------------------------------------------------------ */

const MAX_REASON_LENGTH = 1000;

const STATUS_PHRASES = {
    draft: "still a draft",
    ready_for_student_review: "ready for student review, not processed",
};

function readReason(body) {
    const value = body?.reason;
    if (value !== undefined && value !== null && typeof value !== "string") {
        throw httpError(400, "The reason must be text.");
    }
    const reason = (value ?? "").trim();
    if (!reason) {
        throw httpError(400, "Give a reason for reopening the schedule.");
    }
    if (reason.length > MAX_REASON_LENGTH) {
        throw httpError(400, `The reason must be at most ${MAX_REASON_LENGTH} characters.`);
    }
    return reason;
}

function isTransactionUnavailable(error) {
    return error?.code === 20
        || error?.codeName === "IllegalOperation"
        || /transactions are not supported|Transaction numbers are only allowed/i.test(error?.message ?? "");
}

/**
 * Returns a processed advising schedule to draft, so it can be completed, validated and marked
 * Ready for Student Review again (Req 80). The student can't see a draft (Req 31), so this also
 * hides it from them. Assigned sessions and their seats are kept, so nothing is lost while it is
 * reworked. The schedule change and its ScheduleActivity entry are written in one transaction.
 *
 * Refused after the term's advising deadline: drafts can't be edited then (Req 74), so a reopened
 * schedule would be stuck. This is a team decision recorded in docs/architecture.md.
 */
export async function reopenSchedule(req, res, next) {
    const dbSession = await mongoose.startSession();
    try {
        const { scheduleId } = req.params;
        if (!mongoose.isValidObjectId(scheduleId)) {
            throw httpError(404, "Schedule not found.");
        }
        const reason = readReason(req.body);
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body);

        let student;
        let term;
        await dbSession.withTransaction(async () => {
            const schedule = await StudentSchedule.findOne({ _id: scheduleId, scheduleType: "advising" })
                .populate("student")
                .populate("academicTerm")
                .session(dbSession);
            if (!schedule || !schedule.student || !schedule.academicTerm) {
                throw httpError(404, "Schedule not found.");
            }
            ({ student, academicTerm: term } = schedule);

            if (schedule.status !== "processed") {
                throw httpError(409, `Only a processed schedule can be reopened. This schedule is ${STATUS_PHRASES[schedule.status] ?? schedule.status}.`);
            }
            if (!student.isActive) {
                throw httpError(409, "This student's account is deactivated, so the schedule can't be reopened.");
            }
            if (Date.now() > new Date(term.advisingDeadline).getTime()) {
                throw httpError(409, `The advising deadline for ${termLabel(term)} has passed, so a reopened schedule couldn't be edited. It stays processed.`);
            }
            if (expectedUpdatedAt.getTime() !== schedule.updatedAt.getTime()) {
                throw httpError(409, "This schedule changed since you opened it. Reload it and try again.");
            }

            const now = new Date();
            // Filtered on the state just read, so two reopenings at once can't both succeed.
            const reopened = await StudentSchedule.updateOne(
                { _id: schedule._id, status: "processed", updatedAt: schedule.updatedAt },
                {
                    $set: {
                        status: "draft",
                        readyForReviewAt: null,
                        readyForReviewBy: null,
                        reopenedAt: now,
                        reopenedBy: req.user._id,
                        reopenReason: reason,
                        updatedBy: req.user._id,
                    },
                    $inc: { __v: 1 },
                },
                { session: dbSession }
            );
            if (reopened.modifiedCount !== 1) {
                throw httpError(409, "This schedule changed since you opened it. Reload it and try again.");
            }

            await ScheduleActivity.create([{
                schedule: schedule._id,
                student: student._id,
                studentId: student.studentId ?? null,
                academicTerm: term._id,
                action: "reopened",
                // A schedule processed before Req 81 counted versions is treated as version 1.
                scheduleVersion: Math.max(1, schedule.processedVersion ?? 0),
                actor: req.user._id,
                actorName: req.user.fullName,
                actorEmail: req.user.email,
                actorRole: req.user.role,
                reason,
                occurredAt: now,
            }], { session: dbSession });
        });

        // After the commit; notifyUser never throws, so mail can't undo the reopening.
        const { outcomeMessage } = await notifyUser(student, {
            type: "advising_schedule_reopened",
            title: "Your schedule was reopened",
            message: `Your advising schedule for ${termLabel(term)} was reopened for changes. It is hidden until it is ready for you to review again, and you'll be notified then.`,
            sender: req.user,
        });

        const saved = await findDraft(scheduleId);
        return res.status(200).json({
            message: `The schedule is a draft again and hidden from ${student.fullName} until it's ready for review.${outcomeMessage ?? ""}`,
            schedule: await serializeDraft(saved),
        });
    } catch (error) {
        if (isTransactionUnavailable(error)) {
            return next(httpError(503, "Schedules can't be reopened because the database doesn't support transactions. Nothing was changed. Contact the system administrator."));
        }
        return next(error);
    } finally {
        await dbSession.endSession();
    }
}
