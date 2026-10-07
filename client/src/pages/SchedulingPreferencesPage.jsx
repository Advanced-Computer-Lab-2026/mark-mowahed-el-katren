import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import "./SchedulingPreferencesPage.css";

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const TYPES = [
    ["preferred_day", "Preferred day"],
    ["avoided_day", "Avoided day"],
    ["preferred_time_range", "Preferred time"],
    ["avoided_time_range", "Avoided time"],
    ["preferred_group", "Preferred group"],
    ["desired_day_off", "Desired day off"],
];
function emptyPreference(type = "preferred_day") {
    if (type === "preferred_group") return { type, groupNumber: "" };
    if (["preferred_time_range", "avoided_time_range"].includes(type)) {
        return { type, day: "Monday", startTime: "09:00", endTime: "12:00" };
    }
    return { type, day: "Monday" };
}

function serializePreference(item, priority) {
    if (item.type === "preferred_group") {
        return { type: item.type, priority, groupNumber: item.groupNumber };
    }
    if (["preferred_time_range", "avoided_time_range"].includes(item.type)) {
        return {
            type: item.type,
            priority,
            day: item.day,
            startTime: item.startTime,
            endTime: item.endTime,
        };
    }
    return { type: item.type, priority, day: item.day };
}

function formatDate(value) {
    return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

export default function SchedulingPreferencesPage() {
    const [terms, setTerms] = useState([]);
    const [termId, setTermId] = useState("");
    const [preferences, setPreferences] = useState([]);
    const [note, setNote] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const selectedTerm = useMemo(() => terms.find((term) => term._id === termId) ?? null, [terms, termId]);
    const deadlinePassed = selectedTerm ? Date.now() > new Date(selectedTerm.advisingDeadline).getTime() : false;

    useEffect(() => {
        let cancelled = false;
        async function loadTerms() {
            setLoading(true);
            setError("");
            try {
                const { data } = await axiosClient.get("/preferences/terms");
                if (cancelled) return;
                const availableTerms = data.terms ?? [];
                setTerms(availableTerms);
                setTermId((current) => current || availableTerms[0]?._id || "");
                if (!availableTerms.length) setError("No academic terms are available yet.");
            } catch (requestError) {
                if (!cancelled) setError(requestError.response?.data?.message || "Could not load academic terms.");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        loadTerms();
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (!termId) return;
        let cancelled = false;
        async function loadPreferences() {
            setLoading(true);
            setError("");
            setNotice("");
            try {
                const { data } = await axiosClient.get("/preferences/me", { params: { academicTermId: termId } });
                if (cancelled) return;
                setPreferences(data.preference?.preferences ?? []);
                setNote(data.preference?.note ?? "");
            } catch (requestError) {
                if (!cancelled) setError(requestError.response?.data?.message || "Could not load your preferences.");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        loadPreferences();
        return () => { cancelled = true; };
    }, [termId]);

    function updatePreference(index, updates) {
        setPreferences((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...updates } : item));
    }

    function movePreference(index, offset) {
        setPreferences((current) => {
            const next = [...current];
            const targetIndex = index + offset;
            if (targetIndex < 0 || targetIndex >= next.length) return current;
            [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
            return next;
        });
    }

    async function savePreferences(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");
        try {
            const payload = {
                academicTermId: termId,
                note,
                preferences: preferences.map((item, index) => serializePreference(item, index + 1)),
            };
            const { data } = await axiosClient.put("/preferences/me", payload);
            setPreferences(data.preference.preferences);
            setNote(data.preference.note);
            setNotice(data.message);
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not save your preferences.");
        } finally {
            setSaving(false);
        }
    }

    if (loading && terms.length === 0) return <div className="state">Loading scheduling preferences…</div>;

    return (
        <section className="preferences-page">
            <header className="preferences-heading">
                <div>
                    <span className="preferences-eyebrow">Advising</span>
                    <h1>Scheduling preferences</h1>
                    <p>Tell your advisor what matters most when they prepare your draft schedule.</p>
                </div>
                <span className="badge badge-accent">Advisory only</span>
            </header>

            {error && <div className="preferences-message preferences-error" role="alert">{error}</div>}
            {notice && <div className="preferences-message preferences-success" role="status">{notice}</div>}

            {terms.length > 0 && <form className="preferences-form" onSubmit={savePreferences}>
                <div className="card preferences-term-card">
                    <label className="preferences-label" htmlFor="preference-term">Academic term</label>
                    <select id="preference-term" value={termId} onChange={(event) => setTermId(event.target.value)} disabled={loading || saving}>
                        {terms.map((term) => <option key={term._id} value={term._id}>{term.academicYear} · {term.season}</option>)}
                    </select>
                    {selectedTerm && <p className="muted">Advising deadline: {formatDate(selectedTerm.advisingDeadline)}</p>}
                </div>

                {deadlinePassed && <div className="preferences-message preferences-warning" role="status">The advising deadline has passed. Your saved preferences are shown read-only.</div>}

                <div className="card preferences-list-card">
                    <div className="preferences-section-heading">
                        <div><h2>Your priorities</h2><p className="muted">Use the arrows to rank each preference. Higher items have higher priority.</p></div>
                        <button className="btn btn-outline-primary" type="button" onClick={() => setPreferences((current) => [...current, emptyPreference()])} disabled={deadlinePassed || saving}>
                            <Plus size={16} /> Add preference
                        </button>
                    </div>

                    {preferences.length === 0 && <p className="preferences-empty">No preferences added. Your advisor can still prepare a schedule for you.</p>}
                    <ol className="preferences-items">
                        {preferences.map((item, index) => <li className="preferences-item" key={`${index}-${item.type}`}>
                            <span className="preferences-rank">{index + 1}</span>
                            <div className="preferences-item-fields">
                                <label className="preferences-label">Preference
                                    <select value={item.type} onChange={(event) => updatePreference(index, emptyPreference(event.target.value))} disabled={deadlinePassed || saving}>
                                        {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                    </select>
                                </label>
                                {item.type === "preferred_group" ? <label className="preferences-label">Group number
                                    <input value={item.groupNumber ?? ""} onChange={(event) => updatePreference(index, { groupNumber: event.target.value })} maxLength={50} placeholder="e.g. G3" disabled={deadlinePassed || saving} />
                                </label> : <>
                                    <label className="preferences-label">Day
                                        <select value={item.day ?? "Monday"} onChange={(event) => updatePreference(index, { day: event.target.value })} disabled={deadlinePassed || saving}>
                                            {DAYS.map((day) => <option key={day} value={day}>{day}</option>)}
                                        </select>
                                    </label>
                                    {["preferred_time_range", "avoided_time_range"].includes(item.type) && <div className="preferences-time-fields">
                                        <label className="preferences-label">From<input type="time" value={item.startTime ?? "09:00"} onChange={(event) => updatePreference(index, { startTime: event.target.value })} disabled={deadlinePassed || saving} /></label>
                                        <label className="preferences-label">To<input type="time" value={item.endTime ?? "12:00"} onChange={(event) => updatePreference(index, { endTime: event.target.value })} disabled={deadlinePassed || saving} /></label>
                                    </div>}
                                </>}
                            </div>
                            <div className="preferences-item-actions">
                                <button className="btn btn-outline-primary" type="button" aria-label="Move preference up" onClick={() => movePreference(index, -1)} disabled={index === 0 || deadlinePassed || saving}><ArrowUp size={16} /></button>
                                <button className="btn btn-outline-primary" type="button" aria-label="Move preference down" onClick={() => movePreference(index, 1)} disabled={index === preferences.length - 1 || deadlinePassed || saving}><ArrowDown size={16} /></button>
                                <button className="btn btn-outline-primary" type="button" aria-label="Remove preference" onClick={() => setPreferences((current) => current.filter((_, itemIndex) => itemIndex !== index))} disabled={deadlinePassed || saving}><Trash2 size={16} /></button>
                            </div>
                        </li>)}
                    </ol>
                </div>

                <div className="card preferences-note-card">
                    <label className="preferences-label" htmlFor="preference-note">Optional note</label>
                    <textarea id="preference-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} rows={4} placeholder="Add context that may help your advisor." disabled={deadlinePassed || saving} />
                    <span className="muted">{note.length}/1000</span>
                </div>

                <div className="preferences-footer">
                    <p className="muted">Preferences are considered when feasible and do not override academic or scheduling rules.</p>
                    <button className="btn btn-primary" type="submit" disabled={deadlinePassed || saving || loading || !termId}>
                        <Save size={16} /> {saving ? "Saving…" : "Save preferences"}
                    </button>
                </div>
            </form>}
        </section>
    );
}
