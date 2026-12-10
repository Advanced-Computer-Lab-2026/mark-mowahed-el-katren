import { useEffect, useRef, useState } from "react";
import { AlertCircle, Calendar, CheckCircle2, Clock, RotateCcw, Sparkles } from "lucide-react";
import { requestScheduleSuggestions } from "../../api/scheduleSuggestions.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { Alert, Button, FormField, LoadingState } from "../../components/ui";
import { formatCredits, requestError } from "./advisingDraftsShared.js";

const WEEK_DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const PROMPT_LIMIT = 500;
const HISTORY_LIMIT = 6;

const QUICK_PROMPTS = [
    "Fewer campus days",
    "Keep Thursday off",
    "Avoid early 08:30 starts",
    "Balanced spread across the week",
];

function formatTurnSummary(promptText, preferences) {
    if (promptText) {
        return promptText;
    }
    const parts = [];
    if (preferences.daysOff?.length) parts.push(`Days off: ${preferences.daysOff.join(", ")}`);
    if (preferences.preferFewerDays) parts.push("Prefer fewer campus days");
    if (preferences.avoidMorning) parts.push("Avoid 08:30 mornings");
    if (preferences.avoidLate) parts.push("Avoid late sessions");
    return parts.length ? parts.join(" · ") : "Generate schedule examples";
}

function buildActivePreferences({ daysOff, preferFewerDays, avoidMorning, avoidLate }) {
    const prefs = { maxOptions: 3 };
    if (daysOff.length > 0) prefs.daysOff = daysOff;
    if (preferFewerDays) prefs.preferFewerDays = true;
    if (avoidMorning) prefs.avoidMorning = true;
    if (avoidLate) prefs.avoidLate = true;
    return prefs;
}

/**
 * Interactive AI schedule-examples panel for advising drafts (Extra Feature #5; Member 10).
 * Read-only: previewing verified options or refining preferences never modifies the saved draft
 * or reserves seats.
 */
