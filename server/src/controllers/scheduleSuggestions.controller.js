import { suggestSchedulesForDraft } from "../services/scheduleSuggestionAssistant.js";

/**
 * Controller for Advisor AI schedule examples (Extra Feature #5; Member 10).
 * Keeps handlers thin: forwards request inputs + disconnect abort signal to the orchestrator
 * and disables caching on AI responses.
 */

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
