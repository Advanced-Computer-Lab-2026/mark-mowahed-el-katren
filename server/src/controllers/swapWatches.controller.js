import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import SwapRequest from "../models/SwapRequest.js";
import SwapWatch from "../models/SwapWatch.js";
import {
    SWAP_WATCH_MATCH_NOTIFICATION_TYPE,
    SWAP_WATCH_MATCH_RESOURCE,
    evaluateSwapWatchForOpenRequests,
} from "../services/swapWatchMatching.js";
import { courseCodeSet, sameCourseSet } from "../utils/schedule.js";
import { effectiveSwapStatus, isSwapDeadlinePassed, serializeSwapRequest } from "../utils/swapRequests.js";
import {
    TERM_POPULATE,
    filterEligibleSwapRequests,
    findSwapEligibleGroups,
    loadOwnStandardSchedule,
    toGroupSnapshot,
} from "./swapRequests.controller.js";

/**
 * Personalized swap availability alerts (Sprint 3, Member 7): the student-facing controls for
 * Member 4's SwapWatch model and matching service, and the destination an alert opens.
 *
 * The contract is in docs/architecture.md. Every watch belongs to the signed-in normal
 * student; another student's watch answers exactly like an unknown one. Groups, schedule and
 * courses are always taken from the live processed schedule, never from the request body.
 */

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}
const validationError = (message) => httpError(400, message);
const notFoundError = (message) => httpError(404, message);
const conflictError = (message) => httpError(409, message);

const WATCH_NOT_FOUND = "This swap alert is no longer available.";
const REQUEST_NOT_FOUND = "This swap request is no longer available.";
const LIST_LIMIT = 20;

function termLabel(term) {
    return [term?.season, term?.academicYear].filter(Boolean).join(" ");
}

function hasExtraHoursEntries(schedule) {
    return schedule?.entries?.some((entry) => entry.extraHoursRequest) ?? false;
}

/** The desired group ids from the body, validated the same way Req 35 validates a request. */
function readDesiredGroupIds(body) {
    const chosen = body?.desiredGroupIds;
    if (!Array.isArray(chosen) || chosen.length === 0) {
        throw validationError("Choose at least one group to watch for.");
    }
    const wanted = chosen.map((value) => (typeof value === "string" ? value.trim() : value));
    if (wanted.some((value) => typeof value !== "string" || !mongoose.isValidObjectId(value))) {
        throw validationError("One of the groups you chose is not valid. Reload your schedule and choose again.");
    }
    if (new Set(wanted).size !== wanted.length) {
        throw validationError("The same group was chosen more than once.");
    }
    return wanted;
}

/**
 * Everything a watch stores, rebuilt from the live schedule. The desired groups must be
 * published groups with exactly the student's courses (the Req 34/35 rule), so a watch can
 * only ever describe a swap that could really be requested.
 */
async function buildWatchFields(schedule, wanted) {
    const term = schedule.academicTerm;
    if (isSwapDeadlinePassed(term)) {
        throw conflictError(
            `The swap deadline for ${termLabel(term)} has passed, so swap alerts can no longer be saved.`
        );
    }
    if (hasExtraHoursEntries(schedule)) {
        throw conflictError("Your schedule contains extra-hours courses, so it cannot be swapped as a whole.");
    }

    const currentGroup = await ScheduleGroup.findById(schedule.scheduleGroup).select("groupNumber major semester");
    if (!currentGroup) {
        throw conflictError("Your current schedule group is no longer available. Ask your coordinator to check your schedule.");
    }

    const eligible = await findSwapEligibleGroups(schedule);
    if (eligible.length === 0) {
        throw conflictError("No other group this term has exactly the same courses as your schedule, so there is nothing to watch for.");
    }
    const byId = new Map(eligible.map((group) => [String(group._id), group]));
    if (wanted.some((value) => !byId.has(value))) {
        throw conflictError("One of the groups you chose can no longer be swapped into. Reload the list and choose again.");
    }

    return {
        academicTerm: term._id,
        watcherSchedule: schedule._id,
        currentGroup: toGroupSnapshot(currentGroup),
        desiredGroups: wanted.map((value) => toGroupSnapshot(byId.get(value))),
        courseCodes: courseCodeSet(schedule.entries),
    };
}

/**
 * The status a student sees. Only "watching" can produce alerts:
 * - "expired": the term's swap deadline passed;
 * - "needs_update": the live schedule is no longer the one the watch describes (a coordinator
 *   reassigned the student, or the courses changed), so matching would silently skip it.
 */
function watchState(watch, liveSchedule) {
    if (watch.status !== "active") return "cancelled";
    if (isSwapDeadlinePassed(watch.academicTerm)) return "expired";
    const current = liveSchedule
        && liveSchedule.status === "processed"
        && liveSchedule.scheduleType === "standard"
        && String(liveSchedule._id) === String(watch.watcherSchedule)
        && String(liveSchedule.scheduleGroup) === String(watch.currentGroup?.scheduleGroup)
        && sameCourseSet(courseCodeSet(liveSchedule.entries), watch.courseCodes);
    return current ? "watching" : "needs_update";
}

