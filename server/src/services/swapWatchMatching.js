import AcademicTerm from "../models/AcademicTerm.js";
import ScheduleGroup from "../models/ScheduleGroup.js";
import StudentSchedule from "../models/StudentSchedule.js";
import SwapRequest from "../models/SwapRequest.js";
import SwapWatch from "../models/SwapWatch.js";
import { Student } from "../models/User.js";
import { courseCodeSet, sameCourseSet } from "../utils/schedule.js";
import { notifyUser } from "../utils/notifyUser.js";
import { effectiveSwapStatus, isSwapDeadlinePassed } from "../utils/swapRequests.js";
import { getOpenSwapRequestsMatchingWatch } from "./swapRequestWorkflowLookup.js";

export const SWAP_WATCH_MATCH_NOTIFICATION_TYPE = "swap_watch_match";
export const SWAP_WATCH_MATCH_RESOURCE = "swap_request";

const ENTRY_POPULATE = { path: "entries.offering", populate: { path: "course" } };

function id(value) {
    return value?._id?.toString?.() ?? value?.toString?.() ?? "";
}

function normalizedCourseCodes(codes) {
    return [...new Set(
        (codes ?? [])
            .filter((code) => typeof code === "string")
            .map((code) => code.trim().toUpperCase())
            .filter(Boolean)
    )].sort();
}

function groupIds(groups) {
    return new Set((groups ?? []).map((group) => id(group.scheduleGroup)).filter(Boolean));
}

function hasExtraHoursEntries(schedule) {
    return schedule?.entries?.some((entry) => entry.extraHoursRequest) ?? false;
}

function termLabel(term) {
    return [term?.season, term?.academicYear].filter(Boolean).join(" ");
}

/**
 * One idempotency key per recipient and request, deliberately independent of the watch ID.
 * Re-evaluating an edited/recreated watch, or evaluating from both the request and watch
 * paths, therefore cannot produce a second alert for the same actionable request.
 */
export function swapWatchMatchDedupeKey(watcherId, requestId) {
    return `swap-watch-match:${id(watcherId)}:${id(requestId)}`;
}

/**
 * Cheap snapshot check used to narrow work. A true result is never sufficient to notify;
 * the live schedule and group checks below remain authoritative.
 */
export function isBidirectionalSwapWatchCandidate(watch, request) {
    const watchCurrentGroupId = id(watch?.currentGroup?.scheduleGroup);
    const requestCurrentGroupId = id(request?.currentGroup?.scheduleGroup);
    if (!watchCurrentGroupId || !requestCurrentGroupId) return false;

    return id(watch.academicTerm) === id(request?.academicTerm)
        && id(watch.watcher) !== id(request?.requester)
        && watch.status === "active"
        && request.status === "open"
        && groupIds(watch.desiredGroups).has(requestCurrentGroupId)
        && groupIds(request.desiredGroups).has(watchCurrentGroupId)
        && sameCourseSet(
            normalizedCourseCodes(watch.courseCodes),
            normalizedCourseCodes(request.courseCodes)
        );
}

async function loadCurrentRequest(requestOrId) {
    const requestId = id(requestOrId);
    if (!requestId) return null;
    return SwapRequest.findById(requestId).lean();
}

/**
 * Fully revalidated matches for one newly opened request.
 *
 * Snapshot fields only select candidates. Both students must still have the exact processed
 * standard schedules recorded by the request/watch, the same exact course set, no extra-hours
 * entries, and published current groups in the same term before a notification is allowed.
 */
export async function findMatchingSwapWatches(requestOrId, { onlyWatchId } = {}) {
    const request = await loadCurrentRequest(requestOrId);
    if (!request || request.status !== "open") return [];

    const term = await AcademicTerm.findById(request.academicTerm).lean();
    if (!term || effectiveSwapStatus(request, term) !== "open") return [];

    const requestCurrentGroupId = id(request.currentGroup?.scheduleGroup);
    const requestDesiredGroupIds = [...groupIds(request.desiredGroups)];
    if (!requestCurrentGroupId || requestDesiredGroupIds.length === 0) return [];

    const requesterSchedule = await StudentSchedule.findOne({
        _id: request.requesterSchedule,
        student: request.requester,
        academicTerm: request.academicTerm,
        scheduleType: "standard",
        status: "processed",
    })
        .populate(ENTRY_POPULATE)
        .lean();

    if (!requesterSchedule
        || id(requesterSchedule.scheduleGroup) !== requestCurrentGroupId
        || hasExtraHoursEntries(requesterSchedule)) {
        return [];
    }

    const requestCourseCodes = normalizedCourseCodes(request.courseCodes);
    const requesterLiveCourseCodes = courseCodeSet(requesterSchedule.entries);
    if (!sameCourseSet(requestCourseCodes, requesterLiveCourseCodes)) return [];

    const watchFilter = {
        watcher: { $ne: request.requester },
        academicTerm: request.academicTerm,
        status: "active",
        "currentGroup.scheduleGroup": { $in: requestDesiredGroupIds },
        "desiredGroups.scheduleGroup": request.currentGroup.scheduleGroup,
    };
    if (onlyWatchId) watchFilter._id = onlyWatchId;

    const watches = await SwapWatch.find(watchFilter).lean();
    if (watches.length === 0) return [];

    const watcherIds = [...new Set(watches.map((watch) => id(watch.watcher)))];
    const allGroupIds = [...new Set([
        requestCurrentGroupId,
        ...watches.map((watch) => id(watch.currentGroup?.scheduleGroup)),
    ].filter(Boolean))];

    const [watchers, watcherSchedules, publishedGroups] = await Promise.all([
        Student.find({
            _id: { $in: watcherIds },
            studentType: "normal",
            isActive: true,
        }).select("fullName email studentType isActive").lean(),
        StudentSchedule.find({
            student: { $in: watcherIds },
            academicTerm: request.academicTerm,
            scheduleType: "standard",
            status: "processed",
        }).populate(ENTRY_POPULATE).lean(),
        ScheduleGroup.find({
            _id: { $in: allGroupIds },
            academicTerm: request.academicTerm,
            status: "published",
        }).select("groupNumber major semester status").lean(),
    ]);

    const watchersById = new Map(watchers.map((watcher) => [id(watcher), watcher]));
    const schedulesByStudent = new Map(watcherSchedules.map((schedule) => [id(schedule.student), schedule]));
    const groupsById = new Map(publishedGroups.map((group) => [id(group), group]));
    const requesterGroup = groupsById.get(requestCurrentGroupId);
    if (!requesterGroup) return [];

    const matches = [];
    for (const watch of watches) {
        if (!isBidirectionalSwapWatchCandidate(watch, request)) continue;

        const watcherId = id(watch.watcher);
        const watcher = watchersById.get(watcherId);
        const watcherSchedule = schedulesByStudent.get(watcherId);
        const watcherGroupId = id(watch.currentGroup?.scheduleGroup);
        const watcherGroup = groupsById.get(watcherGroupId);

        if (!watcher || !watcherSchedule || !watcherGroup) continue;
        if (id(watcherSchedule._id) !== id(watch.watcherSchedule)) continue;
        if (id(watcherSchedule.scheduleGroup) !== watcherGroupId) continue;
        if (hasExtraHoursEntries(watcherSchedule)) continue;

        const watcherLiveCourseCodes = courseCodeSet(watcherSchedule.entries);
        if (!sameCourseSet(watcherLiveCourseCodes, requestCourseCodes)) continue;

        matches.push({
            watch,
            watcher,
            watcherSchedule,
            watcherGroup,
            requesterGroup,
            request,
            term,
        });
    }

    return matches;
}

