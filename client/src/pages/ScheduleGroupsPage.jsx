import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, Pencil, Plus, RotateCcw, Save, X } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useConfirm } from "../components/ui";
import "./AdminPages.css";
import "./ScheduleGroupsPage.css";

const SLOT_FIELDS = [
    ["lectureSlot", "Lecture"],
    ["tutorialSlot", "Tutorial"],
    ["labSlot", "Lab"],
];

const EMPTY_ENTRY = {
    offering: "",
    lectureSlot: "",
    tutorialSlot: "",
    labSlot: "",
};

const EMPTY_FORM = {
    academicTermId: "",
    major: "",
    semester: "1",
    groupNumber: "",
    status: "draft",
    entries: [],
};

function requestError(error, fallback) {
    return error.response?.data?.message || fallback;
}

function idOf(value) {
    return typeof value === "string" ? value : value?._id || "";
}

function termLabel(term) {
    return `${term.academicYear} — ${term.season}`;
}

function courseLabel(offering) {
    const course = offering?.course;
    if (!course) return "Unknown course";
    return `${course.canonicalCode} — ${course.title}`;
}

function groupTitle(group) {
    return `${group.major || "No major"} · Semester ${group.semester} · Group ${group.groupNumber}`;
}

function formForGroup(group) {
    return {
        academicTermId: idOf(group.academicTerm),
        major: group.major || "",
        semester: String(group.semester),
        groupNumber: group.groupNumber,
        status: group.status,
        entries: (group.entries || []).map((entry) => ({
            offering: idOf(entry.offering),
            lectureSlot: idOf(entry.lectureSlot),
            tutorialSlot: idOf(entry.tutorialSlot),
            labSlot: idOf(entry.labSlot),
        })),
    };
}