function serializeWatch(watch, liveSchedule) {
    const state = watchState(watch, liveSchedule);
    const term = watch.academicTerm;
    return {
        _id: watch._id,
        status: state,
        academicTerm: term?._id ? { _id: term._id, season: term.season, academicYear: term.academicYear } : term,
        swapDeadline: term?.swapDeadline ?? null,
        currentGroup: watch.currentGroup,
        desiredGroups: watch.desiredGroups,
        courseCodes: watch.courseCodes,
        createdAt: watch.createdAt,
        updatedAt: watch.updatedAt,
        cancelledAt: watch.cancelledAt,
        canEdit: state === "watching" || state === "needs_update",
        canCancel: watch.status === "active",
    };
}

/** The student's latest schedule per term, the same record loadOwnStandardSchedule would read. */
async function liveSchedulesByTerm(studentId, termIds) {
    if (termIds.length === 0) return new Map();
    const schedules = await StudentSchedule.find({ student: studentId, academicTerm: { $in: termIds } })
        .sort({ createdAt: -1 })
        .populate({ path: "entries.offering", populate: { path: "course" } });
    const byTerm = new Map();
    for (const schedule of schedules) {
        const key = String(schedule.academicTerm);
        if (!byTerm.has(key)) byTerm.set(key, schedule);
    }
    return byTerm;
}

async function serializeOne(watch, studentId) {
    await watch.populate(TERM_POPULATE);
    const termId = watch.academicTerm?._id ?? watch.academicTerm;
    const schedules = await liveSchedulesByTerm(studentId, [termId]);
    return serializeWatch(watch, schedules.get(String(termId)));
}

/**
 * Member 4's watch-driven evaluation: already-open requests are alerted once. A failure is
 * logged and never turns the saved watch into an error response.
 */
async function evaluateQuietly(watch) {
    try {
        return await evaluateSwapWatchForOpenRequests(watch._id);
    } catch (error) {
        console.error(`[swap-watch] evaluation failed for watch ${watch._id}:`, error.message);
        return null;
    }
}

function savedMessage(verb, evaluation) {
    const matched = evaluation?.matched ?? 0;
    if (matched === 0) {
        return `Your swap alert was ${verb}. You will be notified when a matching swap request opens.`;
    }
    return matched === 1
        ? `Your swap alert was ${verb}. One open request already matches; it is listed under Requests you can complete.`
        : `Your swap alert was ${verb}. ${matched} open requests already match; they are listed under Requests you can complete.`;
}

/* ------------------------------------------------------------------ */
/* GET /api/swap-requests/watches                                      */
/* ------------------------------------------------------------------ */

