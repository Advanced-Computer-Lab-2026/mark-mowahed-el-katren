import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Plus, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Alert, Button, ErrorState, FormField, IconButton, LoadingState, PageHeader } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { SEMESTERS, courseName, formatTerm, requestError, sortTerms } from "./adminShared.js";
import "./Admin.css";

const SLOT_TYPES = [["lecture", "Lecture"], ["tutorial", "Tutorial"], ["lab", "Lab"]];
const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const NO_MAJOR = "none";

const newSlot = (previous) => ({
    key: crypto.randomUUID(),
    type: "lecture",
    groupNumber: previous?.groupNumber ?? "",
    day: "Saturday",
    startTime: "08:15",
    endTime: "09:45",
    room: "",
    maxCapacity: previous?.maxCapacity ?? "30",
    isBiweekly: false,
    assignedCount: 0,
});

function formFromOffering(offering) {
    return {
        courseId: offering.course?._id ?? "",
        academicTermId: offering.academicTerm?._id ?? "",
        eligibleGroups: offering.eligibleGroups.map((group) => ({ key: crypto.randomUUID(), major: group.major ?? NO_MAJOR, semester: String(group.semester) })),
        slots: offering.slots.map((slot) => ({
            key: slot._id,
            _id: slot._id,
            type: slot.type,
            groupNumber: slot.groupNumber,
            day: slot.day,
            startTime: slot.startTime,
            endTime: slot.endTime,
            room: slot.room,
            maxCapacity: String(slot.maxCapacity),
            isBiweekly: Boolean(slot.isBiweekly),
            assignedCount: slot.assignedCount,
        })),
    };
}

function validate(form) {
    const errors = { slots: {} };
    if (!form.courseId) errors.courseId = "Choose a course.";
    if (!form.academicTermId) errors.academicTermId = "Choose a term.";
    // Rows sharing a type and group are one group meeting several times a week, with one set of seats.
    const groupCapacity = new Map();
    for (const slot of form.slots) {
        const key = `${slot.type}:${slot.groupNumber.trim()}`;
        if (!groupCapacity.has(key)) groupCapacity.set(key, slot.maxCapacity);
    }
    for (const slot of form.slots) {
        const issues = {};
        if (!slot.groupNumber.trim()) issues.groupNumber = "Enter a group.";
        if (!slot.room.trim()) issues.room = "Enter a room.";
        if (!slot.startTime || !slot.endTime || slot.startTime >= slot.endTime) issues.endTime = "Must end after it starts.";
        const capacity = Number(slot.maxCapacity);
        if (!Number.isInteger(capacity) || capacity < 1) issues.maxCapacity = "Enter 1 or more.";
        else if (capacity < slot.assignedCount) issues.maxCapacity = `${slot.assignedCount} assigned already.`;
        else if (Number(groupCapacity.get(`${slot.type}:${slot.groupNumber.trim()}`)) !== capacity) issues.maxCapacity = "Match this group's other meetings.";
        if (Object.keys(issues).length > 0) errors.slots[slot.key] = issues;
    }
    return errors;
}

function hasErrors(errors) {
    const { slots, ...fields } = errors;
    return Object.keys(fields).length > 0 || Object.keys(slots).length > 0;
}

function SlotInput({ label, error, ...props }) {
    return <>
        <input className="form-control" aria-label={label} aria-invalid={error ? true : undefined} {...props} />
        {error && <span className="field-error">{error}</span>}
    </>;
}

