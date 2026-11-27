import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Plus, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Alert, Button, ErrorState, FormField, IconButton, LoadingState, PageHeader, useConfirm } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { BASE_PATH, SEMESTERS, SLOT_TYPES, buildSessions, courseCode, courseName, formatMajor, formatSeats, formatSession, formatTerm, groupName, idOf, markClashes, requestError, sortByCourse } from "./scheduleGroupsShared.js";
import "./ScheduleGroups.css";

// An empty select means "not chosen yet", so "no major" needs its own value.
const NO_MAJOR = "none";
const MAJOR_VALUES = ["CS", "DMET", NO_MAJOR];

function majorLabel(major) {
    return formatMajor(major === NO_MAJOR ? null : major);
}

function formFromSearch(searchParams) {
    const major = searchParams.get("major");
    const semester = Number(searchParams.get("semester"));
    return {
        academicTermId: searchParams.get("academicTermId") ?? "",
        major: MAJOR_VALUES.includes(major) ? major : "",
        semester: SEMESTERS.includes(semester) ? String(semester) : "",
        groupNumber: "",
        entries: [],
    };
}

function formFromGroup(group) {
    return {
        academicTermId: idOf(group.academicTerm),
        major: group.major ?? NO_MAJOR,
        semester: String(group.semester),
        groupNumber: group.groupNumber,
        entries: group.entries.map((entry) => ({
            offering: idOf(entry.offering),
            lectureSlot: idOf(entry.lectureSlot),
            tutorialSlot: idOf(entry.tutorialSlot),
            labSlot: idOf(entry.labSlot),
        })),
    };
}

// An offering with no listed groups is open to everyone, as the API treats it.
function isEligible(offering, major, semester) {
    if (!offering.eligibleGroups?.length) return true;
    return offering.eligibleGroups.some((group) => group.semester === Number(semester) && (group.major ?? NO_MAJOR) === major);
}

// Starts from the session matching the group's number, or the only one offered. Anything less clear is left to the coordinator.
function entryFor(offering, groupNumber) {
    const entry = { offering: offering._id, lectureSlot: "", tutorialSlot: "", labSlot: "" };
    for (const { type, field } of SLOT_TYPES) {
        const slots = offering.slots.filter((slot) => slot.type === type);
        const sameGroup = slots.filter((slot) => slot.groupNumber === groupNumber.trim());
        if (sameGroup.length === 1) entry[field] = sameGroup[0]._id;
        else if (sameGroup.length === 0 && slots.length === 1) entry[field] = slots[0]._id;
    }
    return entry;
}

function validate(form) {
    const errors = {};
    if (!form.academicTermId) errors.academicTermId = "Choose a term.";
    if (!form.major) errors.major = "Choose a major, or No major.";
    if (!form.semester) errors.semester = "Choose a semester.";
    if (!form.groupNumber.trim()) errors.groupNumber = "Enter a group number.";
    form.entries.forEach((entry) => {
        if (!SLOT_TYPES.some(({ field }) => entry[field])) errors[entry.offering] = "Choose at least one session.";
    });
    return errors;
}

function CourseRow({ entry, offering, error, onChange, onRemove }) {
    const code = courseCode(offering);
    const withdrawn = offering && !offering.isPublished;
    return (
        <tr>
            <td>
                {courseName(offering)}
                {withdrawn && <span className="field-error">No longer published. Remove it to save this group.</span>}
                {error && !withdrawn && <span className="field-error">{error}</span>}
            </td>
            {SLOT_TYPES.map(({ type, field, label }) => {
                const slots = offering?.slots?.filter((slot) => slot.type === type) ?? [];
                const selected = slots.find((slot) => slot._id === entry[field]);
                return (
                    <td key={field}>
                        {slots.length === 0 ? <span className="muted">Not offered</span> : <>
                            <select
                                className="form-control"
                                aria-label={`${code} ${label.toLowerCase()}`}
                                aria-invalid={error ? true : undefined}
                                value={entry[field]}
                                onChange={(event) => onChange(field, event.target.value)}
                            >
                                <option value="">No {label.toLowerCase()}</option>
                                {slots.map((slot) => (
                                    <option key={slot._id} value={slot._id}>
                                        {formatSession(slot)} · Group {slot.groupNumber} · {formatSeats(slot)}
                                    </option>
                                ))}
                            </select>
                            {selected && <small>{selected.room} · Group {selected.groupNumber} · {formatSeats(selected)}</small>}
                        </>}
                    </td>
                );
            })}
            <td className="group-row-remove">
                <IconButton icon={X} label={`Remove ${code}`} onClick={onRemove} />
            </td>
        </tr>
    );
}

