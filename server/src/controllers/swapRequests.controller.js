import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import SwapRequest from "../models/SwapRequest.js";
import { Student } from "../models/User.js";
import { evaluateSwapWatchesForRequest } from "../services/swapWatchMatching.js";
import { buildSessions, courseCodeSet, sameCourseSet } from "../utils/schedule.js";
import { notifyUser } from "../utils/notifyUser.js";
import {
    effectiveSwapStatus,
    isSwapDeadlinePassed,
    serializeSwapRequest,
    swapRequestConflictMessage,
} from "../utils/swapRequests.js";

/**
 * Whole-schedule swap requests. The agreed contract is in docs/swap-request-contract.md and
 * summarised in docs/architecture.md.
 *
 * Req 35 (submit) and Req 37 (complete) are Member 4's. Reqs 38, 39 (Member 1) and Req 36
 * (Member 5) add their own sections below, in requirement order.
 */

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}
const validationError = (message) => httpError(400, message);
const notFoundError = (message) => httpError(404, message);
const conflictError = (message) => httpError(409, message);

function termLabel(term) {
    return [term?.season, term?.academicYear].filter(Boolean).join(" ");
}

// `course` is needed for canonicalCode and title; `slots` and `isPublished` come with the
// offering by default. Instructors are not populated here, unlike Req 34, because no swap
// rule or snapshot reads them.
const ENTRY_POPULATE = { path: "entries.offering", populate: { path: "course" } };

/** The entry shape a StudentSchedule stores: slot ids only, never a populated offering. */
const toEntry = (entry) => ({
    offering: entry.offering?._id ?? entry.offering,
    lectureSlot: entry.lectureSlot,
    tutorialSlot: entry.tutorialSlot,
    labSlot: entry.labSlot,
});

/** A group as it was when the request was made. Display only; never used to decide anything. */
export const toGroupSnapshot = (group) => ({
    scheduleGroup: group._id,
    groupNumber: group.groupNumber,
    major: group.major ?? null,
    semester: group.semester,
});

/**
 * One session of the requester's schedule, for display in Reqs 36 and 38. Offering and slot
 * ids are dropped on purpose: nothing may decide with this copy, so there is nothing here to
 * decide with.
 */
const toSessionSnapshot = (session) => ({
    courseCode: session.courseCode,
    courseName: session.courseName,
    type: session.type,
    groupNumber: session.groupNumber,
    day: session.day,
    startTime: session.startTime,
    endTime: session.endTime,
    room: session.room,
    isBiweekly: session.isBiweekly,
});

/**
 * The viewer's own schedule, enforcing the same visibility rule as Req 31: a normal student
 * may only see a processed schedule, so anything else is "nothing to show" rather than a
 * refusal that would reveal a hidden draft.
 */
export async function loadOwnStandardSchedule(viewer, academicTermId) {
    const filter = { student: viewer._id };
    if (academicTermId !== undefined && academicTermId !== null) {
        if (!mongoose.isValidObjectId(academicTermId)) {
            throw validationError("academicTermId is not a valid id.");
        }
        filter.academicTerm = academicTermId;
    }

    const schedule = await StudentSchedule.findOne(filter)
        .sort({ createdAt: -1 })
        .populate(ENTRY_POPULATE)
        .populate("academicTerm");

    if (!schedule || schedule.status !== "processed") {
        throw notFoundError("No schedule is available for you yet.");
    }
    if (schedule.scheduleType !== "standard" || !schedule.scheduleGroup) {
        throw validationError("Whole-schedule swaps are only available for standard schedules.");
    }
    return schedule;
}

/**
 * The published groups this schedule could swap into.
 *
 * This repeats the rule Req 34's getMySwapOptions applies in schedules.controller.js rather
 * than sharing it, a deliberate decision recorded in architecture.md: this slice does not
 * touch Req 34's merged handler. Both copies must stay in step, and Member 5's Req 36 applies
 * the same rule from the other direction.
 */
