/**
 * The one place that talks to the language model, shared by the advisor handover assistant and the schedule
 * suggestions. Provider: OpenRouter, on free models. Settings come from server/.env: OPENROUTER_API_KEY
 * (required), OPENROUTER_MODEL (optional, comma-separated in order of preference) and OPENROUTER_API_BASE
 * (optional, for tests).
 *
 * generate({ system, prompt, timeoutMs }) resolves to the model's reply as a JSON string. JSON mode needs the
 * word "JSON" in the instructions, and callers must still parse and validate the reply. Every failure throws
 * an error with statusCode 503 and a message safe to show, so callers can keep working without the model.
 */

const DEFAULT_BASE = "https://openrouter.ai/api/v1";
// OpenRouter moves to the next one when the first is rate-limited or down. Keep every entry ":free",
// because a paid fallback would be billed. Both answered the handover
// questions correctly on 2026-12-08; free models come and go.
const DEFAULT_MODELS = ["nvidia/nemotron-3.5-super-vl:free", "nvidia/nemotron-3-ultra-550b-a55b:free"];

// Server log only: what to check for the failures a setup mistake causes.
const HINTS = {
    401: "check OPENROUTER_API_KEY",
    404: "check the model names, and that free-model providers are allowed in OpenRouter's privacy settings",
    429: "your free limit, or the free model is busy at its provider",
};

function unavailable(message) {
    return Object.assign(new Error(message), { statusCode: 503 });
}

export async function generate({ system, prompt, timeoutMs = 45000 }) {
    const key = process.env.OPENROUTER_API_KEY;
    if (!key) throw unavailable("The assistant is not set up on this server.");

    const chosen = (process.env.OPENROUTER_MODEL || "").split(",").map((name) => name.trim()).filter(Boolean);
    let response;
    let data;
    try {
        response = await fetch(`${process.env.OPENROUTER_API_BASE || DEFAULT_BASE}/chat/completions`, {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            signal: AbortSignal.timeout(timeoutMs),
            body: JSON.stringify({
                models: chosen.length ? chosen : DEFAULT_MODELS,
                temperature: 0.2,
                max_tokens: 4096,
                response_format: { type: "json_object" },
                // Some models reason first; keep that out of the reply.
                reasoning: { exclude: true },
                messages: [
                    { role: "system", content: system },
                    { role: "user", content: prompt },
                ],
            }),
        });
        data = response.ok ? await response.json() : null;
    } catch (error) {
        // Only the error's name: its details could include the request.
        console.error(`Language model request failed: ${error.name}`);
        throw unavailable("The assistant did not respond. Try again in a moment.");
    }

    // OpenRouter can also report a provider failure inside a successful response.
    const status = response.ok ? data?.error?.code : response.status;
    if (status) {
        console.error(`Language model request failed with status ${status}${HINTS[status] ? ` (${HINTS[status]})` : ""}`);
        throw unavailable(Number(status) === 429
            ? "The free assistant is busy or out of requests for now. Try again later."
            : "The assistant is unavailable right now.");
    }

    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
        throw unavailable("The assistant gave no answer. Try again.");
    }
    // Some models wrap JSON in a code fence despite JSON mode.
    return content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
}