export default function ScheduleSuggestions({ scheduleId, canEdit, draftUpdatedAt }) {
    const [prompt, setPrompt] = useState("");
    const [daysOff, setDaysOff] = useState([]);
    const [preferFewerDays, setPreferFewerDays] = useState(false);
    const [avoidMorning, setAvoidMorning] = useState(false);
    const [avoidLate, setAvoidLate] = useState(false);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);
    const [resultDraftUpdatedAt, setResultDraftUpdatedAt] = useState(null);
    const [selectedOptionId, setSelectedOptionId] = useState("");
    const abortRef = useRef(null);

    useEffect(() => {
        abortRef.current?.abort();
        abortRef.current = null;
        setPrompt("");
        setDaysOff([]);
        setPreferFewerDays(false);
        setAvoidMorning(false);
        setAvoidLate(false);
        setHistory([]);
        setLoading(false);
        setError("");
        setResult(null);
        setResultDraftUpdatedAt(null);
        setSelectedOptionId("");
    }, [scheduleId]);

    useEffect(() => () => {
        abortRef.current?.abort();
    }, []);

    function toggleDayOff(day) {
        setDaysOff((current) => (current.includes(day) ? current.filter((item) => item !== day) : [...current, day]));
    }

    async function runRequest(overridePrompt) {
        if (!canEdit || loading) return;

        const trimmedPrompt = (typeof overridePrompt === "string" ? overridePrompt : prompt).trim();
        const preferences = buildActivePreferences({ daysOff, preferFewerDays, avoidMorning, avoidLate });

        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setLoading(true);
        setError("");

        try {
            const data = await requestScheduleSuggestions(
                scheduleId,
                { prompt: trimmedPrompt, preferences, history },
                { signal: controller.signal },
            );

            setResult(data);
            setResultDraftUpdatedAt(draftUpdatedAt ?? null);
            setSelectedOptionId(data.recommendedOptionId || data.options?.[0]?.optionId || "");

            const assistantSummary = data.summary || data.constraintExplanation || "Updated schedule examples.";
            const userTurn = formatTurnSummary(trimmedPrompt, preferences);
            setHistory((current) => [
                ...current,
                { role: "user", content: userTurn },
                { role: "assistant", content: assistantSummary },
            ].slice(-HISTORY_LIMIT));
            setPrompt("");
        } catch (err) {
            if (controller.signal.aborted) return;
            setError(requestError(err, "We could not generate schedule examples right now."));
        } finally {
            if (abortRef.current === controller) {
                abortRef.current = null;
                setLoading(false);
            }
        }
    }

    function handleSubmit(event) {
        event.preventDefault();
        runRequest();
    }

    function handleReset() {
        abortRef.current?.abort();
        abortRef.current = null;
        setPrompt("");
        setDaysOff([]);
        setPreferFewerDays(false);
        setAvoidMorning(false);
        setAvoidLate(false);
        setHistory([]);
        setLoading(false);
        setError("");
        setResult(null);
        setResultDraftUpdatedAt(null);
        setSelectedOptionId("");
    }

    const options = result?.options ?? [];
    const selectedOption = options.find((item) => item.optionId === selectedOptionId) ?? options[0] ?? null;
    const isPreviewStale = Boolean(
        result && draftUpdatedAt && resultDraftUpdatedAt && draftUpdatedAt !== resultDraftUpdatedAt,
    );

    return (
        <section className="card draft-card ai-suggestions" aria-labelledby="ai-suggestions-heading">
            <div className="draft-card-head">
                <div>
                    <h2 id="ai-suggestions-heading" className="ai-suggestions-title">
                        <Sparkles size={18} aria-hidden="true" />
                        <span>AI schedule examples</span>
                    </h2>
                    <p className="draft-note">
                        Explore verified, clash-free timetable options tailored to the student&apos;s level and preferences.
                        Previewing examples never changes the draft or reserves seats.
                    </p>
                </div>
                <span className="badge">Preview only</span>
            </div>

            <form className="ai-suggestions-form" onSubmit={handleSubmit}>
                <div className="ai-pref-row">
                    <span className="ai-pref-label">Scheduling goals</span>
                    <div className="ai-pref-flags">
                        <label className={`ai-flag-chip ${preferFewerDays ? "is-active" : ""}`}>
                            <input
                                type="checkbox"
                                checked={preferFewerDays}
                                disabled={loading}
                                onChange={(event) => setPreferFewerDays(event.target.checked)}
                            />
                            <span>Prefer fewer campus days</span>
                        </label>
                        <label className={`ai-flag-chip ${avoidMorning ? "is-active" : ""}`}>
                            <input
                                type="checkbox"
                                checked={avoidMorning}
                                disabled={loading}
                                onChange={(event) => setAvoidMorning(event.target.checked)}
                            />
                            <span>Avoid 08:30 mornings</span>
                        </label>
                        <label className={`ai-flag-chip ${avoidLate ? "is-active" : ""}`}>
                            <input
                                type="checkbox"
                                checked={avoidLate}
                                disabled={loading}
                                onChange={(event) => setAvoidLate(event.target.checked)}
                            />
                            <span>Avoid late sessions</span>
                        </label>
                    </div>
                </div>

                <div className="ai-pref-row">
                    <span className="ai-pref-label">Preferred days off</span>
                    <div className="ai-day-pills" role="group" aria-label="Preferred days off">
                        {WEEK_DAYS.map((day) => {
                            const active = daysOff.includes(day);
                            return (
                                <button
                                    key={day}
                                    type="button"
                                    className={`ai-day-pill ${active ? "is-active" : ""}`}
                                    aria-pressed={active}
                                    disabled={loading}
                                    onClick={() => toggleDayOff(day)}
                                >
                                    {day}
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="ai-pref-row">
                    <span className="ai-pref-label">Quick refinements</span>
                    <div className="ai-quick-prompts">
                        {QUICK_PROMPTS.map((starter) => (
                            <button
                                key={starter}
                                type="button"
                                className="ai-quick-chip"
                                disabled={loading}
                                onClick={() => {
                                    setPrompt(starter);
                                    runRequest(starter);
                                }}
                            >
                                {starter}
                            </button>
                        ))}
                    </div>
                </div>

                <FormField
                    label="Ask or refine preferences (optional)"
                    hint={`${prompt.length} / ${PROMPT_LIMIT} characters`}
                >
                    <textarea
                        rows={2}
                        maxLength={PROMPT_LIMIT}
                        value={prompt}
                        disabled={loading}
                        onChange={(event) => setPrompt(event.target.value)}
                        placeholder="e.g., Aim for fewer campus days, or keep Thursday completely free..."
                    />
                </FormField>

                <div className="ai-suggestions-actions">
                    <Button type="submit" loading={loading} icon={Sparkles}>
                        {result ? "Refine examples" : "Get schedule examples"}
                    </Button>
                    {(result || history.length > 0) && (
                        <Button
                            type="button"
                            className="btn-sm"
                            disabled={loading}
                            icon={RotateCcw}
                            onClick={handleReset}
                        >
                            Start over
                        </Button>
                    )}
                </div>
            </form>

            {error && <Alert tone="error" onDismiss={() => setError("")}>{error}</Alert>}
            {loading && !result && <LoadingState label="Generating verified timetable examples..." />}

            {isPreviewStale && (
                <Alert tone="info">
                    The draft was updated after these examples were generated. Request examples again to reflect your latest changes.
                </Alert>
            )}

            {result && !result.aiAvailable && result.aiNotice && (
                <Alert tone="warning">
                    {result.aiNotice} Verified timetable options are still shown below.
                </Alert>
            )}

            {history.length > 0 && (
                <details className="ai-history">
                    <summary>Refinement history ({Math.ceil(history.length / 2)})</summary>
                    <ol className="ai-history-list">
                        {history.map((turn, index) => (
                            <li key={`${turn.role}-${index}`} className={`ai-history-item is-${turn.role}`}>
                                <strong>{turn.role === "user" ? "You" : "Assistant"}:</strong> {turn.content}
                            </li>
                        ))}
                    </ol>
                </details>
            )}

            {result && (
                <div className="ai-results">
                    <div className="ai-summary-box">
                        <p className="ai-summary-lead">{result.summary}</p>
                        {result.comparison && <p className="draft-note">{result.comparison}</p>}
                    </div>

                    {options.length > 0 ? (
                        <>
                            <div className="ai-option-grid" role="tablist" aria-label="Schedule example options">
                                {options.map((option) => {
                                    const active = selectedOption?.optionId === option.optionId;
                                    const recommended = option.optionId === result.recommendedOptionId;
                                    const dayCount = option.metrics?.dayCount ?? option.metrics?.campusDays?.length ?? 0;
                                    const optionDaysOff = option.metrics?.daysOff ?? [];

                                    return (
                                        <button
                                            key={option.optionId}
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            className={`ai-option-card ${active ? "is-selected" : ""}`}
                                            onClick={() => setSelectedOptionId(option.optionId)}
                                        >
                                            <div className="ai-option-card-head">
                                                <strong>{option.label}</strong>
                                                {recommended && <span className="badge badge-accent">Recommended</span>}
                                            </div>
                                            {option.explanation?.headline && (
                                                <p className="ai-option-headline">{option.explanation.headline}</p>
                                            )}
                                            <div className="ai-option-meta">
                                                <span>
                                                    <Clock size={14} aria-hidden="true" />
                                                    {formatCredits(option.creditHours?.total ?? 0)}
                                                </span>
                                                <span>
                                                    <Calendar size={14} aria-hidden="true" />
                                                    {dayCount} campus {dayCount === 1 ? "day" : "days"}
                                                </span>
                                            </div>
                                            <p className="ai-option-days-off">
                                                {optionDaysOff.length > 0 ? `Off: ${optionDaysOff.join(", ")}` : "No full day off"}
                                            </p>
                                        </button>
                                    );
                                })}
                            </div>

                            {selectedOption && (
                                <div className="ai-option-detail" role="tabpanel" aria-label={selectedOption.label}>
                                    <div className="ai-explanation-grid">
                                        <div className="ai-explanation-block">
                                            <h3>Why it fits</h3>
                                            <p>{selectedOption.explanation?.whyItFits}</p>
                                        </div>
                                        <div className="ai-explanation-block">
                                            <h3>Tradeoffs</h3>
                                            <p>{selectedOption.explanation?.tradeoffs}</p>
                                        </div>
                                    </div>

                                    {(selectedOption.preferenceMatch?.matched?.length > 0 || selectedOption.preferenceMatch?.missed?.length > 0) && (
                                        <div className="ai-match-badges">
                                            {selectedOption.preferenceMatch.matched.map((item) => (
                                                <span key={`match-${item}`} className="badge badge-success">
                                                    <CheckCircle2 size={12} aria-hidden="true" />
                                                    <span>{item}</span>
                                                </span>
                                            ))}
                                            {selectedOption.preferenceMatch.missed.map((item) => (
                                                <span key={`miss-${item}`} className="badge">
                                                    <AlertCircle size={12} aria-hidden="true" />
                                                    <span>Missed: {item}</span>
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    <div className="ai-detail-courses">
                                        <h3>Courses &amp; credit hours ({formatCredits(selectedOption.creditHours?.total ?? 0)})</h3>
                                        <div className="draft-table-wrap">
                                            <table className="table draft-table">
                                                <thead>
                                                    <tr>
                                                        <th scope="col">Code</th>
                                                        <th scope="col">Course title</th>
                                                        <th scope="col">Credit hours</th>
                                                        <th scope="col">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {(selectedOption.courses ?? []).map((course, index) => (
                                                        <tr key={`${course.offeringId ?? course.courseCode ?? index}`}>
                                                            <td className="course-code">{course.courseCode || "—"}</td>
                                                            <td>{course.courseTitle || course.title || "—"}</td>
                                                            <td>{course.creditHours ?? "—"}</td>
                                                            <td>
                                                                {course.isMandatory
                                                                    ? <span className="badge badge-accent">Mandatory</span>
                                                                    : <span className="badge">Elective / eligible</span>}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>

                                    <div className="ai-detail-calendar">
                                        <div className="ai-detail-calendar-head">
                                            <h3>Weekly preview (not saved to draft)</h3>
                                            <span className="draft-note">No seats are reserved while previewing.</span>
                                        </div>
                                        <GucCalendar sessions={selectedOption.sessions ?? []} />
                                    </div>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="ai-zero-state">
                            <Alert tone="warning">
                                {result.constraintExplanation || result.blockedReason || "No clash-free timetable fits right now."}
                            </Alert>

                            {result.constraints?.length > 0 && (
                                <div className="ai-constraint-list-wrap">
                                    <h3>Verified scheduling constraints</h3>
                                    <ul className="ai-constraint-list">
                                        {result.constraints.map((item, index) => (
                                            <li key={`${item.code}-${index}`}>
                                                {item.courseCode && <span className="badge">{item.courseCode}</span>}
                                                <span>{item.message}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            {result.nextSteps?.length > 0 && (
                                <div className="ai-next-steps">
                                    <h3>Suggested next steps</h3>
                                    <ul>
                                        {result.nextSteps.map((step, index) => (
                                            <li key={index}>{step}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