export async function findSwapEligibleGroups(schedule) {
    const myCodes = courseCodeSet(schedule.entries);

    const candidates = await ScheduleGroup.find({
        academicTerm: schedule.academicTerm._id,
        status: "published",
        _id: { $ne: schedule.scheduleGroup },
    }).populate(ENTRY_POPULATE);

    return candidates
        .filter((group) => group.entries.every((entry) => entry.offering?.isPublished))
        .filter((group) => sameCourseSet(courseCodeSet(group.entries), myCodes));
}

/** Names the groups that are no longer available, falling back to a sentence that names none. */
async function unavailableGroupsMessage(missingIds) {
    const generic = "One of the groups you chose is not available for a swap. Reload your schedule and choose again.";
    const groups = await ScheduleGroup.find({ _id: { $in: missingIds } }).select("groupNumber");
    if (groups.length !== missingIds.length) {
        return generic;
    }

    const numbers = groups.map((group) => group.groupNumber).sort();
    if (numbers.length === 0) {
        return generic;
    }
    const subject = numbers.length === 1
        ? `Group ${numbers[0]} is`
        : `Groups ${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]} are`;
    return `${subject} not available for a swap. Reload your schedule and choose again.`;
}

/* ------------------------------------------------------------------ */
/* Req 35: submit a whole-schedule swap request                        */
/* ------------------------------------------------------------------ */

