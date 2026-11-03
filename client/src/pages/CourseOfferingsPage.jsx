import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight, Eye, EyeOff, Layers, Pencil, Plus, RotateCcw, Save, Trash2, X } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useConfirm } from "../components/ui";
import "./AdminPages.css";

const SLOT_TYPES = [
    ["lecture", "Lecture"],
    ["tutorial", "Tutorial"],
    ["lab", "Lab"],
];

const SLOT_DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const EMPTY_SLOT = {
    type: "lecture",
    groupNumber: "",
    day: "Saturday",
    startTime: "08:15",
    endTime: "09:45",
    room: "",
    maxCapacity: "30",
};

const EMPTY_GROUP = { major: "", semester: "1" };

const EMPTY_FORM = {
    courseId: "",
    eligibleGroups: [],
    slots: [{ ...EMPTY_SLOT }],
};

function requestError(error, fallback) {
    return error.response?.data?.message || fallback;
}

function formForOffering(offering) {
    return {
        courseId: offering.course?._id || offering.course || "",
        eligibleGroups: (offering.eligibleGroups || []).map((group) => ({
            major: group.major || "",
            semester: String(group.semester),
        })),
        slots: (offering.slots || []).map((slot) => ({
            _id: slot._id,
            type: slot.type,
            groupNumber: slot.groupNumber,
            day: slot.day,
            startTime: slot.startTime,
            endTime: slot.endTime,
            room: slot.room,
            maxCapacity: String(slot.maxCapacity),
        })),
    };
}

function termLabel(term) {
    return `${term.academicYear} — ${term.season}`;
}

function courseLabel(course) {
    if (!course) return "Unknown course";
    return `${course.canonicalCode} — ${course.title}`;
}

function groupLabel(group) {
    return `${group.major || "All majors"} · Semester ${group.semester}`;
}

function remainingCapacity(slot) {
    return slot.remainingCapacity ?? slot.maxCapacity - slot.assignedCount;
}