/**
 * Notify every watch matching one open request. Failures are isolated per recipient; the
 * already-created swap request must never be rolled back or reported as failed because an
 * alert or email could not be delivered.
 */
export async function evaluateSwapWatchesForRequest(
    requestOrId,
    { onlyWatchId, notify = notifyUser } = {}
) {
    const matches = await findMatchingSwapWatches(requestOrId, { onlyWatchId });
    const results = await Promise.all(matches.map(async (match) => {
        const { request, requesterGroup, term, watch, watcher, watcherGroup } = match;
        try {
            const result = await notify(watcher, {
                type: SWAP_WATCH_MATCH_NOTIFICATION_TYPE,
                title: "A schedule swap matches your watch",
                message: `An anonymous student in group ${requesterGroup.groupNumber} opened a whole-schedule swap that accepts your group ${watcherGroup.groupNumber}. Their courses exactly match yours for ${termLabel(term)}. Open Swap requests to review the anonymous schedule before the swap deadline.`,
                dedupeKey: swapWatchMatchDedupeKey(watch.watcher, request._id),
                relatedResource: SWAP_WATCH_MATCH_RESOURCE,
                relatedResourceId: request._id,
            });
            return {
                duplicate: Boolean(result?.duplicate),
                notificationCreated: Boolean(result?.notificationCreated),
                emailSent: Boolean(result?.emailSent),
            };
        } catch (error) {
            console.error(
                `[swap-watch] could not notify watcher ${id(watch.watcher)} for request ${id(request._id)}:`,
                error.message
            );
            return { failed: true, duplicate: false, notificationCreated: false, emailSent: false };
        }
    }));

    return {
        matched: matches.length,
        notified: results.filter((result) => result.notificationCreated).length,
        duplicates: results.filter((result) => result.duplicate).length,
        emailFailures: results.filter((result) => result.notificationCreated && !result.emailSent).length,
        failed: results.filter((result) => result.failed).length,
    };
}

/**
 * Member 7 can call this after creating or editing a watch. It uses the same notification
 * path and dedupe key as request-driven matching, so an already-open request is alerted once
 * even when both evaluations overlap.
 */
export async function evaluateSwapWatchForOpenRequests(watchOrId, { notify = notifyUser } = {}) {
    const watchId = id(watchOrId);
    if (!watchId) {
        return { requestsChecked: 0, matched: 0, notified: 0, duplicates: 0, emailFailures: 0, failed: 0 };
    }

    const watch = await SwapWatch.findOne({ _id: watchId, status: "active" }).lean();
    if (!watch) {
        return { requestsChecked: 0, matched: 0, notified: 0, duplicates: 0, emailFailures: 0, failed: 0 };
    }

    const term = await AcademicTerm.findById(watch.academicTerm).lean();
    if (!term || isSwapDeadlinePassed(term)) {
        return { requestsChecked: 0, matched: 0, notified: 0, duplicates: 0, emailFailures: 0, failed: 0 };
    }

    const requests = await getOpenSwapRequestsMatchingWatch(watch);
    const outcomes = await Promise.all(requests.map((request) => evaluateSwapWatchesForRequest(
        request._id,
        { onlyWatchId: watch._id, notify }
    )));

    return outcomes.reduce((total, outcome) => ({
        requestsChecked: total.requestsChecked,
        matched: total.matched + outcome.matched,
        notified: total.notified + outcome.notified,
        duplicates: total.duplicates + outcome.duplicates,
        emailFailures: total.emailFailures + outcome.emailFailures,
        failed: total.failed + outcome.failed,
    }), {
        requestsChecked: requests.length,
        matched: 0,
        notified: 0,
        duplicates: 0,
        emailFailures: 0,
        failed: 0,
    });
}