export async function getMySwapWatches(req, res, next) {
    try {
        // Active watches first (at most one per term), then recent cancelled history.
        const watches = await SwapWatch.find({ watcher: req.user._id })
            .sort({ status: 1, createdAt: -1 })
            .limit(LIST_LIMIT)
            .populate(TERM_POPULATE);

        const activeTermIds = [...new Set(watches
            .filter((watch) => watch.status === "active")
            .map((watch) => String(watch.academicTerm?._id ?? watch.academicTerm)))];
        const schedules = await liveSchedulesByTerm(req.user._id, activeTermIds);

        return res.json({
            watches: watches.map((watch) => serializeWatch(
                watch,
                schedules.get(String(watch.academicTerm?._id ?? watch.academicTerm))
            )),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* POST /api/swap-requests/watches                                     */
/* ------------------------------------------------------------------ */

export async function createSwapWatch(req, res, next) {
    try {
        const wanted = readDesiredGroupIds(req.body);
        const schedule = await loadOwnStandardSchedule(req.user, req.body?.academicTermId);

        // Checked here for a readable refusal; the partial unique index enforces it under a race.
        const existing = await SwapWatch.exists({
            watcher: req.user._id,
            academicTerm: schedule.academicTerm._id,
            status: "active",
        });
        if (existing) {
            throw conflictError("You already have a swap alert for this term. Edit it to change the groups you watch.");
        }

        const fields = await buildWatchFields(schedule, wanted);

        let watch;
        try {
            watch = await SwapWatch.create({ watcher: req.user._id, ...fields });
        } catch (error) {
            if (error.code === 11000) {
                throw conflictError("You already have a swap alert for this term. Edit it to change the groups you watch.");
            }
            throw error;
        }

        const evaluation = await evaluateQuietly(watch);
        return res.status(201).json({
            message: savedMessage("saved", evaluation),
            matchesNow: evaluation?.matched ?? 0,
            watch: await serializeOne(watch, req.user._id),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* PUT /api/swap-requests/watches/:id                                  */
/* ------------------------------------------------------------------ */

export async function updateSwapWatch(req, res, next) {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError(WATCH_NOT_FOUND);
        }
        const wanted = readDesiredGroupIds(req.body);

        const watch = await SwapWatch.findOne({ _id: id, watcher: req.user._id });
        if (!watch) {
            throw notFoundError(WATCH_NOT_FOUND);
        }
        if (watch.status !== "active") {
            throw conflictError("This swap alert was cancelled. Create a new one to watch again.");
        }

        // Editing also refreshes the snapshots, which is how a "needs update" watch (the
        // student was moved to another group) starts matching again.
        const schedule = await loadOwnStandardSchedule(req.user, watch.academicTerm);
        const fields = await buildWatchFields(schedule, wanted);
        watch.set({
            watcherSchedule: fields.watcherSchedule,
            currentGroup: fields.currentGroup,
            desiredGroups: fields.desiredGroups,
            courseCodes: fields.courseCodes,
        });
        // Runs the model's pre("validate") normalization and cross-field checks, which a
        // findOneAndUpdate alone would skip.
        await watch.validate();

        // Only an active watch is updated, so a cancellation that wins a race stays cancelled.
        const saved = await SwapWatch.findOneAndUpdate(
            { _id: watch._id, watcher: req.user._id, status: "active" },
            {
                $set: {
                    watcherSchedule: watch.watcherSchedule,
                    currentGroup: watch.currentGroup.toObject(),
                    desiredGroups: watch.desiredGroups.map((group) => group.toObject()),
                    courseCodes: [...watch.courseCodes],
                },
            },
            { new: true }
        );
        if (!saved) {
            throw conflictError("This swap alert was cancelled. Create a new one to watch again.");
        }

        const evaluation = await evaluateQuietly(saved);
        return res.json({
            message: savedMessage("updated", evaluation),
            matchesNow: evaluation?.matched ?? 0,
            watch: await serializeOne(saved, req.user._id),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* PUT /api/swap-requests/watches/:id/cancel                           */
/* ------------------------------------------------------------------ */

export async function cancelSwapWatch(req, res, next) {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError(WATCH_NOT_FOUND);
        }

        const cancelled = await SwapWatch.findOneAndUpdate(
            { _id: id, watcher: req.user._id, status: "active" },
            { $set: { status: "cancelled", cancelledAt: new Date() } },
            { new: true }
        );
        if (!cancelled) {
            const exists = await SwapWatch.exists({ _id: id, watcher: req.user._id });
            throw exists
                ? conflictError("This swap alert was already cancelled.")
                : notFoundError(WATCH_NOT_FOUND);
        }

        return res.json({
            message: "Your swap alert was cancelled. You will not be notified about new matching requests.",
            watch: await serializeOne(cancelled, req.user._id),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* GET /api/swap-requests/:id/alert                                    */
/* ------------------------------------------------------------------ */

function closedReason(status) {
    switch (status) {
        case "completed":
            return "Another student already completed this swap.";
        case "withdrawn":
            return "The student closed this request, so it can no longer be completed.";
        case "expired":
            return "The swap deadline passed, so this request can no longer be completed.";
        default:
            return "This swap request can no longer be completed.";
    }
}

/**
 * The destination of a swap-watch alert. Only a student who received an alert for this
 * request may open it here, so request IDs cannot be probed. The request is serialized with
 * the shared anonymous shape, and "available" is decided with exactly the live rules of
 * Req 36's list. A closed or no-longer-matching request still answers, with the reason.
 */
export async function getSwapRequestAlert(req, res, next) {
    try {
        const { id } = req.params;
        if (!mongoose.isValidObjectId(id)) {
            throw notFoundError(REQUEST_NOT_FOUND);
        }

        const alerted = await Notification.exists({
            recipient: req.user._id,
            type: SWAP_WATCH_MATCH_NOTIFICATION_TYPE,
            relatedResource: SWAP_WATCH_MATCH_RESOURCE,
            relatedResourceId: id,
        });
        if (!alerted) {
            throw notFoundError(REQUEST_NOT_FOUND);
        }

        const request = await SwapRequest.findById(id).populate(TERM_POPULATE);
        if (!request) {
            throw notFoundError(REQUEST_NOT_FOUND);
        }

        const respond = (available, reason = null) => res.json({
            request: serializeSwapRequest(request, request.academicTerm, { viewer: req.user }),
            available,
            reason,
        });

        const status = effectiveSwapStatus(request, request.academicTerm);
        if (status !== "open") {
            return respond(false, closedReason(status));
        }
        if (String(request.requester) === String(req.user._id)) {
            return respond(false, "This is your own swap request.");
        }

        let schedule;
        try {
            schedule = await loadOwnStandardSchedule(req.user, request.academicTerm._id);
        } catch (error) {
            if (error.statusCode === 400 || error.statusCode === 404) {
                return respond(false, "You no longer have a processed standard schedule for this term.");
            }
            throw error;
        }

        if (!request.desiredGroups.some((group) => String(group.scheduleGroup) === String(schedule.scheduleGroup))) {
            return respond(false, "Your group has changed, so this request no longer asks for your group.");
        }

        const eligible = await filterEligibleSwapRequests(schedule, [request]);
        if (eligible.length === 0) {
            return respond(false, "The two schedules no longer match exactly, so this swap cannot be completed now.");
        }
        return respond(true);
    } catch (error) {
        return next(error);
    }
}