export default function ScheduleGroupsPage() {
    const confirm = useConfirm();
    const [terms, setTerms] = useState([]);
    const [offerings, setOfferings] = useState([]);
    const [groups, setGroups] = useState([]);
    const [selectedTermId, setSelectedTermId] = useState("");
    const [selectedGroupId, setSelectedGroupId] = useState("");
    const [form, setForm] = useState(EMPTY_FORM);
    const [editingId, setEditingId] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadingOfferings, setLoadingOfferings] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const selectedTerm = terms.find((term) => term._id === selectedTermId);
    const formTerm = terms.find((term) => term._id === form.academicTermId);
    const selectableOfferings = useMemo(
        () =>
            offerings.filter((offering) => {
                if (!offering.eligibleGroups || offering.eligibleGroups.length === 0) return true;
                return offering.eligibleGroups.some(
                    (eligible) =>
                        eligible.semester === Number(form.semester) &&
                        (eligible.major || "") === form.major
                );
            }),
        [offerings, form.major, form.semester]
    );

    async function loadTerms() {
        setError("");
        try {
            const { data } = await axiosClient.get("/schedule-groups/options");
            const nextTerms = data.terms || [];
            setTerms(nextTerms);
            setSelectedTermId((current) => current || nextTerms[0]?._id || "");
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load academic terms."));
        } finally {
            setLoading(false);
        }
    }

    async function loadGroups(termId = selectedTermId) {
        setLoading(true);
        setError("");
        try {
            const params = termId ? { academicTermId: termId } : {};
            const { data } = await axiosClient.get("/schedule-groups", { params });
            const nextGroups = data.groups || [];
            setGroups(nextGroups);
            setSelectedGroupId((current) => (nextGroups.some((group) => group._id === current) ? current : ""));
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load schedule templates."));
        } finally {
            setLoading(false);
        }
    }

    async function loadOfferings(termId) {
        if (!termId) {
            setOfferings([]);
            return;
        }
        setLoadingOfferings(true);
        setError("");
        try {
            const { data } = await axiosClient.get("/schedule-groups/options", {
                params: { academicTermId: termId },
            });
            setOfferings(data.offerings || []);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load published offerings for this term."));
            setOfferings([]);
        } finally {
            setLoadingOfferings(false);
        }
    }

    useEffect(() => {
        loadTerms();
    }, []);

    useEffect(() => {
        loadGroups(selectedTermId);
    }, [selectedTermId]);

    useEffect(() => {
        loadOfferings(form.academicTermId);
    }, [form.academicTermId]);

    function startCreate() {
        setEditingId("");
        setSelectedGroupId("");
        setForm({ ...EMPTY_FORM, academicTermId: selectedTermId });
        setError("");
        setNotice("");
    }

    function startEdit(group) {
        setEditingId(group._id);
        setSelectedGroupId(group._id);
        setForm(formForGroup(group));
        setError("");
        setNotice("");
    }

    function cancelEdit() {
        setEditingId("");
        setForm({ ...EMPTY_FORM, academicTermId: selectedTermId });
        setError("");
        setNotice("");
    }

    async function updateField(event) {
        const { name, value } = event.target;
        if (["academicTermId", "major", "semester"].includes(name) && form.entries.length > 0) {
            const confirmed = await confirm({
                title: "Remove the selected course offerings?",
                message: "Changing this value removes the course offerings currently selected for this group.",
                confirmLabel: "Change and remove",
                danger: true,
            });
            if (!confirmed) return;
        }
        setForm((current) => {
            if (name === "academicTermId") {
                return { ...current, academicTermId: value, entries: [] };
            }
            if (name === "major" || name === "semester") {
                return { ...current, [name]: value, entries: [] };
            }
            return { ...current, [name]: value };
        });
    }

    function updateEntry(index, field, value) {
        setForm((current) => ({
            ...current,
            entries: current.entries.map((entry, entryIndex) =>
                entryIndex === index
                    ? field === "offering"
                        ? { ...EMPTY_ENTRY, offering: value }
                        : { ...entry, [field]: value }
                    : entry
            ),
        }));
    }

    function addEntry() {
        setForm((current) => ({ ...current, entries: [...current.entries, { ...EMPTY_ENTRY }] }));
    }

    function removeEntry(index) {
        setForm((current) => ({
            ...current,
            entries: current.entries.filter((_, entryIndex) => entryIndex !== index),
        }));
    }

    async function submitForm(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");

        if (!form.academicTermId) {
            setError("Choose an academic term.");
            setSaving(false);
            return;
        }
        if (form.entries.some((entry) => !entry.offering || !SLOT_FIELDS.some(([field]) => entry[field]))) {
            setError("Choose an offering and at least one matching slot for every course row.");
            setSaving(false);
            return;
        }
        if (form.status === "published" && form.entries.length === 0) {
            setError("Add at least one course offering before publishing this template.");
            setSaving(false);
            return;
        }

        const payload = {
            academicTermId: form.academicTermId,
            major: form.major || null,
            semester: Number(form.semester),
            groupNumber: form.groupNumber.trim(),
            status: form.status,
            entries: form.entries.map((entry) => ({
                offering: entry.offering,
                ...Object.fromEntries(SLOT_FIELDS.map(([field]) => [field, entry[field] || null])),
            })),
        };

        try {
            const response = editingId
                ? await axiosClient.put(`/schedule-groups/${editingId}`, payload)
                : await axiosClient.post("/schedule-groups", payload);
            setNotice(response.data.message || `Schedule template ${editingId ? "updated" : "created"}.`);
            setSelectedGroupId(response.data.group?._id || selectedGroupId);
            setEditingId("");
            await loadGroups(selectedTermId);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not save this schedule template."));
        } finally {
            setSaving(false);
        }
    }

    function slotSummary(entry, field) {
        const offering = typeof entry.offering === "object"
            ? entry.offering
            : offerings.find((item) => item._id === entry.offering);
        const slotId = idOf(entry[field]);
        const slot = offering?.slots?.find((item) => item._id === slotId);
        return slot ? `${slot.day}, ${slot.startTime}–${slot.endTime} · ${slot.room}` : "";
    }

    return (
        <div className="admin-page schedule-groups-page">
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Coordinator tools</span>
                    <h1>Standard schedule templates</h1>
                    <p>Create and maintain the standard weekly schedules used for normal-student group assignments.</p>
                </div>
                <div className="schedule-groups-toolbar-actions">
                    <button className="btn btn-outline-primary" type="button" onClick={() => loadGroups()} disabled={loading}>
                        <RotateCcw size={16} /> Refresh
                    </button>
                    <button className="btn btn-primary" type="button" onClick={startCreate}>
                        <Plus size={16} /> New template
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {notice && <div className="alert alert-success" role="status">{notice}</div>}

            <div className="admin-columns schedule-groups-columns">
                <section className="card admin-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>Templates</h2>
                            <p>{groups.length} {groups.length === 1 ? "group" : "groups"}{selectedTerm ? ` · ${termLabel(selectedTerm)}` : ""}</p>
                        </div>
                        <label className="schedule-filter">
                            <span>Term</span>
                            <select
                                aria-label="Filter templates by academic term"
                                value={selectedTermId}
                                onChange={(event) => setSelectedTermId(event.target.value)}
                            >
                                <option value="">All terms</option>
                                {terms.map((term) => <option key={term._id} value={term._id}>{termLabel(term)}</option>)}
                            </select>
                        </label>
                    </div>

                    {loading ? (
                        <div className="state" role="status">Loading schedule templates…</div>
                    ) : groups.length === 0 ? (
                        <div className="admin-empty">
                            <CalendarDays size={24} />
                            <strong>No templates found</strong>
                            <span>Create a draft template and add published offerings for a term.</span>
                        </div>
                    ) : (
                        <div className="schedule-group-list">
                            {groups.map((group) => (
                                <article className={`schedule-group-card ${selectedGroupId === group._id ? "schedule-group-selected" : ""}`} key={group._id}>
                                    <div className="schedule-group-card-heading">
                                        <button
                                            className="course-row-button"
                                            type="button"
                                            onClick={() => setSelectedGroupId(group._id)}
                                        >
                                            <strong>{groupTitle(group)}</strong>
                                            <span>{group.academicTerm ? termLabel(group.academicTerm) : "Term unavailable"}</span>
                                        </button>
                                        <span className={`badge ${group.status === "published" ? "badge-success" : "badge-warning"}`}>
                                            {group.status}
                                        </span>
                                    </div>
                                    <div className="schedule-group-card-footer">
                                        <span>{group.entries?.length || 0} courses</span>
                                        <button className="btn btn-outline-primary" type="button" onClick={() => startEdit(group)}>
                                            <Pencil size={15} /> Edit
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                <section className="card admin-panel schedule-template-editor">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>{editingId ? "Edit template" : "Create template"}</h2>
                            <p>Choose the group and the published course-offering slots it will use.</p>
                            <small className="field-hint">Templates cannot be edited after students are assigned; reassign them first.</small>
                        </div>
                        {editingId && (
                            <button className="icon-button" type="button" onClick={cancelEdit} aria-label="Cancel editing">
                                <X size={18} />
                            </button>
                        )}
                    </div>

                    <form className="admin-form" onSubmit={submitForm}>
                        <div className="admin-form-grid">
                            <div className="form-field">
                                <label htmlFor="templateTerm">Academic term</label>
                                <select id="templateTerm" name="academicTermId" value={form.academicTermId} onChange={updateField} required>
                                    <option value="">Choose a term</option>
                                    {terms.map((term) => <option key={term._id} value={term._id}>{termLabel(term)}</option>)}
                                </select>
                            </div>
                            <div className="form-field">
                                <label htmlFor="templateMajor">Major</label>
                                <select id="templateMajor" name="major" value={form.major} onChange={updateField} required>
                                    <option value="">No major (early semesters)</option>
                                    <option value="CS">CS</option>
                                    <option value="DMET">DMET</option>
                                </select>
                            </div>
                            <div className="form-field">
                                <label htmlFor="templateSemester">Semester</label>
                                <select id="templateSemester" name="semester" value={form.semester} onChange={updateField} required>
                                    {Array.from({ length: 10 }, (_, index) => index + 1).map((semester) => (
                                        <option key={semester} value={semester}>Semester {semester}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-field">
                                <label htmlFor="templateGroupNumber">Study group</label>
                                <input id="templateGroupNumber" name="groupNumber" value={form.groupNumber} onChange={updateField} maxLength={40} placeholder="e.g. 1" required />
                            </div>
                            <div className="form-field">
                                <label htmlFor="templateStatus">Template status</label>
                                <select id="templateStatus" name="status" value={form.status} onChange={updateField}>
                                    <option value="draft">Draft</option>
                                    <option value="published">Published</option>
                                </select>
                                <small className="field-hint">Only published templates can be assigned to students.</small>
                            </div>
                        </div>

                        <fieldset className="admin-fieldset schedule-entries-fieldset">
                            <legend>Course offerings and slots</legend>
                            {form.entries.length === 0 ? (
                                <p className="schedule-entries-empty">No course offerings added yet.</p>
                            ) : form.entries.map((entry, index) => {
                                const offering = offerings.find((item) => item._id === entry.offering);
                                const usedOfferings = new Set(form.entries.filter((_, entryIndex) => entryIndex !== index).map((item) => item.offering));
                                const options = selectableOfferings.filter((item) => !usedOfferings.has(item._id) || item._id === entry.offering);
                                return (
                                    <div className="schedule-entry-editor" key={`${editingId || "new"}-${index}`}>
                                        <div className="schedule-entry-heading">
                                            <strong>Course {index + 1}</strong>
                                            <button className="icon-button" type="button" onClick={() => removeEntry(index)} aria-label={`Remove course ${index + 1}`}>
                                                <X size={17} />
                                            </button>
                                        </div>
                                        <div className="form-field">
                                            <label htmlFor={`entryOffering-${index}`}>Published offering</label>
                                            <select id={`entryOffering-${index}`} value={entry.offering} onChange={(event) => updateEntry(index, "offering", event.target.value)} required>
                                                <option value="">Choose an eligible offering</option>
                                                {options.map((item) => <option key={item._id} value={item._id}>{courseLabel(item)}</option>)}
                                            </select>
                                        </div>
                                        {offering && (
                                            <div className="admin-form-grid schedule-slot-selects">
                                                {SLOT_FIELDS.map(([field, label]) => {
                                                    const slots = offering.slots?.filter((slot) => slot.type === field.replace("Slot", ""));
                                                    return (
                                                        <div className="form-field" key={field}>
                                                            <label htmlFor={`${field}-${index}`}>{label} slot</label>
                                                            <select id={`${field}-${index}`} value={entry[field]} onChange={(event) => updateEntry(index, field, event.target.value)}>
                                                                <option value="">No {label.toLowerCase()}</option>
                                                                {slots?.map((slot) => (
                                                                    <option key={slot._id} value={slot._id}>
                                                                        Group {slot.groupNumber} · {slot.day} {slot.startTime}–{slot.endTime} · {slot.room}
                                                                    </option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                            <button className="btn btn-outline-primary" type="button" onClick={addEntry} disabled={!form.academicTermId || loadingOfferings || selectableOfferings.length === 0}>
                                <Plus size={15} /> Add course
                            </button>
                            {loadingOfferings && <small className="field-hint">Loading published offerings…</small>}
                            {form.academicTermId && !loadingOfferings && selectableOfferings.length === 0 && (
                                <small className="field-hint">
                                    No published offerings are eligible for this term, major, and semester. Add a matching eligible group and publish the offering in course offering management.
                                </small>
                            )}
                        </fieldset>

                        <div className="admin-form-actions">
                            {editingId && <button className="btn btn-outline-primary" type="button" onClick={cancelEdit} disabled={saving}>Cancel</button>}
                            <button className="btn btn-primary" type="submit" disabled={saving || loadingOfferings || !formTerm}>
                                {saving ? <><Check size={16} /> Saving…</> : <><Save size={16} /> {editingId ? "Save changes" : "Create template"}</>}
                            </button>
                        </div>
                    </form>
                </section>

                {selectedGroupId && !editingId && (
                    <section className="card admin-panel schedule-group-detail">
                        {(() => {
                            const group = groups.find((item) => item._id === selectedGroupId);
                            if (!group) return null;
                            return (
                                <>
                                    <div className="admin-panel-heading">
                                        <div>
                                            <h2>{groupTitle(group)}</h2>
                                            <p>{group.academicTerm ? termLabel(group.academicTerm) : "Term unavailable"}</p>
                                        </div>
                                        <button className="btn btn-outline-primary" type="button" onClick={() => startEdit(group)}>
                                            <Pencil size={15} /> Edit template
                                        </button>
                                    </div>
                                    {group.entries?.length ? (
                                        <div className="schedule-detail-courses">
                                            {group.entries.map((entry, index) => (
                                                <article className="schedule-detail-course" key={`${idOf(entry.offering)}-${index}`}>
                                                    <strong>{courseLabel(entry.offering)}</strong>
                                                    <ul>
                                                        {SLOT_FIELDS.map(([field, label]) => {
                                                            const summary = slotSummary(entry, field);
                                                            return summary ? <li key={field}><span>{label}</span>{summary}</li> : null;
                                                        })}
                                                    </ul>
                                                </article>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="admin-empty"><span>This draft has no course offerings yet.</span></div>
                                    )}
                                </>
                            );
                        })()}
                    </section>
                )}
            </div>
        </div>
    );
}
