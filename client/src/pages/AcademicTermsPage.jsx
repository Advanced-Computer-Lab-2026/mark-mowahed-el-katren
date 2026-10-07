import { useEffect, useState } from "react";
import { CalendarDays, Check, Pencil, Plus, RotateCcw, Save, X } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import "./AdminPages.css";

const DATE_FIELDS = [
    ["registrationStartDate", "Registration opens"],
    ["registrationEndDate", "Registration closes"],
    ["termStartDate", "Term starts"],
    ["termEndDate", "Term ends"],
    ["teachingStartDate", "Teaching starts"],
    ["teachingEndDate", "Teaching ends"],
    ["advisingDeadline", "Advising deadline"],
    ["swapDeadline", "Whole-schedule swap deadline"],
];

const EMPTY_FORM = {
    academicYear: "",
    season: "Winter",
    ...Object.fromEntries(DATE_FIELDS.map(([field]) => [field, ""])),
};

function dateInputValue(value) {
    return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function formForTerm(term) {
    return {
        academicYear: term.academicYear,
        season: term.season,
        ...Object.fromEntries(DATE_FIELDS.map(([field]) => [field, dateInputValue(term[field])])),
    };
}

function formatDate(value) {
    if (!value) return "Not set";
    return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
}

function requestError(error, fallback) {
    return error.response?.data?.message || fallback;
}

export default function AcademicTermsPage() {
    const [terms, setTerms] = useState([]);
    const [form, setForm] = useState(EMPTY_FORM);
    const [editingId, setEditingId] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    async function loadTerms() {
        setLoading(true);
        setError("");
        try {
            const { data } = await axiosClient.get("/terms");
            setTerms(data.terms || []);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load academic terms."));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadTerms();
    }, []);

    function startCreate() {
        setEditingId("");
        setForm(EMPTY_FORM);
        setError("");
        setNotice("");
    }

    function startEdit(term) {
        setEditingId(term._id);
        setForm(formForTerm(term));
        setError("");
        setNotice("");
    }

    function updateField(event) {
        const { name, value } = event.target;
        setForm((current) => ({ ...current, [name]: value }));
    }

    async function submitForm(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");

        try {
            const response = editingId
                ? await axiosClient.put(`/terms/${editingId}`, form)
                : await axiosClient.post("/terms", form);
            setNotice(response.data.message || `Academic term ${editingId ? "updated" : "created"} successfully.`);
            setEditingId("");
            setForm(EMPTY_FORM);
            await loadTerms();
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not save this academic term."));
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="admin-page">
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Academic calendar</span>
                    <h1>Academic terms</h1>
                    <p>Create terms and manage registration, advising, teaching, and schedule-swap dates.</p>
                </div>
                <button className="btn btn-outline-primary" type="button" onClick={loadTerms} disabled={loading}>
                    <RotateCcw size={16} /> Refresh
                </button>
            </div>

            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {notice && <div className="alert alert-success" role="status">{notice}</div>}

            <div className="admin-columns admin-terms-columns">
                <section className="card admin-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>Terms</h2>
                            <p>{terms.length} academic {terms.length === 1 ? "term" : "terms"}</p>
                        </div>
                        <button className="btn btn-primary" type="button" onClick={startCreate}>
                            <Plus size={16} /> New term
                        </button>
                    </div>

                    {loading ? (
                        <div className="state" role="status">Loading academic terms…</div>
                    ) : terms.length === 0 ? (
                        <div className="admin-empty">
                            <CalendarDays size={24} />
                            <strong>No academic terms yet</strong>
                            <span>Create the first term to define its important dates.</span>
                        </div>
                    ) : (
                        <div className="term-list">
                            {terms.map((term) => (
                                <article className="term-card" key={term._id}>
                                    <div className="term-card-heading">
                                        <div>
                                            <span className="badge badge-accent">{term.season}</span>
                                            <h3>{term.academicYear}</h3>
                                        </div>
                                        <button className="btn btn-outline-primary" type="button" onClick={() => startEdit(term)}>
                                            <Pencil size={15} /> Edit
                                        </button>
                                    </div>
                                    <dl className="term-date-grid">
                                        {DATE_FIELDS.map(([field, label]) => (
                                            <div key={field}>
                                                <dt>{label}</dt>
                                                <dd>{formatDate(term[field])}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                <section className="card admin-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>{editingId ? "Update academic term" : "Create academic term"}</h2>
                            <p>All dates are required and validated together.</p>
                        </div>
                        {editingId && (
                            <button className="icon-button" type="button" onClick={startCreate} aria-label="Cancel editing">
                                <X size={18} />
                            </button>
                        )}
                    </div>

                    <form className="admin-form" onSubmit={submitForm}>
                        <div className="admin-form-grid">
                            <div className="form-field">
                                <label htmlFor="academicYear">Academic year</label>
                                <input id="academicYear" name="academicYear" value={form.academicYear} onChange={updateField} placeholder="2026/2027" pattern="\d{4}/\d{4}" title="Use the format YYYY/YYYY" required />
                                <small className="field-hint">Use the format YYYY/YYYY.</small>
                            </div>
                            <div className="form-field">
                                <label htmlFor="season">Season</label>
                                <select id="season" name="season" value={form.season} onChange={updateField} required>
                                    <option value="Winter">Winter</option>
                                    <option value="Spring">Spring</option>
                                    <option value="Summer">Summer</option>
                                </select>
                            </div>
                        </div>

                        <div className="admin-date-fields">
                            {DATE_FIELDS.map(([field, label]) => (
                                <div className="form-field" key={field}>
                                    <label htmlFor={field}>{label}</label>
                                    <input id={field} name={field} type="date" value={form[field]} onChange={updateField} required />
                                </div>
                            ))}
                        </div>

                        <div className="admin-form-actions">
                            {editingId && <button className="btn" type="button" onClick={startCreate}><X size={16} /> Cancel</button>}
                            <button className="btn btn-primary" type="submit" disabled={saving}>
                                {editingId ? <Save size={16} /> : <Check size={16} />}
                                {saving ? "Saving…" : editingId ? "Save changes" : "Create term"}
                            </button>
                        </div>
                    </form>
                </section>
            </div>
        </div>
    );
}
