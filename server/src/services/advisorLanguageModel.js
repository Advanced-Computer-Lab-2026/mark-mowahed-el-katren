/**
 * The one place that talks to the language model, shared by the advisor handover assistant (Member 5)
 * and the schedule suggestions (Member 10). Provider: OpenRouter, on free models.
 *
 * Settings come from server/.env:
 *   - OPENROUTER_API_KEY (required for live calls; trim-safe)
 *   - OPENROUTER_MODEL (optional, comma-separated in order of preference, capped at 3)
 *   - OPENROUTER_API_BASE (optional, for tests)
 *
 * Exports:
 *   - isModelConfigured(): true when OPENROUTER_API_KEY is non-empty
 *   - generate({ system, prompt, messages, temperature, maxTokens, timeoutMs, signal }):
 *       resolves to the model's reply as a stripped string (usually JSON)
 *   - generateJson(options): calls generate(...) and returns a parsed JS object
 *
 * JSON mode needs the word "JSON" in the instructions. Every failure throws an error with
 * statusCode 503 and a user-safe message so callers can degrade gracefully without the model.
 */

const DEFAULT_BASE = "https://openrouter.ai/api/v1";
// OpenRouter moves to the next one when the first is rate-limited or down. Keep every entry ":free",
// because a paid fallback would be billed. Max 3 entries per OpenRouter routing limit.
const DEFAULT_MODELS = [
    "nvidia/nemotron-3.5-lightning:free",
    "nvidia/nemotron-3.5-super-vl:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
];

// Server log only: what to check for the failures a setup mistake causes.
const HINTS = {
    401: "check OPENROUTER_API_KEY",
    404: "check the model names, and that free-model providers are allowed in OpenRouter's privacy settings",
    429: "your free limit, or the free model is busy at its provider",
};

function unavailable(message) {
    return Object.assign(new Error(message), { statusCode: 503 });
}

export function isModelConfigured() {
    return Boolean(process.env.OPENROUTER_API_KEY?.trim());
}

function buildMessages({ system, prompt, messages }) {
    const out = [];
    if (typeof system === "string" && system.trim()) {
        out.push({ role: "system", content: system });
    }
    if (Array.isArray(messages)) {
        for (const msg of messages) {
            if (
                msg
                && (msg.role === "user" || msg.role === "assistant")
                && typeof msg.content === "string"
                && msg.content.trim()
            ) {
                out.push({ role: msg.role, content: msg.content });
            }
        }
    }
    if (typeof prompt === "string" && prompt.trim()) {
        out.push({ role: "user", content: prompt });
    }
    return out;
}

function extractJsonObject(raw) {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    try {
        return JSON.parse(cleaned);
    } catch {
        const start = cleaned.indexOf("{");
        const end = cleaned.lastIndexOf("}");
        if (start !== -1 && end > start) {
            try {
                return JSON.parse(cleaned.slice(start, end + 1));
            } catch {
                // Fall through to unified 503 error below.
            }
        }
        throw unavailable("The assistant gave an unreadable answer. Try again.");
    }
}

export async function generate({
    system,
    prompt,
    messages,
    temperature = 0.2,
    maxTokens = 4096,
    timeoutMs = 60000,
    signal,
} = {}) {
    const key = process.env.OPENROUTER_API_KEY?.trim();
    if (!key) throw unavailable("The assistant is not set up on this server.");

    const payloadMessages = buildMessages({ system, prompt, messages });
    if (payloadMessages.length === 0) {
        throw unavailable("No prompt was provided for the assistant.");
    }

    const chosen = (process.env.OPENROUTER_MODEL || "")
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean)
        .slice(0, 3);

    const requestSignal = signal
        ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
        : AbortSignal.timeout(timeoutMs);

    let response;
    let data;
    const startedAt = Date.now();
    try {
        response = await fetch(`${process.env.OPENROUTER_API_BASE || DEFAULT_BASE}/chat/completions`, {
            method: "POST",
            headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
            signal: requestSignal,
            body: JSON.stringify({
                models: chosen.length ? chosen : DEFAULT_MODELS,
                temperature: Number.isFinite(temperature) ? temperature : 0.2,
                max_tokens: Number.isInteger(maxTokens) && maxTokens > 0 ? maxTokens : 4096,
                response_format: { type: "json_object" },
                // Skip hidden reasoning tokens so responses stay fast and never exhaust max_tokens before emitting JSON.
                reasoning: { enabled: false },
                messages: payloadMessages,
            }),
        });
        data = response.ok ? await response.json() : null;
    } catch (error) {
        // Only safe error metadata: never log the prompt or API key.
        const causeCode = error?.cause?.code ? ` (${error.cause.code})` : "";
        console.error(`Language model request failed: ${error.name}${causeCode} after ${Date.now() - startedAt}ms`);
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

    const choice = data?.choices?.[0];
    const content = choice?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
        console.error(
            `Language model returned empty content (model=${data?.model || "unknown"}, finish_reason=${choice?.finish_reason || "unknown"})`,
        );
        throw unavailable("The assistant gave no answer. Try again.");
    }
    // Some models wrap JSON in a code fence despite JSON mode.
    return content.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
}

export async function generateJson(options) {
    const raw = await generate(options);
    return extractJsonObject(raw);
}