export default function CourseOfferingsPage() {
    const confirm = useConfirm();
    const [terms, setTerms] = useState([]);
    const [courses, setCourses] = useState([]);
    const [offerings, setOfferings] = useState([]);
    const [selectedTermId, setSelectedTermId] = useState("");
    const [expandedId, setExpandedId] = useState("");
    const [form, setForm] = useState(EMPTY_FORM);
    const [editingId, setEditingId] = useState("");
    const [formOpen, setFormOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    async function loadReferenceData() {
        setError("");
        try {
            const [termsResponse, coursesResponse] = await Promise.all([
                axiosClient.get("/terms"),
                axiosClient.get("/courses"),
            ]);
            const nextTerms = termsResponse.data.terms || [];
            setTerms(nextTerms);
            setCourses(coursesResponse.data.courses || []);
            setSelectedTermId((current) => current || nextTerms[0]?._id || "");
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load academic terms and courses."));
        } finally {
            setLoading(false);
        }
    }

    async function loadOfferings(termId) {
        if (!termId) {
            setOfferings([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        setError("");
        try {
            const { data } = await axiosClient.get("/offerings", { params: { academicTermId: termId } });
            setOfferings(data.offerings || []);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load course offerings for this term."));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadReferenceData();
    }, []);

    useEffect(() => {
        loadOfferings(selectedTermId);
    }, [selectedTermId]);

    function startCreate() {
        setEditingId("");
        setForm(EMPTY_FORM);
        setFormOpen(true);
        setError("");
        setNotice("");
    }

    function startEdit(offering) {
        setEditingId(offering._id);
        setForm(formForOffering(offering));
        setFormOpen(true);
        setError("");
        setNotice("");
    }

    function closeForm() {
        setEditingId("");
        setForm(EMPTY_FORM);
        setFormOpen(false);
    }

    function updateField(event) {
        const { name, value } = event.target;
        setForm((current) => ({ ...current, [name]: value }));
    }

    function updateSlot(index, field, value) {
        setForm((current) => ({
            ...current,
            slots: current.slots.map((slot, slotIndex) => (slotIndex === index ? { ...slot, [field]: value } : slot)),
        }));
    }

    function addSlot() {
        setForm((current) => ({ ...current, slots: [...current.slots, { ...EMPTY_SLOT }] }));
    }

    function removeSlotRow(index) {
        setForm((current) => ({ ...current, slots: current.slots.filter((_, slotIndex) => slotIndex !== index) }));
    }

    function updateGroup(index, field, value) {
        setForm((current) => ({
            ...current,
            eligibleGroups: current.eligibleGroups.map((group, groupIndex) =>
                groupIndex === index ? { ...group, [field]: value } : group
            ),
        }));
    }

    function addGroup() {
        setForm((current) => ({ ...current, eligibleGroups: [...current.eligibleGroups, { ...EMPTY_GROUP }] }));
    }

    function removeGroupRow(index) {
        setForm((current) => ({
            ...current,
            eligibleGroups: current.eligibleGroups.filter((_, groupIndex) => groupIndex !== index),
        }));
    }

    async function submitForm(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");

        const eligibleGroups = form.eligibleGroups.map((group) => ({
            major: group.major || null,
            semester: Number(group.semester),
        }));

        const slots = form.slots.map((slot) => ({
            ...(slot._id ? { _id: slot._id } : {}),
            type: slot.type,
            groupNumber: slot.groupNumber.trim(),
            day: slot.day,
            startTime: slot.startTime,
            endTime: slot.endTime,
            room: slot.room.trim(),
            maxCapacity: Number(slot.maxCapacity),
        }));

        try {
            const response = editingId
                ? await axiosClient.put(`/offerings/${editingId}`, { eligibleGroups, slots })
                : await axiosClient.post("/offerings", {
                    courseId: form.courseId,
                    academicTermId: selectedTermId,
                    eligibleGroups,
                    slots,
                });
            setNotice(response.data.message || `Course offering ${editingId ? "updated" : "created"} successfully.`);
            closeForm();
            await loadOfferings(selectedTermId);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not save this course offering."));
        } finally {
            setSaving(false);
        }
    }

    async function togglePublished(offering) {
        setError("");
        setNotice("");
        const action = offering.isPublished ? "unpublish" : "publish";
        try {
            const { data } = await axiosClient.put(`/offerings/${offering._id}/${action}`);
            setNotice(data.message || `Course offering ${action}ed successfully.`);
            await loadOfferings(selectedTermId);
        } catch (requestFailure) {
            setError(requestError(requestFailure, `We could not ${action} this course offering.`));
        }
    }

    async function deleteOffering(offering) {
        const confirmed = await confirm({
            title: `Delete the offering for ${courseLabel(offering.course)}?`,
            message: "This cannot be undone.",
            confirmLabel: "Delete offering",
            danger: true,
        });
        if (!confirmed) return;

        setError("");
        setNotice("");
        try {
            await axiosClient.delete(`/offerings/${offering._id}`);
            setNotice("Course offering deleted successfully.");
            if (expandedId === offering._id) setExpandedId("");
            if (editingId === offering._id) closeForm();
            await loadOfferings(selectedTermId);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not delete this course offering."));
        }
    }

    async function deleteSlot(offering, slot) {
        const confirmed = await confirm({
            title: `Delete this ${slot.type} slot?`,
            message: `Group ${slot.groupNumber}, ${slot.day} at ${slot.startTime} will be removed from this offering.`,
            confirmLabel: "Delete slot",
            danger: true,
        });
        if (!confirmed) return;

        setError("");
        setNotice("");
        try {
            const { data } = await axiosClient.delete(`/offerings/${offering._id}/slots/${slot._id}`);
            setNotice(data.message || "Slot deleted successfully.");
            await loadOfferings(selectedTermId);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not delete this slot."));
        }
    }

    const selectedTerm = terms.find((term) => term._id === selectedTermId) || null;

    return (
        <div className="admin-page">
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Term planning</span>
                    <h1>Course offerings</h1>
                    <p>Publish the courses delivered in each academic term, with their lecture, tutorial, and lab slots.</p>
                </div>
                <button className="btn btn-outline-primary" type="button" onClick={() => loadOfferings(selectedTermId)} disabled={loading || !selectedTermId}>
                    <RotateCcw size={16} /> Refresh
                </button>
            </div>

            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {notice && <div className="alert alert-success" role="status">{notice}</div>}

            <div className="admin-catalog-toolbar card">
                <label className="catalog-filter">
                    <span>Academic term</span>
                    <select
                        className="form-control"
                        value={selectedTermId}
                        onChange={(event) => {
                            setSelectedTermId(event.target.value);
                            setExpandedId("");
                            closeForm();
                        }}
                        disabled={terms.length === 0}
                    >
                        {terms.length === 0 && <option value="">No academic terms yet</option>}
                        {terms.map((term) => (
                            <option value={term._id} key={term._id}>{termLabel(term)}</option>
                        ))}
                    </select>
                </label>
                <button className="btn btn-primary" type="button" onClick={startCreate} disabled={!selectedTermId || courses.length === 0}>
                    <Plus size={16} /> Add offering
                </button>
            </div>

            <div className="admin-columns admin-terms-columns">
                <section className="card admin-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>Offerings</h2>
                            <p>
                                {selectedTerm ? `${offerings.length} ${offerings.length === 1 ? "offering" : "offerings"} in ${termLabel(selectedTerm)}` : "Select an academic term"}
                            </p>
                        </div>
                    </div>

                    {loading ? (
                        <div className="state" role="status">Loading course offerings…</div>
                    ) : !selectedTermId ? (
                        <div className="admin-empty">
                            <Layers size={24} />
                            <strong>No academic terms yet</strong>
                            <span>Create an academic term before adding course offerings.</span>
                        </div>
                    ) : offerings.length === 0 ? (
                        <div className="admin-empty">
                            <Layers size={24} />
                            <strong>No offerings in this term</strong>
                            <span>Add the first course offering to start building this term's timetable.</span>
                        </div>
                    ) : (
                        <div className="offering-list">
                            {offerings.map((offering) => {
                                const expanded = expandedId === offering._id;
                                return (
                                    <article className="offering-card" key={offering._id}>
                                        <div className="offering-card-heading">
                                            <div>
                                                <span className={`badge ${offering.isPublished ? "badge-success" : "badge-warning"}`}>
                                                    {offering.isPublished ? "Published" : "Unpublished"}
                                                </span>
                                                <h3 className="mono">{offering.course?.canonicalCode || "Unknown course"}</h3>
                                                <p>{offering.course?.title}</p>
                                            </div>
                                            <button
                                                className="icon-button"
                                                type="button"
                                                onClick={() => setExpandedId(expanded ? "" : offering._id)}
                                                aria-expanded={expanded}
                                                aria-label={expanded ? "Hide slots" : "Show slots"}
                                            >
                                                {expanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                                            </button>
                                        </div>

                                        <dl className="offering-meta-grid">
                                            <div>
                                                <dt>Slots</dt>
                                                <dd>{offering.slots?.length || 0}</dd>
                                            </div>
                                            <div>
                                                <dt>Instructors</dt>
                                                <dd>
                                                    {offering.instructors?.length
                                                        ? offering.instructors.map((instructor) => instructor.fullName || instructor).join(", ")
                                                        : "None assigned"}
                                                </dd>
                                            </div>
                                            <div className="offering-meta-wide">
                                                <dt>Eligible groups</dt>
                                                <dd>
                                                    {offering.eligibleGroups?.length
                                                        ? offering.eligibleGroups.map(groupLabel).join(" · ")
                                                        : "No restriction"}
                                                </dd>
                                            </div>
                                        </dl>

                                        {expanded && (
                                            offering.slots?.length ? (
                                                <div className="admin-table-wrap">
                                                    <table className="table admin-table offering-slot-table">
                                                        <thead>
                                                            <tr><th>Type</th><th>Group</th><th>Day</th><th>Time</th><th>Room</th><th>Seats</th><th><span className="sr-only">Actions</span></th></tr>
                                                        </thead>
                                                        <tbody>
                                                            {offering.slots.map((slot) => (
                                                                <tr key={slot._id}>
                                                                    <td><span className="badge">{slot.type}</span></td>
                                                                    <td>{slot.groupNumber}</td>
                                                                    <td>{slot.day}</td>
                                                                    <td className="mono">{slot.startTime}–{slot.endTime}</td>
                                                                    <td>{slot.room}</td>
                                                                    <td>{remainingCapacity(slot)} / {slot.maxCapacity} free</td>
                                                                    <td>
                                                                        <button
                                                                            className="icon-button admin-danger-button"
                                                                            type="button"
                                                                            onClick={() => deleteSlot(offering, slot)}
                                                                            aria-label={`Delete ${slot.type} slot for group ${slot.groupNumber}`}
                                                                        >
                                                                            <Trash2 size={15} />
                                                                        </button>
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            ) : (
                                                <p className="field-hint">This offering has no slots.</p>
                                            )
                                        )}

                                        <div className="admin-form-actions">
                                            <button className="btn btn-outline-primary" type="button" onClick={() => togglePublished(offering)}>
                                                {offering.isPublished ? <><EyeOff size={15} /> Unpublish</> : <><Eye size={15} /> Publish</>}
                                            </button>
                                            <button className="btn btn-outline-primary" type="button" onClick={() => startEdit(offering)}>
                                                <Pencil size={15} /> Edit
                                            </button>
                                            <button className="btn admin-danger-button" type="button" onClick={() => deleteOffering(offering)}>
                                                <Trash2 size={15} /> Delete
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>

                <section className="card admin-panel">
                    {formOpen ? (
                        <>
                            <div className="admin-panel-heading">
                                <div>
                                    <h2>{editingId ? "Update course offering" : "Create course offering"}</h2>
                                    <p>
                                        {editingId
                                            ? "Slots are replaced by what you save here; existing slots keep their assigned students."
                                            : selectedTerm ? `This offering will be created in ${termLabel(selectedTerm)}.` : ""}
                                    </p>
                                </div>
                                <button className="icon-button" type="button" onClick={closeForm} aria-label="Cancel editing">
                                    <X size={18} />
                                </button>
                            </div>

                            <form className="admin-form" onSubmit={submitForm}>
                                <div className="form-field">
                                    <label htmlFor="courseId">Course</label>
                                    <select id="courseId" name="courseId" value={form.courseId} onChange={updateField} required disabled={Boolean(editingId)}>
                                        <option value="">Select a course</option>
                                        {courses.map((course) => (
                                            <option value={course._id} key={course._id}>{courseLabel(course)}</option>
                                        ))}
                                    </select>
                                    <small className="field-hint">
                                        {editingId
                                            ? "An offering cannot be moved to a different course."
                                            : "The course's offering season must allow this term's season."}
                                    </small>
                                </div>

                                <fieldset className="admin-fieldset">
                                    <legend>Eligible groups (optional)</legend>
                                    {form.eligibleGroups.length === 0 ? (
                                        <p className="field-hint">No restriction — every major and semester may take this offering.</p>
                                    ) : (
                                        form.eligibleGroups.map((group, index) => (
                                            <div className="repeatable-row" key={index}>
                                                <div className="form-field">
                                                    <label htmlFor={`group-major-${index}`}>Major</label>
                                                    <select id={`group-major-${index}`} value={group.major} onChange={(event) => updateGroup(index, "major", event.target.value)}>
                                                        <option value="">All majors</option>
                                                        <option value="CS">CS</option>
                                                        <option value="DMET">DMET</option>
                                                    </select>
                                                </div>
                                                <div className="form-field">
                                                    <label htmlFor={`group-semester-${index}`}>Semester</label>
                                                    <select id={`group-semester-${index}`} value={group.semester} onChange={(event) => updateGroup(index, "semester", event.target.value)}>
                                                        {Array.from({ length: 10 }, (_, offset) => offset + 1).map((semester) => (
                                                            <option value={semester} key={semester}>Semester {semester}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <button className="icon-button admin-danger-button" type="button" onClick={() => removeGroupRow(index)} aria-label={`Remove eligible group ${index + 1}`}>
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                        ))
                                    )}
                                    <button className="btn btn-outline-primary" type="button" onClick={addGroup}>
                                        <Plus size={15} /> Add eligible group
                                    </button>
                                </fieldset>

                                <fieldset className="admin-fieldset">
                                    <legend>Slots</legend>
                                    {form.slots.map((slot, index) => (
                                        <div className="slot-row" key={slot._id || index}>
                                            <div className="slot-row-heading">
                                                <strong>Slot {index + 1}{slot._id ? "" : " (new)"}</strong>
                                                <button
                                                    className="icon-button admin-danger-button"
                                                    type="button"
                                                    onClick={() => removeSlotRow(index)}
                                                    disabled={form.slots.length === 1}
                                                    aria-label={`Remove slot ${index + 1}`}
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </div>
                                            <div className="admin-form-grid">
                                                <div className="form-field">
                                                    <label htmlFor={`slot-type-${index}`}>Type</label>
                                                    <select id={`slot-type-${index}`} value={slot.type} onChange={(event) => updateSlot(index, "type", event.target.value)} required>
                                                        {SLOT_TYPES.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
                                                    </select>
                                                </div>
                                                <div className="form-field">
                                                    <label htmlFor={`slot-group-${index}`}>Group number</label>
                                                    <input id={`slot-group-${index}`} value={slot.groupNumber} onChange={(event) => updateSlot(index, "groupNumber", event.target.value)} placeholder="1" required />
                                                </div>
                                                <div className="form-field">
                                                    <label htmlFor={`slot-day-${index}`}>Day</label>
                                                    <select id={`slot-day-${index}`} value={slot.day} onChange={(event) => updateSlot(index, "day", event.target.value)} required>
                                                        {SLOT_DAYS.map((day) => <option value={day} key={day}>{day}</option>)}
                                                    </select>
                                                </div>
                                                <div className="form-field">
                                                    <label htmlFor={`slot-room-${index}`}>Room</label>
                                                    <input id={`slot-room-${index}`} value={slot.room} onChange={(event) => updateSlot(index, "room", event.target.value)} placeholder="C7.01" required />
                                                </div>
                                                <div className="form-field">
                                                    <label htmlFor={`slot-start-${index}`}>Start time</label>
                                                    <input id={`slot-start-${index}`} type="time" value={slot.startTime} onChange={(event) => updateSlot(index, "startTime", event.target.value)} required />
                                                </div>
                                                <div className="form-field">
                                                    <label htmlFor={`slot-end-${index}`}>End time</label>
                                                    <input id={`slot-end-${index}`} type="time" value={slot.endTime} onChange={(event) => updateSlot(index, "endTime", event.target.value)} required />
                                                </div>
                                                <div className="form-field">
                                                    <label htmlFor={`slot-capacity-${index}`}>Maximum capacity</label>
                                                    <input id={`slot-capacity-${index}`} type="number" min="1" step="1" value={slot.maxCapacity} onChange={(event) => updateSlot(index, "maxCapacity", event.target.value)} required />
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    <button className="btn btn-outline-primary" type="button" onClick={addSlot}>
                                        <Plus size={15} /> Add slot
                                    </button>
                                </fieldset>

                                <div className="admin-form-actions">
                                    <button className="btn" type="button" onClick={closeForm}><X size={16} /> Cancel</button>
                                    <button className="btn btn-primary" type="submit" disabled={saving}>
                                        {saving ? "Saving…" : <><Save size={16} /> {editingId ? "Save changes" : "Create offering"}</>}
                                    </button>
                                </div>
                            </form>
                        </>
                    ) : (
                        <div className="admin-empty catalog-empty">
                            <Layers size={28} />
                            <strong>Add or edit a course offering</strong>
                            <span>Choose a term above, then create an offering or edit one from the list.</span>
                            <button className="btn btn-outline-primary" type="button" onClick={startCreate} disabled={!selectedTermId || courses.length === 0}>
                                <Plus size={16} /> Add offering
                            </button>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
