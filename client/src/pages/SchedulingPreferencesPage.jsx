import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ClipboardList, Plus, Trash2 } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import FormActions from "../components/patterns/FormActions.jsx";
import { Alert, Button, EmptyState, ErrorState, FormField, IconButton, LoadingState, useConfirm } from "../components/ui";
import useUnsavedChanges from "../hooks/useUnsavedChanges.js";
import "./SchedulingPreferencesPage.css";
import WorkspaceHeader from "../components/patterns/WorkspaceHeader.jsx";

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const TYPES = [
    ["preferred_day", "Preferred day"],
    ["avoided_day", "Avoided day"],
    ["preferred_time_range", "Preferred time"],
    ["avoided_time_range", "Avoided time"],
    ["preferred_group", "Preferred group"],
    ["desired_day_off", "Desired day off"],
];
const TIME_TYPES = ["preferred_time_range", "avoided_time_range"];
const NOTE_LIMIT = 1000;

// The key stays with a preference as it moves, so the keyboard stays on the row being reordered.
function withKey(item) {
    return { ...item, key: crypto.randomUUID() };
}

function emptyPreference(type = "preferred_day") {
    if (type === "preferred_group") return { type, groupNumber: "" };
    if (TIME_TYPES.includes(type)) return { type, day: "Monday", startTime: "09:00", endTime: "12:00" };
    return { type, day: "Monday" };
}

function serialize(item, priority) {
    if (item.type === "preferred_group") return { type: item.type, priority, groupNumber: (item.groupNumber ?? "").trim() };
    if (TIME_TYPES.includes(item.type)) return { type: item.type, priority, day: item.day, startTime: item.startTime, endTime: item.endTime };
    return { type: item.type, priority, day: item.day };
}

function snapshot(preferences, note) {
    return JSON.stringify({ note, preferences: preferences.map((item, index) => serialize(item, index + 1)) });
}

function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

function formatTerm(term) {
    return `${term.season} ${term.academicYear}`;
}

