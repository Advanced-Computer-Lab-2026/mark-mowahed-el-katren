import { editBlockedReason, findDraft } from "./advisingSchedules.controller.js";
import { validatePreferenceItems } from "./schedulingPreferences.controller.js";
import { MAX_SUGGESTIONS, suggestSchedules } from "../services/scheduleSuggestions.js";
import { suggestSchedulesForDraft } from "../services/scheduleSuggestionAssistant.js";

/**
 * Advisor schedule examples (extra feature 5, Member 1 + Member 10):
 * - `suggestScheduleExamples` (Member 1): deterministic feasible timetables on
 *   `POST /api/advising-schedules/:scheduleId/suggestions`.
 * - `requestScheduleSuggestions` (Member 10): AI-explained & refined examples on
 *   `POST /api/schedule-suggestions/:scheduleId`.
 * Neither handler saves draft changes or reserves offering seats.
 */

const BODY_FIELDS = new Set(["preferences", "fewerCampusDays", "addCourses", "limit"]);

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function readOptions(body) {
    if (body === undefined || body === null) {
        return {};
    }
    if (typeof body !== "object" || Array.isArray(body)) {
        throw httpError(400, "The request body must be an object.");
    }
    const unexpected = Object.keys(body).find((key) => !BODY_FIELDS.has(key));
    if (unexpected) {
        throw httpError(400, `${unexpected} is not a valid field.`);
    }
    for (const field of ["fewerCampusDays", "addCourses"]) {
        if (body[field] !== undefined && typeof body[field] !== "boolean") {
            throw httpError(400, `${field} must be true or false.`);
        }
    }
    if (body.limit !== undefined && (!Number.isInteger(body.limit) || body.limit < 1 || body.limit > MAX_SUGGESTIONS)) {
        throw httpError(400, `limit must be a whole number from 1 to ${MAX_SUGGESTIONS}.`);
    }
    return {
        // Omitted: the student's saved preferences for the draft's term.
        preferences: body.preferences === undefined ? null : validatePreferenceItems(body.preferences),
        fewerCampusDays: body.fewerCampusDays ?? false,
        addCourses: body.addCourses ?? true,
        limit: body.limit,
    };
}

export async function suggestScheduleExamples(req, res, next) {
    try {
        const options = readOptions(req.body);
        const schedule = await findDraft(req.params.scheduleId);
        const blockedReason = editBlockedReason(schedule);
        if (blockedReason) {
            throw httpError(409, blockedReason);
        }
        return res.status(200).json(await suggestSchedules({ schedule, ...options }));
    } catch (error) {
        return next(error);
    }
}

export function createScheduleSuggestionsController(deps = {}) {
    const suggest = deps.suggestSchedulesForDraft ?? suggestSchedulesForDraft;

    async function requestScheduleSuggestions(req, res, next) {
        const controller = new AbortController();
        const onClose = () => {
            if (!res.writableEnded) {
                controller.abort();
            }
        };
        res.on("close", onClose);

        try {
            const result = await suggest({
                scheduleId: req.params.scheduleId,
                viewer: req.user,
                prompt: req.body?.prompt,
                preferences: req.body?.preferences,
                history: req.body?.history,
                signal: controller.signal,
                ...deps,
            });
            res.set("Cache-Control", "no-store").json(result);
        } catch (error) {
            next(error);
        } finally {
            res.off("close", onClose);
        }
    }

    return { requestScheduleSuggestions };
}

const defaultController = createScheduleSuggestionsController();

export const requestScheduleSuggestions = defaultController.requestScheduleSuggestions;