export async function submitSwapRequest(req, res, next) {
    try {
        const chosen = req.body?.desiredGroupIds;
        if (!Array.isArray(chosen) || chosen.length === 0) {
            throw validationError("Choose at least one group you would like to move into.");
        }
        const wanted = chosen.map((id) => (typeof id === "string" ? id.trim() : id));
        if (wanted.some((id) => typeof id !== "string" || !mongoose.isValidObjectId(id))) {
            throw validationError("One of the groups you chose is not valid. Reload your schedule and choose again.");
        }
        if (new Set(wanted).size !== wanted.length) {
            throw validationError("The same group was chosen more than once.");
        }

        // The current group and schedule come from the processed record, never from the body.
        const schedule = await loadOwnStandardSchedule(req.user, req.body?.academicTermId);
        const term = schedule.academicTerm;

        if (isSwapDeadlinePassed(term)) {
            throw conflictError(
                `The swap deadline for ${termLabel(term)} has passed, so swap requests can no longer be submitted.`
            );
        }

        const currentGroup = await ScheduleGroup.findById(schedule.scheduleGroup).select("groupNumber major semester");
        if (!currentGroup) {
            throw conflictError("Your current schedule group is no longer available. Ask your coordinator to check your schedule.");
        }

        // Checked here for a readable refusal; the partial unique index below is what actually
        // makes "only one active request" hold when two submissions arrive at once.
        const existing = await SwapRequest.findOne({
            requester: req.user._id,
            academicTerm: term._id,
            status: "open",
        });
        if (existing) {
            throw conflictError("You already have an open swap request. Withdraw it before submitting another.");
        }

        const eligible = await findSwapEligibleGroups(schedule);
        const byId = new Map(eligible.map((group) => [String(group._id), group]));
        const missing = wanted.filter((id) => !byId.has(id));
        if (missing.length > 0) {
            throw conflictError(await unavailableGroupsMessage(missing));
        }

        let created;
        try {
            created = await SwapRequest.create({
                requester: req.user._id,
                academicTerm: term._id,
                requesterSchedule: schedule._id,
                currentGroup: toGroupSnapshot(currentGroup),
                courseCodes: courseCodeSet(schedule.entries),
                currentSessions: buildSessions(schedule.entries).map(toSessionSnapshot),
                desiredGroups: wanted.map((id) => toGroupSnapshot(byId.get(id))),
            });
        } catch (error) {
            if (error.code === 11000) {
                throw conflictError("You already have an open swap request. Withdraw it before submitting another.");
            }
            throw error;
        }

        const requestedGroups = created.desiredGroups.map((group) => group.groupNumber).join(", ");
        // The request is already durable. Watch alerts are best-effort and must never turn a
        // successful submission into an error response; a retry would only hit the one-open-
        // request guard. The matching service revalidates both live schedules and deduplicates
        // every recipient/request pair before sending anything.
        const [notice] = await Promise.all([
            notifyUser(req.user, {
                type: "swap_open",
                title: "Your schedule swap request is open",
                message: `Your whole-schedule swap request for ${termLabel(term)} is open. You asked to move from group ${currentGroup.groupNumber} into ${requestedGroups}. A student in one of those groups can review your anonymous schedule and complete the swap. You can withdraw the request from Swap requests while it is open.`,
            }),
            evaluateSwapWatchesForRequest(created).catch((error) => {
                console.error(`[swap-watch] matching failed for request ${created._id}:`, error.message);
                return null;
            }),
        ]);

        return res.status(201).json({
            message: "Your swap request was submitted.",
            notificationWarning: !notice.notificationCreated || !notice.emailSent,
            request: serializeSwapRequest(created, term, { viewer: req.user }),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 37: complete an eligible open swap request                      */
/* ------------------------------------------------------------------ */

/** True when this MongoDB deployment cannot run transactions (no replica set). */
function transactionsUnavailable(error) {
    return (
        error.code === 20
        || error.codeName === "IllegalOperation"
        || /Transaction numbers are only allowed|transactions are not supported/i.test(error.message)
    );
}

export async function completeSwapRequest(req, res, next) {
    const session = await mongoose.startSession();
    let outcome;
    try {
        await session.withTransaction(async () => {
            const { id } = req.params;
            // A malformed id and an unknown id answer alike, so no student can discover
            // another student's requests by probing (the rule agreed for Req 39).
            if (!mongoose.isValidObjectId(id)) {
                throw notFoundError("This swap request is no longer available.");
            }
            const request = await SwapRequest.findById(id).session(session);
            if (!request) {
                throw notFoundError("This swap request is no longer available.");
            }
            if (request.requester.equals(req.user._id)) {
                throw validationError("You cannot complete your own swap request.");
            }

            const term = await AcademicTerm.findById(request.academicTerm).session(session);
            const conflict = swapRequestConflictMessage(effectiveSwapStatus(request, term));
            if (conflict) {
                throw conflictError(conflict);
            }

            // --- revalidate both sides against live data, never against the snapshots ---

            const mine = await StudentSchedule.findOne({ student: req.user._id, academicTerm: request.academicTerm })
                .populate(ENTRY_POPULATE)
                .session(session);
            if (!mine || mine.status !== "processed") {
                throw notFoundError("No schedule is available for you yet.");
            }
            if (mine.scheduleType !== "standard" || !mine.scheduleGroup) {
                throw validationError("Whole-schedule swaps are only available for standard schedules.");
            }

            const wanted = request.desiredGroups.some((group) => group.scheduleGroup.equals(mine.scheduleGroup));
            if (!wanted) {
                throw conflictError("Your group is not one of the groups this student asked for, so this swap is no longer available.");
            }

            const theirs = await StudentSchedule.findOne({ student: request.requester, academicTerm: request.academicTerm })
                .populate(ENTRY_POPULATE)
                .session(session);
            if (!theirs || theirs.status !== "processed" || theirs.scheduleType !== "standard" || !theirs.scheduleGroup) {
                throw conflictError("The other student's schedule is no longer ready for a swap.");
            }

            // Req 30 lets a coordinator reassign a normal student at any time, which leaves the
            // request's currentGroup snapshot describing a group the requester has left.
            if (!theirs.scheduleGroup.equals(request.currentGroup.scheduleGroup)) {
                throw conflictError("This swap request is out of date because the other student's group changed. It can no longer be completed.");
            }

            if (!sameCourseSet(courseCodeSet(mine.entries), courseCodeSet(theirs.entries))) {
                throw conflictError("Your courses and this student's courses are no longer exactly the same, so the schedules cannot be swapped.");
            }

            // Entries are exchanged wholesale, so an entry owned by an extra-hours request would
            // carry its financial provenance to the wrong student. Normal students never have
            // one, so this refuses rather than silently dropping the link.
            if (mine.entries.some((entry) => entry.extraHoursRequest) || theirs.entries.some((entry) => entry.extraHoursRequest)) {
                throw conflictError("One of these schedules contains extra-hours courses, so it cannot be swapped as a whole.");
            }

            const groups = await ScheduleGroup.find({ _id: { $in: [mine.scheduleGroup, theirs.scheduleGroup] } })
                .select("groupNumber major semester status")
                .session(session);
            const myGroup = groups.find((group) => group._id.equals(mine.scheduleGroup));
            const theirGroup = groups.find((group) => group._id.equals(theirs.scheduleGroup));
            if (!myGroup || !theirGroup || myGroup.status !== "published" || theirGroup.status !== "published") {
                throw conflictError("One of the two groups is no longer published, so this swap can no longer be completed.");
            }

            const now = new Date();

            // 1. Claim the request before anything moves, so only the first valid completion can
            //    proceed. Two at once make one of them a write conflict; withTransaction retries,
            //    the retry reads "completed", and the loser gets the 409 below.
            const claimed = await SwapRequest.updateOne(
                { _id: request._id, status: "open" },
                {
                    $set: {
                        status: "completed",
                        completedBy: req.user._id,
                        completedAt: now,
                        completedIntoGroup: { scheduleGroup: myGroup._id, groupNumber: myGroup.groupNumber },
                    },
                },
                { session }
            );
            if (claimed.modifiedCount !== 1) {
                throw conflictError("This swap request was already completed.");
            }

            // 2. Exchange the two schedules wholesale. Every slot keeps exactly one occupant, so
            //    no assignedCount changes and neither student's subjects can change. Each update
            //    is filtered on the state just read, so a concurrent write loses instead of
            //    producing half a swap.
            const myEntries = mine.entries.map(toEntry);
            const theirEntries = theirs.entries.map(toEntry);

            const movedMine = await StudentSchedule.updateOne(
                { _id: mine._id, status: "processed", scheduleGroup: mine.scheduleGroup, __v: mine.__v },
                {
                    $set: {
                        entries: theirEntries,
                        scheduleGroup: theirs.scheduleGroup,
                        assignedBy: req.user._id,
                        assignedAt: now,
                    },
                    $inc: { __v: 1 },
                },
                { session }
            );
            if (movedMine.modifiedCount !== 1) {
                throw conflictError("Your schedule changed. Reload the page and try again.");
            }

            const movedTheirs = await StudentSchedule.updateOne(
                { _id: theirs._id, status: "processed", scheduleGroup: theirs.scheduleGroup, __v: theirs.__v },
                {
                    $set: {
                        entries: myEntries,
                        scheduleGroup: mine.scheduleGroup,
                        assignedBy: req.user._id,
                        assignedAt: now,
                    },
                    $inc: { __v: 1 },
                },
                { session }
            );
            if (movedTheirs.modifiedCount !== 1) {
                throw conflictError("The other student's schedule changed, so the swap was not applied. Reload the page and try again.");
            }

            // 3. The completer's own open request, if any, can never be fulfilled now that their
            //    group has changed, so it closes here rather than advertising an impossible swap.
            //    Matching nothing is the normal case.
            await SwapRequest.updateOne(
                { requester: req.user._id, academicTerm: request.academicTerm, status: "open" },
                { $set: { status: "withdrawn", withdrawnAt: now, withdrawnReason: "completed_other_swap" } },
                { session }
            );

            outcome = {
                requestId: request._id,
                requesterId: request.requester,
                termId: request.academicTerm,
                requesterMovedInto: myGroup.groupNumber,
                completerMovedInto: theirGroup.groupNumber,
            };
        }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    } catch (error) {
        await session.endSession();
        if (transactionsUnavailable(error)) {
            return next(httpError(503, "Swaps are temporarily unavailable. Neither schedule was changed. Contact the system administrator to enable schedule swapping."));
        }
        if (["VersionError", "DocumentNotFoundError"].includes(error.name)) {
            return next(conflictError("One of the schedules changed during the swap. Reload the page and try again."));
        }
        return next(error);
    }
    await session.endSession();

    try {
        const [term, request, requester] = await Promise.all([
            AcademicTerm.findById(outcome.termId),
            SwapRequest.findById(outcome.requestId),
            Student.findById(outcome.requesterId).select("fullName email"),
        ]);

        // Sent after the swap is committed, and worded so neither student learns who the other
        // is. notifyUser never throws, so a mail failure cannot undo a completed swap.
        const completionNotices = await Promise.all([
            requester ? notifyUser(requester, {
                type: "swap_completed",
                title: "Your swap request was completed",
                message: `Your whole-schedule swap request for ${termLabel(term)} was completed. You are now in group ${outcome.requesterMovedInto}. Open My schedule to see your new weekly schedule.`,
            }) : Promise.resolve(null),
            notifyUser(req.user, {
                type: "swap_completed",
                title: "Your schedule swap is complete",
                message: `You completed a whole-schedule swap request for ${termLabel(term)}. You are now in group ${outcome.completerMovedInto}. Open My schedule to see your new weekly schedule.`,
            }),
        ]);

        return res.json({
            message: `The swap is complete. You are now in group ${outcome.completerMovedInto}.`,
            notificationWarning: completionNotices.some((notice) => notice
                && (!notice.notificationCreated || !notice.emailSent)),
            request: serializeSwapRequest(request, term, { viewer: req.user }),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 38: view my swap requests                                       */
/* ------------------------------------------------------------------ */

// The term is loaded with each request so the status can report "expired" and the list can
// name the term. Only display fields are selected.
export const TERM_POPULATE = { path: "academicTerm", select: "season academicYear swapDeadline" };

/**
 * Open requests the signed-in normal student can complete (Req 36).
 * The query narrows candidates by term and desired group; live schedule and group checks
 * below mirror the guards in completeSwapRequest so stale requests are not advertised.
 */
/**
 * The candidates the viewer could complete right now, judged against live data (Req 36).
 *
 * `schedule` is the viewer's own processed standard schedule with populated entries; each
 * candidate must already be an open request in that schedule's term naming the viewer's
 * group. Shared by Req 36's list and the swap-alert destination (Sprint 3, Member 7), so an
 * alert can never call a request completable when the list would not.
 */
export async function filterEligibleSwapRequests(schedule, candidates) {
    const term = schedule.academicTerm;
    const viewerGroupId = String(schedule.scheduleGroup);

    const actionableCandidates = candidates.filter((request) => effectiveSwapStatus(request, term) === "open");
    if (actionableCandidates.length === 0) {
        return [];
    }

    const requesterIds = [...new Set(actionableCandidates.map((request) => String(request.requester)))];
    const liveSchedules = await StudentSchedule.find({
        student: { $in: requesterIds },
        academicTerm: term._id,
        scheduleType: "standard",
        status: "processed",
    }).populate(ENTRY_POPULATE);
    const schedulesByStudent = new Map(liveSchedules.map((item) => [String(item.student), item]));

    const groupIds = [...new Set([
        viewerGroupId,
        ...actionableCandidates.map((request) => String(request.currentGroup.scheduleGroup)),
    ])];
    const groups = await ScheduleGroup.find({ _id: { $in: groupIds } }).select("status");
    const groupsById = new Map(groups.map((group) => [String(group._id), group]));
    if (groupsById.get(viewerGroupId)?.status !== "published") {
        return [];
    }

    const viewerCourseCodes = courseCodeSet(schedule.entries);
    return actionableCandidates.filter((request) => {
        const requesterId = String(request.requester);
        const requesterSchedule = schedulesByStudent.get(requesterId);
        const requesterGroupId = String(request.currentGroup.scheduleGroup);
        const liveRequesterScheduleId = String(requesterSchedule?._id ?? "");
        const submittedScheduleId = String(request.requesterSchedule);

        return requesterSchedule
            && liveRequesterScheduleId === submittedScheduleId
            && requesterSchedule.scheduleGroup
            && String(requesterSchedule.scheduleGroup) === requesterGroupId
            && groupsById.get(requesterGroupId)?.status === "published"
            && sameCourseSet(courseCodeSet(requesterSchedule.entries), viewerCourseCodes)
            && !requesterSchedule.entries.some((entry) => entry.extraHoursRequest)
            && !schedule.entries.some((entry) => entry.extraHoursRequest);
    });
}

export async function getEligibleSwapRequests(req, res, next) {
    try {
        const schedule = await loadOwnStandardSchedule(req.user, req.query.academicTermId);
        const term = schedule.academicTerm;

        const candidates = await SwapRequest.find({
            requester: { $ne: req.user._id },
            academicTerm: term._id,
            status: "open",
            "desiredGroups.scheduleGroup": schedule.scheduleGroup,
        })
            .sort({ createdAt: -1, _id: -1 })
            .populate(TERM_POPULATE);

        const eligible = await filterEligibleSwapRequests(schedule, candidates);

        return res.json({
            requests: eligible.map((request) => serializeSwapRequest(request, request.academicTerm, { viewer: req.user })),
        });
    } catch (error) {
        return next(error);
    }
}

/**
 * The signed-in student's own requests, from every term, newest first, and the requests they
 * completed for other students. Neither list names the other student: serializeSwapRequest
 * never emits requester or completedBy.
 */
export async function getMySwapRequests(req, res, next) {
    try {
        const [submitted, completed] = await Promise.all([
            SwapRequest.find({ requester: req.user._id })
                .sort({ createdAt: -1 })
                .populate(TERM_POPULATE),
            SwapRequest.find({ completedBy: req.user._id, status: "completed" })
                .sort({ completedAt: -1 })
                .populate(TERM_POPULATE),
        ]);

        const serialize = (request) => serializeSwapRequest(request, request.academicTerm, { viewer: req.user });
        return res.json({
            requests: submitted.map(serialize),
            completedByMe: completed.map(serialize),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 39: withdraw my own open swap request                           */
/* ------------------------------------------------------------------ */

export async function withdrawSwapRequest(req, res, next) {
    try {
        const { id } = req.params;
        // Another student's request answers exactly like an unknown one, so no student can
        // discover someone else's requests by probing.
        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError("This swap request is no longer available.");
        }
        const request = await SwapRequest.findOne({ _id: id, requester: req.user._id }).populate(TERM_POPULATE);
        if (!request) {
            throw notFoundError("This swap request is no longer available.");
        }

        const conflict = swapRequestConflictMessage(effectiveSwapStatus(request, request.academicTerm));
        if (conflict) {
            throw conflictError(conflict);
        }

        // One conditional update, so a withdrawal racing a completion (Req 37) leaves exactly
        // one winner. The loser re-reads the request and gets that request's own 409.
        const now = new Date();
        const withdrawn = await SwapRequest.findOneAndUpdate(
            { _id: request._id, requester: req.user._id, status: "open" },
            { $set: { status: "withdrawn", withdrawnAt: now, withdrawnReason: "student" } },
            { new: true }
        ).populate(TERM_POPULATE);
        if (!withdrawn) {
            const latest = await SwapRequest.findById(request._id).populate(TERM_POPULATE);
            throw conflictError(
                swapRequestConflictMessage(effectiveSwapStatus(latest, latest?.academicTerm))
                ?? "This swap request can no longer be withdrawn. Reload the page to see its status."
            );
        }

        return res.json({
            message: "Your swap request was withdrawn.",
            request: serializeSwapRequest(withdrawn, withdrawn.academicTerm, { viewer: req.user }),
        });
    } catch (error) {
        return next(error);
    }
}