function formatDate(value) {
    return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

// Opens on the term with the nearest deadline still ahead, since that's the one the student can change.
function defaultTerm(terms) {
    const now = Date.now();
    const open = terms.filter((term) => new Date(term.advisingDeadline).getTime() >= now);
    return open.sort((a, b) => new Date(a.advisingDeadline) - new Date(b.advisingDeadline))[0] ?? terms[0];
}

function validate(preferences) {
    const errors = {};
    for (const item of preferences) {
        if (item.type === "preferred_group" && !(item.groupNumber ?? "").trim()) errors[item.key] = { groupNumber: "Enter a group number." };
        if (TIME_TYPES.includes(item.type) && (!item.startTime || !item.endTime || item.startTime >= item.endTime)) errors[item.key] = { endTime: "Must end after it starts." };
    }
    return errors;
}

export default function SchedulingPreferencesPage() {
    const confirm = useConfirm();
    const formRef = useRef(null);
    const [terms, setTerms] = useState(null);
    const [termId, setTermId] = useState("");
    const [preferences, setPreferences] = useState([]);
    const [note, setNote] = useState("");
    const [saved, setSaved] = useState(snapshot([], ""));
    const [loadError, setLoadError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [loadingTerm, setLoadingTerm] = useState(true);
    const [showErrors, setShowErrors] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [notice, setNotice] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        setLoadError("");
        axiosClient.get("/preferences/terms", { signal: controller.signal }).then(({ data }) => {
            setTerms(data.terms);
            setTermId((current) => current || defaultTerm(data.terms)?._id || "");
            if (data.terms.length === 0) setLoadingTerm(false);
        }).catch((error) => {
            if (!controller.signal.aborted) setLoadError(requestError(error, "We could not load the academic terms."));
        });
        return () => controller.abort();
    }, [reloadKey]);

    useEffect(() => {
        if (!termId) return undefined;
        const controller = new AbortController();

        async function load() {
            setLoadingTerm(true);
            setLoadError("");
            setShowErrors(false);
            setSaveError("");
            try {
                const { data } = await axiosClient.get("/preferences/me", { params: { academicTermId: termId }, signal: controller.signal });
                const items = (data.preference?.preferences ?? []).map(withKey);
                const savedNote = data.preference?.note ?? "";
                setPreferences(items);
                setNote(savedNote);
                setSaved(snapshot(items, savedNote));
            } catch (error) {
                if (!controller.signal.aborted) setLoadError(requestError(error, "We could not load your preferences."));
            } finally {
                if (!controller.signal.aborted) setLoadingTerm(false);
            }
        }

        load();
        return () => controller.abort();
    }, [reloadKey, termId]);

    const hasChanges = !loadingTerm && snapshot(preferences, note) !== saved;
    useUnsavedChanges(hasChanges && !saving);

    if (loadError && !terms) {
        return (
            <div className="preferences-page">
                <WorkspaceHeader workspace="mySchedule" title="Scheduling preferences" />
                <ErrorState message={loadError} onRetry={() => setReloadKey((key) => key + 1)} />
            </div>
        );
    }
    if (!terms) {
        return (
            <div className="preferences-page">
                <WorkspaceHeader workspace="mySchedule" title="Scheduling preferences" />
                <LoadingState label="Loading your preferences..." />
            </div>
        );
    }
    if (terms.length === 0) {
        return (
            <div className="preferences-page">
                <WorkspaceHeader workspace="mySchedule" title="Scheduling preferences" />
                <div className="card"><EmptyState icon={ClipboardList} title="No academic terms yet" description="You can add preferences once a term is open." /></div>
            </div>
        );
    }

    const selectedTerm = terms.find((term) => term._id === termId);
    const closed = selectedTerm ? Date.now() > new Date(selectedTerm.advisingDeadline).getTime() : false;
    const errors = validate(preferences);
    const visibleErrors = showErrors ? errors : {};
    const locked = closed || saving || loadingTerm;

    function change() {
        setNotice("");
        setSaveError("");
    }

    function updatePreference(key, updates) {
        change();
        setPreferences((current) => current.map((item) => (item.key === key ? { ...item, ...updates } : item)));
    }

    function movePreference(index, offset) {
        change();
        setPreferences((current) => {
            const next = [...current];
            [next[index], next[index + offset]] = [next[index + offset], next[index]];
            return next;
        });
    }

    function removePreference(key) {
        change();
        setPreferences((current) => current.filter((item) => item.key !== key));
        // The remove button is about to disappear, so keep the keyboard somewhere useful.
        requestAnimationFrame(() => formRef.current?.querySelector("[data-add-preference]")?.focus());
    }

    async function changeTerm(value) {
        if (hasChanges) {
            const confirmed = await confirm({
                title: "Discard your changes?",
                message: `Your changes for ${formatTerm(selectedTerm)} haven't been saved.`,
                confirmLabel: "Discard changes",
                danger: true,
            });
            if (!confirmed) return;
        }
        setNotice("");
        setTermId(value);
    }

    async function submit(event) {
        event.preventDefault();
        change();
        setShowErrors(true);
        if (Object.keys(errors).length > 0) {
            setSaveError("Fix the marked fields before saving.");
            requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
            return;
        }
        setSaving(true);
        try {
            const { data } = await axiosClient.put("/preferences/me", {
                academicTermId: termId,
                note,
                preferences: preferences.map((item, index) => serialize(item, index + 1)),
            });
            const items = data.preference.preferences.map(withKey);
            setPreferences(items);
            setNote(data.preference.note);
            setSaved(snapshot(items, data.preference.note));
            setShowErrors(false);
            setNotice(data.message);
        } catch (error) {
            setSaveError(requestError(error, "We could not save your preferences."));
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="preferences-page">
            <WorkspaceHeader workspace="mySchedule" title="Scheduling preferences" note="Your advisor considers these when feasible. They don't override academic or scheduling rules." />
            {notice && <Alert tone="success" onDismiss={() => setNotice("")}>{notice}</Alert>}
            {loadError && <Alert tone="error" action={<Button className="btn-sm" onClick={() => setReloadKey((key) => key + 1)}>Try again</Button>}>{loadError}</Alert>}
            {closed && <Alert tone="info">The advising deadline for {formatTerm(selectedTerm)} has passed, so these preferences can only be viewed.</Alert>}

            <form className="preferences-form" ref={formRef} noValidate onSubmit={submit}>
                <section className="card preferences-card" aria-label="Term">
                    <FormField label="Academic term" description={selectedTerm && `Advising deadline: ${formatDate(selectedTerm.advisingDeadline)}`}>
                        <select value={termId} disabled={saving} onChange={(event) => changeTerm(event.target.value)}>
                            {terms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                        </select>
                    </FormField>
                </section>

                <section className={`card preferences-card ${loadingTerm ? "is-refreshing" : ""}`} aria-labelledby="preferences-list-heading" aria-busy={loadingTerm}>
                    <div className="preferences-card-head">
                        <h2 id="preferences-list-heading">Your priorities</h2>
                        {!closed && <Button data-add-preference icon={Plus} disabled={locked} onClick={() => { change(); setPreferences((current) => [...current, withKey(emptyPreference())]); }}>Add preference</Button>}
                    </div>

                    {preferences.length === 0 ? (
                        <p className="muted">{closed ? "You didn't add any preferences for this term." : "None added. Your advisor can still prepare your schedule. Add preferences if something matters to you."}</p>
                    ) : (
                        <ol className="preferences-items">
                            {preferences.map((item, index) => {
                                const issues = visibleErrors[item.key] ?? {};
                                const name = `preference ${index + 1}`;
                                return (
                                    <li key={item.key}>
                                        <span className="preferences-rank" aria-hidden="true">{index + 1}</span>
                                        <div className="preferences-fields">
                                            <FormField label="Preference">
                                                <select value={item.type} disabled={locked} onChange={(event) => updatePreference(item.key, emptyPreference(event.target.value))}>
                                                    {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                                </select>
                                            </FormField>
                                            {item.type === "preferred_group" ? (
                                                <FormField label="Group number" error={issues.groupNumber}>
                                                    <input value={item.groupNumber ?? ""} maxLength={50} disabled={locked} onChange={(event) => updatePreference(item.key, { groupNumber: event.target.value })} />
                                                </FormField>
                                            ) : (
                                                <FormField label="Day">
                                                    <select value={item.day ?? "Monday"} disabled={locked} onChange={(event) => updatePreference(item.key, { day: event.target.value })}>
                                                        {DAYS.map((day) => <option key={day} value={day}>{day}</option>)}
                                                    </select>
                                                </FormField>
                                            )}
                                            {TIME_TYPES.includes(item.type) && <>
                                                <FormField label="From">
                                                    <input type="time" value={item.startTime ?? "09:00"} disabled={locked} onChange={(event) => updatePreference(item.key, { startTime: event.target.value })} />
                                                </FormField>
                                                <FormField label="To" error={issues.endTime}>
                                                    <input type="time" value={item.endTime ?? "12:00"} disabled={locked} onChange={(event) => updatePreference(item.key, { endTime: event.target.value })} />
                                                </FormField>
                                            </>}
                                        </div>
                                        {!closed && (
                                            <div className="preferences-row-actions">
                                                <IconButton icon={ArrowUp} label={`Move ${name} up`} disabled={locked || index === 0} onClick={() => movePreference(index, -1)} />
                                                <IconButton icon={ArrowDown} label={`Move ${name} down`} disabled={locked || index === preferences.length - 1} onClick={() => movePreference(index, 1)} />
                                                <IconButton icon={Trash2} label={`Remove ${name}`} disabled={locked} onClick={() => removePreference(item.key)} />
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </section>

                <section className="card preferences-card" aria-label="Note">
                    <FormField label="Note for your advisor" description={`Optional. ${note.length} of ${NOTE_LIMIT} characters.`}>
                        <textarea rows={3} maxLength={NOTE_LIMIT} value={note} disabled={locked} onChange={(event) => { change(); setNote(event.target.value); }} />
                    </FormField>
                </section>

                {!closed && (
                    <FormActions error={saveError}>
                        <Button variant="primary" type="submit" loading={saving} disabled={loadingTerm}>Save preferences</Button>
                    </FormActions>
                )}
            </form>
        </div>
    );
}
