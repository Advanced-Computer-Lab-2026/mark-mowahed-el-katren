import axiosClient from "./axiosClient.js";

/**
 * Requests read-only AI schedule examples for an editable advising draft
 * (Extra Feature #5; Member 10). Never modifies the draft or reserves seats.
 */
export async function requestScheduleSuggestions(
    scheduleId,
    { prompt = "", preferences = {}, history = [] } = {},
    { signal } = {},
) {
    const response = await axiosClient.post(
        `/schedule-suggestions/${scheduleId}`,
        { prompt, preferences, history },
        { signal },
    );
    return response.data;
}