export default function OfferingEditorPage() {
    const { offeringId } = useParams();
    const isNew = !offeringId;
    const { search } = useLocation();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const formRef = useRef(null);

    const [offering, setOffering] = useState(null);
    const [terms, setTerms] = useState([]);
    const [courses, setCourses] = useState([]);
    const [taken, setTaken] = useState({ termId: "", courseIds: new Set() });
    const [form, setForm] = useState(null);
    const [savedForm, setSavedForm] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [loadKey, setLoadKey] = useState(0);
    const [showErrors, setShowErrors] = useState(false);
    const [saveError, setSaveError] = useState("");
    const [saving, setSaving] = useState(false);

    const backTo = isNew ? `/admin/offerings${search}` : `/admin/offerings/${offeringId}${search}`;
    const back = { to: backTo, label: isNew ? "Back to course offerings" : "Back to offering" };

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        async function load() {
            setLoadError(null);
            try {
                if (isNew) {
                    const [termData, courseData] = await Promise.all([axiosClient.get("/terms", { signal }), axiosClient.get("/courses", { signal })]);
                    const nextTerms = sortTerms(termData.data.terms);
                    const prefilled = searchParams.get("academicTermId");
                    const initial = {
                        courseId: "",
                        academicTermId: nextTerms.some((term) => term._id === prefilled) ? prefilled : "",
                        eligibleGroups: [],
                        slots: [newSlot()],
                    };
                    setTerms(nextTerms);
                    setCourses(courseData.data.courses.filter((course) => course.isActive).sort((a, b) => a.canonicalCode.localeCompare(b.canonicalCode)));
                    setForm(initial);
                    setSavedForm(initial);
                } else {
                    const { data } = await axiosClient.get(`/offerings/${offeringId}`, { signal });
                    const initial = formFromOffering(data.offering);
                    setOffering(data.offering);
                    setForm(initial);
                    setSavedForm(initial);
                }
            } catch (error) {
                if (signal.aborted) return;
                setLoadError({ message: requestError(error, "We could not load this form."), canRetry: error.response?.status !== 404 });
            }
        }
        load();
        return () => controller.abort();
        // The address's term only prefills a new offering once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isNew, loadKey, offeringId]);

    // A course can run once per term, so courses this term already has aren't offered.
    const termForTaken = isNew ? form?.academicTermId : "";
    useEffect(() => {
        if (!termForTaken) return undefined;
        const controller = new AbortController();
        axiosClient.get("/offerings", { params: { academicTermId: termForTaken }, signal: controller.signal })
            .then(({ data }) => setTaken({ termId: termForTaken, courseIds: new Set(data.offerings.map((item) => item.course?._id)) }))
            .catch(() => {
                // Only a convenience: the API refuses a duplicate when saving.
            });
        return () => controller.abort();
    }, [termForTaken]);

    const hasChanges = form !== null && JSON.stringify(form) !== JSON.stringify(savedForm);
    useUnsavedChanges(hasChanges && !saving);

    if (!form) {
        return (
            <div>
                <PageHeader title={isNew ? "Add offering" : "Edit offering"} back={back} />
                {loadError
                    ? <ErrorState message={loadError.message} onRetry={loadError.canRetry ? () => setLoadKey((key) => key + 1) : undefined} />
                    : <LoadingState label="Loading..." />}
            </div>
        );
    }

    const errors = validate(form);
    const visible = showErrors ? errors : { slots: {} };
    const selectedTerm = terms.find((term) => term._id === form.academicTermId);
    const scopeCourse = isNew ? courses.find((course) => course._id === form.courseId) : offering.course;
    const availableCourses = selectedTerm
        ? courses.filter((course) =>
            (course.offeringSeason === "Any" || course.offeringSeason === selectedTerm.season)
            && !(taken.termId === selectedTerm._id && taken.courseIds.has(course._id)))
        : [];

    function change(update) {
        setSaveError("");
        setForm((current) => ({ ...current, ...update(current) }));
    }

    function changeTerm(value) {
        // The course list depends on the term, so a course it no longer offers is cleared.
        change(() => ({ academicTermId: value, courseId: "" }));
    }

    function updateList(list, key, field, value) {
        change((current) => ({ [list]: current[list].map((item) => (item.key === key ? { ...item, [field]: value } : item)) }));
    }

    function addGroup() {
        change((current) => ({ eligibleGroups: [...current.eligibleGroups, { key: crypto.randomUUID(), major: scopeCourse?.majorScope === "DMET" ? "DMET" : "CS", semester: scopeCourse ? String(scopeCourse.recommendedSemester) : "1" }] }));
    }

    function removeGroup(key) {
        change((current) => ({ eligibleGroups: current.eligibleGroups.filter((item) => item.key !== key) }));
    }

    function addSlot() {
        change((current) => ({ slots: [...current.slots, newSlot(current.slots.at(-1))] }));
    }

    function removeSlot(key) {
        change((current) => ({ slots: current.slots.filter((item) => item.key !== key) }));
        // The remove button is about to disappear, so keep the keyboard somewhere useful.
        requestAnimationFrame(() => formRef.current?.querySelector("[data-add-session]")?.focus());
    }

    function focusFirstError() {
        requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
    }

    async function submit(event) {
        event.preventDefault();
        setSaveError("");
        setShowErrors(true);
        if (hasErrors(errors)) {
            setSaveError("Fix the marked fields before saving.");
            focusFirstError();
            return;
        }

        const body = {
            eligibleGroups: form.eligibleGroups.map((group) => ({ major: group.major === NO_MAJOR ? null : group.major, semester: Number(group.semester) })),
            slots: form.slots.map((slot) => ({
                ...(slot._id ? { _id: slot._id } : {}),
                type: slot.type,
                groupNumber: slot.groupNumber.trim(),
                day: slot.day,
                startTime: slot.startTime,
                endTime: slot.endTime,
                room: slot.room.trim(),
                maxCapacity: Number(slot.maxCapacity),
                isBiweekly: slot.isBiweekly,
            })),
        };

        setSaving(true);
        try {
            const { data } = isNew
                ? await axiosClient.post("/offerings", { ...body, courseId: form.courseId, academicTermId: form.academicTermId })
                : await axiosClient.put(`/offerings/${offeringId}`, body);
            navigate(`/admin/offerings/${data.offering._id}${search}`, { replace: true });
        } catch (error) {
            setSaveError(requestError(error, "We could not save this offering."));
            setSaving(false);
        }
    }

    const title = isNew ? "Add offering" : `Edit ${offering.course?.canonicalCode ?? "offering"}`;

    return (
        <div>
            <PageHeader title={title} description={isNew ? undefined : `${courseName(offering.course)} · ${formatTerm(offering.academicTerm)}`} breadcrumbs={isNew ? undefined : [{ label: "Course offerings", to: `/admin/offerings${search}` }, { label: offering.course?.canonicalCode ?? "Offering", to: backTo }]} back={back} />
            <form className="admin-editor" ref={formRef} noValidate onSubmit={submit}>
                {isNew && (
                    <section className="card admin-card" aria-labelledby="offering-course-heading">
                        <h2 id="offering-course-heading">Course and term</h2>
                        <div className="admin-fields">
                            <FormField label="Term" required error={visible.academicTermId}>
                                <select value={form.academicTermId} onChange={(event) => changeTerm(event.target.value)}>
                                    <option value="">Choose a term</option>
                                    {terms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                                </select>
                            </FormField>
                            <FormField
                                label="Course"
                                required
                                error={visible.courseId}
                                description={selectedTerm ? "Active courses that run this season and aren't in this term yet." : "Choose a term first."}
                            >
                                <select value={form.courseId} disabled={!selectedTerm} onChange={(event) => change(() => ({ courseId: event.target.value }))}>
                                    <option value="">Choose a course</option>
                                    {availableCourses.map((course) => <option key={course._id} value={course._id}>{courseName(course)}</option>)}
                                </select>
                            </FormField>
                        </div>
                    </section>
                )}

                <section className="card admin-card" aria-labelledby="offering-groups-heading">
                    <h2 id="offering-groups-heading">Who can take it</h2>
                    {form.eligibleGroups.length === 0 && <p className="admin-card-note">Everyone. Add a group to limit this offering to a major and semester.</p>}
                    {form.eligibleGroups.map((group, index) => (
                        <div className="admin-group-row" key={group.key}>
                            <FormField label="Major">
                                <select value={group.major} onChange={(event) => updateList("eligibleGroups", group.key, "major", event.target.value)}>
                                    <option value="CS">CS</option>
                                    <option value="DMET">DMET</option>
                                    <option value={NO_MAJOR}>No major (early semesters)</option>
                                </select>
                            </FormField>
                            <FormField label="Semester">
                                <select value={group.semester} onChange={(event) => updateList("eligibleGroups", group.key, "semester", event.target.value)}>
                                    {SEMESTERS.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
                                </select>
                            </FormField>
                            <IconButton icon={X} label={`Remove group ${index + 1}`} onClick={() => removeGroup(group.key)} />
                        </div>
                    ))}
                    <Button className="admin-add" icon={Plus} onClick={addGroup}>Add group</Button>
                </section>

                <section className="card admin-card" aria-labelledby="offering-slots-heading">
                    <h2 id="offering-slots-heading">Sessions</h2>
                    <div className="admin-list-wrap">
                        <table className="table admin-list admin-rows admin-sessions-table">
                            <thead>
                                <tr>
                                    <th scope="col">Type</th>
                                    <th scope="col">Group</th>
                                    <th scope="col">Day</th>
                                    <th scope="col">Starts</th>
                                    <th scope="col">Ends</th>
                                    <th scope="col">Room</th>
                                    <th scope="col">Capacity</th>
                                    <th scope="col">Every other week</th>
                                    <th scope="col"><span className="sr-only">Remove</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {form.slots.map((slot, index) => {
                                    const name = `Session ${index + 1}`;
                                    const issues = visible.slots[slot.key] ?? {};
                                    return (
                                        <tr key={slot.key}>
                                            <td>
                                                <select className="form-control" aria-label={`${name} type`} value={slot.type} onChange={(event) => updateList("slots", slot.key, "type", event.target.value)}>
                                                    {SLOT_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                                                </select>
                                            </td>
                                            <td><SlotInput label={`${name} group`} error={issues.groupNumber} value={slot.groupNumber} onChange={(event) => updateList("slots", slot.key, "groupNumber", event.target.value)} /></td>
                                            <td>
                                                <select className="form-control" aria-label={`${name} day`} value={slot.day} onChange={(event) => updateList("slots", slot.key, "day", event.target.value)}>
                                                    {DAYS.map((day) => <option key={day} value={day}>{day}</option>)}
                                                </select>
                                            </td>
                                            <td><SlotInput label={`${name} start time`} type="time" value={slot.startTime} onChange={(event) => updateList("slots", slot.key, "startTime", event.target.value)} /></td>
                                            <td><SlotInput label={`${name} end time`} type="time" error={issues.endTime} value={slot.endTime} onChange={(event) => updateList("slots", slot.key, "endTime", event.target.value)} /></td>
                                            <td><SlotInput label={`${name} room`} error={issues.room} value={slot.room} onChange={(event) => updateList("slots", slot.key, "room", event.target.value)} /></td>
                                            <td>
                                                <SlotInput label={`${name} capacity`} type="number" min="1" step="1" error={issues.maxCapacity} value={slot.maxCapacity} onChange={(event) => updateList("slots", slot.key, "maxCapacity", event.target.value)} />
                                                {slot.assignedCount > 0 && <small>{slot.assignedCount} assigned</small>}
                                            </td>
                                            <td className="admin-row-check">
                                                <input type="checkbox" aria-label={`${name} meets every other week`} checked={slot.isBiweekly} onChange={(event) => updateList("slots", slot.key, "isBiweekly", event.target.checked)} />
                                            </td>
                                            <td className="admin-row-action">
                                                {slot.assignedCount === 0 && form.slots.length > 1 && <IconButton icon={X} label={`Remove ${name.toLowerCase()}`} onClick={() => removeSlot(slot.key)} />}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <div><Button data-add-session className="admin-add" icon={Plus} onClick={addSlot}>Add session</Button></div>
                    <p className="muted">Give two sessions the same type and group when that group meets twice a week: 4 lecture hours are two lectures. Students are assigned the whole group. For odd hours, mark one meeting every other week.</p>
                    {form.slots.some((slot) => slot.assignedCount > 0) && <Alert tone="info">Sessions with assigned students can be changed but not removed, and keep their type and group.</Alert>}
                </section>

                <FormActions error={saveError} hint={!isNew && offering.isPublished ? "This offering is published. Changes apply as soon as you save." : undefined}>
                    <Link className="btn btn-outline-primary" to={backTo}>Cancel</Link>
                    <Button variant="primary" type="submit" loading={saving}>{isNew ? "Create offering" : "Save changes"}</Button>
                </FormActions>
            </form>
        </div>
    );
}