export default function ScheduleGroupEditorPage() {
    const { groupId } = useParams();
    const isNew = !groupId;
    const { search } = useLocation();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const confirm = useConfirm();
    const addSelectRef = useRef(null);
    const coursesHeadingRef = useRef(null);
    const formRef = useRef(null);

    const [terms, setTerms] = useState([]);
    const [group, setGroup] = useState(null);
    const [form, setForm] = useState(null);
    const [savedForm, setSavedForm] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [loadKey, setLoadKey] = useState(0);
    const [termOfferings, setTermOfferings] = useState({ offerings: [], loading: false, error: "" });
    const [offeringsKey, setOfferingsKey] = useState(0);
    const [showErrors, setShowErrors] = useState(false);
    const [saving, setSaving] = useState("");
    const [saveError, setSaveError] = useState("");
    const [duplicateError, setDuplicateError] = useState("");

    const backTo = isNew ? `${BASE_PATH}${search}` : `${BASE_PATH}/${groupId}${search}`;
    const back = { to: backTo, label: isNew ? "Back to schedule groups" : "Back to group" };

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setLoadError(null);
            try {
                const requests = [axiosClient.get("/schedule-groups/options", { signal: controller.signal })];
                if (!isNew) requests.push(axiosClient.get(`/schedule-groups/${groupId}`, { signal: controller.signal }));
                const [options, loaded] = await Promise.all(requests);
                const initial = loaded ? formFromGroup(loaded.data.group) : formFromSearch(searchParams);
                if (!options.data.terms.some((term) => term._id === initial.academicTermId)) initial.academicTermId = "";
                setTerms(options.data.terms);
                setGroup(loaded?.data.group ?? null);
                setForm(initial);
                setSavedForm(initial);
            } catch (error) {
                if (controller.signal.aborted) return;
                setLoadError({ message: requestError(error, "We could not load this schedule group."), canRetry: error.response?.status !== 404 });
            }
        }
        load();
        return () => controller.abort();
        // The address's filters only prefill a new group once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [groupId, isNew, loadKey]);

    const termId = form?.academicTermId ?? "";
    useEffect(() => {
        if (!termId) {
            setTermOfferings({ offerings: [], loading: false, error: "" });
            return undefined;
        }
        const controller = new AbortController();
        setTermOfferings({ offerings: [], loading: true, error: "" });
        axiosClient.get("/schedule-groups/options", { params: { academicTermId: termId }, signal: controller.signal })
            .then(({ data }) => setTermOfferings({ offerings: sortByCourse(data.offerings), loading: false, error: "" }))
            .catch((error) => {
                if (!controller.signal.aborted) {
                    setTermOfferings({ offerings: [], loading: false, error: requestError(error, "We could not load this term's courses.") });
                }
            });
        return () => controller.abort();
    }, [termId, offeringsKey]);

    const offeringsById = useMemo(() => {
        // A saved group's course may have been unpublished since, so it won't be in the published list.
        const known = (group?.entries ?? []).map((entry) => entry.offering).filter((offering) => offering?._id);
        return new Map([...known, ...termOfferings.offerings].map((offering) => [offering._id, offering]));
    }, [group, termOfferings.offerings]);
    const getOffering = useCallback((entry) => offeringsById.get(entry.offering), [offeringsById]);

    const hasChanges = form !== null && JSON.stringify(form) !== JSON.stringify(savedForm);
    useUnsavedChanges(hasChanges && !saving);

    if (!form) {
        return (
            <div>
                <PageHeader title={isNew ? "New schedule group" : "Edit schedule group"} back={back} />
                {loadError
                    ? <ErrorState message={loadError.message} onRetry={loadError.canRetry ? () => setLoadKey((key) => key + 1) : undefined} />
                    : <LoadingState label="Loading..." />}
            </div>
        );
    }

    if (group?.assignedCount > 0) {
        return (
            <div>
                <PageHeader title={`Edit ${groupName(group)}`} back={back} />
                <Alert tone="info">
                    This group can't be changed while it has {group.assignedCount} {group.assignedCount === 1 ? "student" : "students"}. <Link to={backTo}>See who is in it</Link>, then move them to another group from their records.
                </Alert>
            </div>
        );
    }

    const errors = validate(form);
    const visibleErrors = showErrors ? errors : {};
    const groupChosen = form.academicTermId && form.major && form.semester;
    const usedOfferings = new Set(form.entries.map((entry) => entry.offering));
    const eligible = groupChosen ? termOfferings.offerings.filter((offering) => isEligible(offering, form.major, form.semester)) : [];
    const available = eligible.filter((offering) => !usedOfferings.has(offering._id));
    const { sessions, clashes } = markClashes(buildSessions(form.entries, getOffering));
    const selectedTerm = terms.find((term) => term._id === form.academicTermId);
    const withdrawn = form.entries.filter((entry) => getOffering(entry) && !getOffering(entry).isPublished);
    const publishedGroup = group?.status === "published";
    const sortedEntries = [...form.entries].sort((x, y) => courseCode(getOffering(x)).localeCompare(courseCode(getOffering(y))));

    function clearSaveMessages() {
        setSaveError("");
        setDuplicateError("");
    }

    function setField(name, value) {
        clearSaveMessages();
        setForm((current) => ({ ...current, [name]: value }));
    }

    async function changeTerm(value) {
        if (form.entries.length > 0) {
            const confirmed = await confirm({
                title: "Remove the courses you added?",
                message: "Courses belong to one term, so changing the term removes them from this group.",
                confirmLabel: "Change term",
                danger: true,
            });
            if (!confirmed) return;
        }
        clearSaveMessages();
        setForm((current) => ({ ...current, academicTermId: value, entries: [] }));
    }

    // Only the courses the new major or semester can't take are removed, and the coordinator is told which.
    async function changeAudience(name, value) {
        const next = { ...form, [name]: value };
        const removed = next.major && next.semester
            ? form.entries.filter((entry) => getOffering(entry) && !isEligible(getOffering(entry), next.major, next.semester))
            : [];
        if (removed.length > 0) {
            const confirmed = await confirm({
                title: `Remove ${removed.map((entry) => courseCode(getOffering(entry))).join(", ")}?`,
                message: `${removed.length === 1 ? "This course isn't" : "These courses aren't"} open to ${majorLabel(next.major)} semester ${next.semester}.`,
                confirmLabel: "Change and remove",
                danger: true,
            });
            if (!confirmed) return;
        }
        clearSaveMessages();
        setForm((current) => ({ ...current, [name]: value, entries: current.entries.filter((entry) => !removed.includes(entry)) }));
    }

    function addCourses(offerings) {
        clearSaveMessages();
        setForm((current) => ({ ...current, entries: [...current.entries, ...offerings.map((offering) => entryFor(offering, current.groupNumber))] }));
    }

    function updateEntry(offeringId, field, value) {
        clearSaveMessages();
        setForm((current) => ({
            ...current,
            entries: current.entries.map((entry) => (entry.offering === offeringId ? { ...entry, [field]: value } : entry)),
        }));
    }

    function removeEntry(offeringId) {
        clearSaveMessages();
        setForm((current) => ({ ...current, entries: current.entries.filter((entry) => entry.offering !== offeringId) }));
        // The remove button is about to disappear, so keep the keyboard somewhere useful.
        requestAnimationFrame(() => (addSelectRef.current ?? coursesHeadingRef.current)?.focus());
    }

    function focusFirstError() {
        requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
    }

    async function save(status) {
        clearSaveMessages();
        setShowErrors(true);
        if (Object.keys(errors).length > 0) {
            setSaveError("Fix the marked fields before saving.");
            focusFirstError();
            return;
        }
        if (status === "published" && form.entries.length === 0) {
            setSaveError("Add at least one course before publishing, or save this as a draft.");
            addSelectRef.current?.focus();
            return;
        }
        if (clashes.length > 0) {
            setSaveError("Fix the timetable clash before saving.");
            return;
        }
        if (withdrawn.length > 0) {
            setSaveError(`Remove ${withdrawn.map((entry) => courseCode(getOffering(entry))).join(", ")} before saving: no longer published.`);
            return;
        }

        const payload = {
            academicTermId: form.academicTermId,
            major: form.major === NO_MAJOR ? null : form.major,
            semester: Number(form.semester),
            groupNumber: form.groupNumber.trim(),
            status,
            entries: form.entries.map((entry) => ({
                offering: entry.offering,
                ...Object.fromEntries(SLOT_TYPES.map(({ field }) => [field, entry[field] || null])),
            })),
        };

        setSaving(status);
        try {
            const { data } = isNew
                ? await axiosClient.post("/schedule-groups", payload)
                : await axiosClient.put(`/schedule-groups/${groupId}`, payload);
            const newlyPublished = status === "published" && !publishedGroup;
            const notice = newlyPublished ? "Group published. Students can now be assigned to it." : isNew ? "Draft saved." : "Changes saved.";
            navigate(`${BASE_PATH}/${data.group._id}${search}`, { replace: true, state: { notice } });
        } catch (error) {
            const message = error.response?.data?.message ?? "";
            if (error.response?.status === 409 && message.includes("already exists")) {
                setDuplicateError(`Group ${form.groupNumber.trim()} already exists for this term, major and semester.`);
                setSaveError("Choose a different group number.");
                focusFirstError();
            } else {
                setSaveError(requestError(error, "We could not save this schedule group."));
            }
            setSaving("");
        }
    }

    return (
        <div className="group-editor">
            <PageHeader title={isNew ? "New schedule group" : `Edit ${groupName(group)}`} breadcrumbs={isNew ? undefined : [{ label: "Schedule groups", to: `${BASE_PATH}${search}` }, { label: groupName(group), to: backTo }]} back={back} />

            {/* Groups can't be deleted, so Enter in a field must not create one by accident. */}
            <form ref={formRef} noValidate onSubmit={(event) => event.preventDefault()}>
                <section className="card group-card" aria-labelledby="group-details-heading">
                    <h2 id="group-details-heading">Who this group is for</h2>
                    <div className="group-details-grid">
                        <FormField label="Term" required error={visibleErrors.academicTermId}>
                            <select value={form.academicTermId} onChange={(event) => changeTerm(event.target.value)}>
                                <option value="">Choose a term</option>
                                {terms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                            </select>
                        </FormField>
                        <FormField label="Major" required error={visibleErrors.major}>
                            <select value={form.major} onChange={(event) => changeAudience("major", event.target.value)}>
                                <option value="">Choose a major</option>
                                <option value="CS">CS</option>
                                <option value="DMET">DMET</option>
                                <option value={NO_MAJOR}>No major (early semesters)</option>
                            </select>
                        </FormField>
                        <FormField label="Semester" required error={visibleErrors.semester}>
                            <select value={form.semester} onChange={(event) => changeAudience("semester", event.target.value)}>
                                <option value="">Choose a semester</option>
                                {SEMESTERS.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
                            </select>
                        </FormField>
                        <FormField label="Group number" required error={visibleErrors.groupNumber || duplicateError}>
                            <input value={form.groupNumber} maxLength={40} onChange={(event) => setField("groupNumber", event.target.value)} />
                        </FormField>
                    </div>
                </section>

                <div className="group-editor-columns">
                    <section className="card group-card" aria-labelledby="group-editor-courses-heading">
                        <h2 id="group-editor-courses-heading" ref={coursesHeadingRef} tabIndex={-1}>Courses and sessions</h2>
                        {clashes.map((clash) => <Alert tone="warning" key={clash}>{clash}</Alert>)}

                        {!groupChosen ? (
                            <p className="group-note">Choose the term, major and semester to see which courses this group can take.</p>
                        ) : termOfferings.error ? (
                            <Alert tone="error" action={<Button className="btn-sm" onClick={() => setOfferingsKey((key) => key + 1)}>Try again</Button>}>{termOfferings.error}</Alert>
                        ) : termOfferings.loading ? (
                            <p className="group-note" role="status">Loading courses...</p>
                        ) : eligible.length === 0 ? (
                            <Alert tone="warning">
                                No published courses are open to {majorLabel(form.major)} semester {form.semester} in {formatTerm(selectedTerm)}. An administrator needs to publish them in course offerings first.
                            </Alert>
                        ) : available.length === 0 ? (
                            <p className="group-note">All {eligible.length} available {eligible.length === 1 ? "course is" : "courses are"} in this group.</p>
                        ) : (
                            <div className="group-add-course">
                                <FormField label="Add a course" description="The session matching the group number, or the only one offered, is chosen for you. You can change it.">
                                    <select
                                        ref={addSelectRef}
                                        value=""
                                        onChange={(event) => addCourses(available.filter((offering) => offering._id === event.target.value))}
                                    >
                                        <option value="">Choose a course</option>
                                        {available.map((offering) => <option key={offering._id} value={offering._id}>{courseName(offering)}</option>)}
                                    </select>
                                </FormField>
                                {available.length > 1 && (
                                    <Button icon={Plus} onClick={() => addCourses(available)}>Add all {available.length} courses</Button>
                                )}
                            </div>
                        )}

                        {form.entries.length > 0 && (
                            <div className="group-table-wrap">
                                <table className="table group-table group-entries-table">
                                    <thead>
                                        <tr>
                                            <th scope="col">Course</th>
                                            {SLOT_TYPES.map(({ label }) => <th scope="col" key={label}>{label}</th>)}
                                            <th scope="col"><span className="sr-only">Remove</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {sortedEntries.map((entry) => (
                                            <CourseRow
                                                key={entry.offering}
                                                entry={entry}
                                                offering={getOffering(entry)}
                                                error={visibleErrors[entry.offering]}
                                                onChange={(field, value) => updateEntry(entry.offering, field, value)}
                                                onRemove={() => removeEntry(entry.offering)}
                                            />
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}

                    </section>

                    <section className="card group-card" aria-labelledby="group-preview-heading">
                        <h2 id="group-preview-heading">Week preview</h2>
                        <GucCalendar sessions={sessions} />
                    </section>
                </div>

                <FormActions error={saveError} hint={publishedGroup ? "This group is published. Changes apply as soon as you save." : "Students can only be assigned once the group is published."}>
                    <Link className="btn btn-outline-primary" to={backTo}>Cancel</Link>
                    {publishedGroup ? (
                        <Button variant="primary" loading={saving === "published"} onClick={() => save("published")}>Save changes</Button>
                    ) : <>
                        <Button loading={saving === "draft"} disabled={Boolean(saving)} onClick={() => save("draft")}>Save as draft</Button>
                        <Button variant="primary" loading={saving === "published"} disabled={Boolean(saving)} onClick={() => save("published")}>Save and publish</Button>
                    </>}
                </FormActions>
            </form>
        </div>
    );
}
