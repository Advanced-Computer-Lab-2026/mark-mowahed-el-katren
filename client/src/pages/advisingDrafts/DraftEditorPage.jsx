import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import GucCalendar from "../../components/GucCalendar.jsx";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Alert, Button, ErrorState, FormField, IconButton, LoadingState, PageHeader, useConfirm, recordTitle } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { saveAndAssignSessions } from "./saveAndAssignSessions.js";
import { formatDateTime, formatPreference, formatTerm, getStudentArea } from "../students/studentsShared.js";
import DraftCourseSessions from "./DraftCourseSessions.jsx";
import DraftValidation from "./DraftValidation.jsx";
import { SESSION_GROUPS, STALE_STATUS, STALE_TEXT, courseLabel, formatCredits, requestError } from "./advisingDraftsShared.js";
import "./AdvisingDrafts.css";

// Req 76: what a course has assigned, read in its row without opening the sessions.
function assignedSummary(sessions, offeringId) {
    const assigned = sessions.filter((session) => session.offeringId === offeringId);
    if (assigned.length === 0) return "No sessions assigned";
    const ordered = SESSION_GROUPS.flatMap(({ type }) => assigned.filter((session) => session.type === type));
    return `Assigned: ${ordered.map((session) => `${session.type} group ${session.groupNumber}`).join(", ")}`;
}

// Req 73: update selected, available extra, and remaining totals as staff
// add or remove courses. Only settled extra hours are available to consume.
function draftCreditHourSummary(draft, selectedOfferingIds, courses) {
    const offeringIds = new Set([
        ...selectedOfferingIds,
        ...draft.sessions.map((session) => session.offeringId),
    ]);
    const selected = [...offeringIds].reduce((total, offeringId) => {
        const hours = courses.get(offeringId)?.creditHours;
        return total + (Number.isInteger(hours) ? hours : 0);
    }, 0);
    const { allowed, extra: settledExtra } = draft.creditHours;
    const extra = allowed === null
        ? null
        : Math.max(0, settledExtra - Math.max(0, selected - allowed));

    return {
        selected,
        allowed,
        extra,
        remaining: allowed === null ? null : allowed + settledExtra - selected,
    };
}

function creditHourValue(hours) {
    return hours === null ? "Unavailable" : formatCredits(hours);
}

function PreferencesCard({ preferences }) {
    return (
        <section className="card draft-card" aria-labelledby="draft-preferences-heading">
            <h2 id="draft-preferences-heading">Student's preferences</h2>
            {!preferences ? (
                <p className="draft-note">No preferences submitted for this term. You can still build the schedule.</p>
            ) : <>
                <p className="draft-note">
                    Last updated {formatDateTime(preferences.updatedAt)}. Satisfy them where the academic and scheduling rules allow.
                </p>
                {preferences.preferences.length === 0 ? <p className="muted">The student ranked no individual preferences.</p> : (
                    <ol className="draft-ranked">
                        {preferences.preferences.map((item) => (
                            <li key={`${item.priority}-${item.type}`}>
                                <span className="draft-rank" aria-label={`Priority ${item.priority}`}>{item.priority}</span>
                                <span>{formatPreference(item)}</span>
                            </li>
                        ))}
                    </ol>
                )}
                {preferences.note && <div className="draft-student-note"><h3>Student note</h3><p>{preferences.note}</p></div>}
            </>}
        </section>
    );
}

// Req 74: build an advising student's draft, leave it incomplete, and come back to it later.
export default function DraftEditorPage() {
    const { studentId, scheduleId } = useParams();
    const { user } = useAuth();
    const { basePath } = getStudentArea(user.permissionRole);
    const navigate = useNavigate();
    const confirm = useConfirm();
    const [notice, clearNotice] = useLocationNotice();
    const selectedHeadingRef = useRef(null);

    const [loadKey, setLoadKey] = useState(0);
    const [state, setState] = useState({ status: "loading" });
    const [form, setForm] = useState([]);
    const [savedForm, setSavedForm] = useState([]);
    const [openSessions, setOpenSessions] = useState(() => new Set());
    const [saving, setSaving] = useState(false);
    const writing = useRef(false);
    const [saveError, setSaveError] = useState("");
    const [stale, setStale] = useState(false);
    // Courses with a session choice that hasn't been assigned yet (Req 76).
    const [pendingSessions, setPendingSessions] = useState(() => new Set());
    // Req 60: bachelor project season and mutation state.
    const [bpSeason, setBpSeason] = useState("Winter");
    const [bpBusy, setBpBusy] = useState(false);
    const [bpError, setBpError] = useState("");
    const [bpNotice, setBpNotice] = useState("");

    const markSessionsPending = useCallback((offeringId, pending) => {
        setPendingSessions((current) => {
            if (current.has(offeringId) === pending) return current;
            const next = new Set(current);
            if (pending) next.add(offeringId);
            else next.delete(offeringId);
            return next;
        });
    }, []);

    // An assignment writes the draft, so the page takes the returned draft as its new saved state.
    const sessionsAssigned = useCallback((schedule) => {
        const ids = schedule.selectedCourses.map((course) => course.offeringId);
        setForm(ids);
        setSavedForm(ids);
        setStale(false);
        setSaveError("");
        setState((current) => (current.status === "ready" ? { ...current, draft: schedule } : current));
    }, []);

    // Return to the Schedule tab on this draft's term, so it opens there instead of asking again (2026-11-27).
    const draftTermId = state.status === "ready" ? (state.draft?.academicTerm?._id ?? state.draft?.academicTerm) : null;
    const backTo = `${basePath}/${studentId}/schedule${draftTermId ? `?academicTermId=${draftTermId}` : ""}`;
    const back = { to: backTo, label: "Back to schedule" };

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            setState((current) => (current.status === "ready" ? current : { status: "loading" }));
            try {
                const [draftResponse, eligibleResponse] = await Promise.all([
                    axiosClient.get(`/advising-schedules/${scheduleId}`, { signal: controller.signal }),
                    axiosClient.get(`/advising-schedules/${scheduleId}/eligible-courses`, { signal: controller.signal }),
                ]);
                const { schedule } = draftResponse.data;
                // The address names the student too, so a draft opened under another student's record isn't shown.
                if (schedule.student._id !== studentId) {
                    setState({ status: "error", message: "Draft schedule not found.", canRetry: false });
                    return;
                }
                const ids = schedule.selectedCourses.map((course) => course.offeringId);
                setForm(ids);
                setSavedForm(ids);
                setOpenSessions(new Set());
                setStale(false);
                setSaveError("");
                setBpError("");
                setBpSeason(
                    schedule.bachelorProject?.season
                    || (schedule.academicTerm?.season === "Spring" ? "Spring" : "Winter")
                );
                setState({ status: "ready", draft: schedule, eligible: eligibleResponse.data.courses });
            } catch (error) {
                if (controller.signal.aborted) return;
                setState({
                    status: "error",
                    message: requestError(error, "We could not load this draft schedule."),
                    canRetry: error.response?.status !== 404,
                });
            }
        }
        load();
        return () => controller.abort();
    }, [loadKey, scheduleId, studentId]);

    const ready = state.status === "ready";
    const draft = ready ? state.draft : null;

    // Everything known about each course the page may show, from the draft, mandatory list and eligible list.
    const courses = useMemo(() => {
        if (!draft) return new Map();
        return new Map([
            ...(draft.mandatoryCourses ?? [])
                .filter((course) => course.isOfferedInTerm && course.offeringId)
                .map((course) => [course.offeringId, { ...course, available: true, isPublished: true, isMandatory: true, saved: false }]),
            ...state.eligible.map((course) => [course.offeringId, { ...course, available: true, isPublished: true, saved: false }]),
            ...draft.selectedCourses.map((course) => [course.offeringId, { ...course, saved: true }]),
        ]);
    }, [draft, state.eligible]);

    const hasChanges = ready && JSON.stringify(form) !== JSON.stringify(savedForm);
    useUnsavedChanges((hasChanges && !saving) || pendingSessions.size > 0);

    if (!ready) {
        return (
            <div>
                <PageHeader title={recordTitle("Draft schedule", state.message)} back={back} />
                {state.status === "error"
                    ? <ErrorState message={state.message} onRetry={state.canRetry ? () => setLoadKey((key) => key + 1) : undefined} />
                    : <LoadingState label="Loading draft schedule..." />}
            </div>
        );
    }

    const { student, academicTerm } = draft;
    const termName = formatTerm(academicTerm);
    const selected = new Set(form);
    // Eligible courses not chosen, plus saved courses removed in this visit so they can be put back.
    const addable = [...courses.values()]
        .filter((course) => !selected.has(course.offeringId) && course.available && !course.isMandatory && (course.saved || state.eligible.some((item) => item.offeringId === course.offeringId)))
        .sort((left, right) => (left.recommendedSemester ?? 0) - (right.recommendedSemester ?? 0) || left.canonicalCode.localeCompare(right.canonicalCode));
    const creditHours = draftCreditHourSummary(draft, form, courses);

    // Req 63: mandatory courses for this term, and how many offered ones remain unselected.
    const mandatoryList = draft.mandatoryCourses ?? [];
    const addableMandatory = mandatoryList.filter(
        (course) => course.isOfferedInTerm && course.offeringId && !selected.has(course.offeringId)
    );
    const selectedMandatoryHours = form.reduce((sum, offeringId) => {
        const course = courses.get(offeringId);
        return sum + (course?.isMandatory && Number.isInteger(course.creditHours) ? course.creditHours : 0);
    }, 0);

    // Req 60: bachelor-project accompanying course counts across current form selection.
    const selectedCourseDocs = form.map((id) => courses.get(id)).filter((course) => course?.available);
    const bpCoreCount = selectedCourseDocs.filter((course) => course.bachelorCategory === "core").length;
    const bpHumanityCount = selectedCourseDocs.filter((course) => course.bachelorCategory === "humanity").length;
    const bpTotalCount = selectedCourseDocs.length;
    const isBachelorDraft = Boolean(draft.bachelorProject);

    let otherCoursesBlockedReason = "";
    if (isBachelorDraft) {
        if (bpTotalCount >= 4) {
            otherCoursesBlockedReason = "A bachelor-project schedule may include at most 4 accompanying courses.";
        } else if (creditHours.remaining !== null && creditHours.remaining <= 0) {
            otherCoursesBlockedReason = "All settled extra hours are already used. Request and settle additional extra hours before adding another course with the bachelor project.";
        }
    } else if (addableMandatory.length > 0) {
        otherCoursesBlockedReason = `Select all offered mandatory courses (${addableMandatory.map((c) => c.canonicalCode).join(", ")}) before adding other courses.`;
    } else if (creditHours.allowed !== null && selectedMandatoryHours >= creditHours.allowed + creditHours.extra) {
        otherCoursesBlockedReason = `Mandatory courses consume ${selectedMandatoryHours} of ${creditHours.allowed + creditHours.extra} available credit hours. Approved and settled extra hours are required before adding other courses.`;
    }

    function change(next) {
        if (writing.current) return;
        setSaveError("");
        setStale(false);
        setForm(next);
    }

    function addCourse(offeringId) {
        if (selected.has(offeringId)) return;
        change([...form, offeringId]);
    }

    function addAllMandatory() {
        const toAdd = addableMandatory.map((course) => course.offeringId).filter((id) => !selected.has(id));
        if (toAdd.length === 0) return;
        change([...form, ...toAdd]);
    }

    async function saveBachelorProject() {
        if (writing.current || bpBusy || hasChanges) return;
        setBpBusy(true);
        setBpError("");
        setBpNotice("");
        try {
            const { data } = await axiosClient.put(`/advising-schedules/${scheduleId}/bachelor-project`, {
                season: bpSeason,
                expectedUpdatedAt: draft.updatedAt,
            });
            setBpNotice(data.message);
            setLoadKey((key) => key + 1);
        } catch (error) {
            setBpError(requestError(error, "We could not save the bachelor project."));
        } finally {
            setBpBusy(false);
        }
    }

    async function deleteBachelorProject() {
        if (writing.current || bpBusy || hasChanges) return;
        const confirmed = await confirm({
            title: "Remove bachelor project from this draft?",
            message: "The standard semester credit-hour allowance will apply to this draft again.",
            confirmLabel: "Remove bachelor project",
            danger: true,
        });
        if (!confirmed) return;
        setBpBusy(true);
        setBpError("");
        setBpNotice("");
        try {
            const { data } = await axiosClient.delete(`/advising-schedules/${scheduleId}/bachelor-project`, {
                data: { expectedUpdatedAt: draft.updatedAt },
            });
            setBpNotice(data.message);
            setLoadKey((key) => key + 1);
        } catch (error) {
            setBpError(requestError(error, "We could not remove the bachelor project."));
        } finally {
            setBpBusy(false);
        }
    }

    function removeCourse(offeringId) {
        if (writing.current) return;
        change(form.filter((id) => id !== offeringId));
        setOpenSessions((current) => {
            const next = new Set(current);
            next.delete(offeringId);
            return next;
        });
        // The remove button is about to disappear, so keep the keyboard somewhere useful.
        requestAnimationFrame(() => selectedHeadingRef.current?.focus());
    }

    // A validation issue opens its course's sessions and moves there, so the fix is one step away.
    function showIssue(item) {
        if (writing.current) return;
        const offeringId = String(item.offeringId);
        setOpenSessions((current) => (current.has(offeringId) ? current : new Set(current).add(offeringId)));
        requestAnimationFrame(() => {
            const row = document.getElementById(`draft-course-${offeringId}`);
            if (!row) return;
            row.scrollIntoView({ block: "center" });
            row.focus({ preventScroll: true });
        });
    }

    function toggleSessions(offeringId) {
        if (writing.current) return;
        setOpenSessions((current) => {
            const next = new Set(current);
            if (next.has(offeringId)) next.delete(offeringId);
            else next.add(offeringId);
            return next;
        });
    }

    async function reloadDraft() {
        if (writing.current) return;
        if (hasChanges) {
            const confirmed = await confirm({
                title: "Reload this draft?",
                message: "Your changes that haven't been saved will be replaced by the latest saved draft.",
                confirmLabel: "Reload draft",
                danger: true,
            });
            if (!confirmed) return;
        }
        setLoadKey((key) => key + 1);
    }

    async function save() {
        if (writing.current) return;
        writing.current = true;
        setSaveError("");
        setStale(false);
        setSaving(true);
        try {
            const { data } = await axiosClient.put(`/advising-schedules/${scheduleId}`, {
                selectedCourses: form,
                expectedUpdatedAt: draft.updatedAt,
            });
            navigate(backTo, { state: { notice: data.message } });
        } catch (error) {
            const message = requestError(error, "We could not save this draft.");
            setStale(error.response?.status === STALE_STATUS && message.startsWith(STALE_TEXT));
            setSaveError(message);
            setSaving(false);
        } finally {
            writing.current = false;
        }
    }

    async function assignSessions(offeringId, choice) {
        if (writing.current) throw Object.assign(new Error("Draft save in progress"), {
            response: { status: 409, data: { message: "A draft change is already being saved. Wait and try again." } },
        });
        writing.current = true;
        setSaving(true);
        try {
            return await saveAndAssignSessions({ client: axiosClient, scheduleId, offeringId, choice,
                draft, selectedCourses: form, hasChanges, onSaved: sessionsAssigned });
        } finally {
            writing.current = false;
            setSaving(false);
        }
    }

    const description = [termName, student.studentId, student.major || "Major undeclared", `Semester ${student.currentSemester}`].filter(Boolean).join(" · ");
    const extraHoursPath = `${basePath}/${studentId}/extra-hours/new?academicTermId=${academicTerm._id}`;
    const mandatoryRequestsPath = `${basePath}/${studentId}/mandatory-courses?academicTermId=${academicTerm._id}`;

    return (
        <div className="draft-editor">
            <PageHeader title={`Draft schedule for ${student.fullName}`} description={description} breadcrumbs={[{ label: "Students", to: basePath }, { label: student.fullName, to: `${basePath}/${studentId}` }, { label: "Schedule", to: backTo }]} />
            {(notice || bpNotice) && (
                <Alert tone="success" onDismiss={() => { clearNotice(); setBpNotice(""); }}>
                    {notice || bpNotice}
                </Alert>
            )}
            {!draft.canEdit && <Alert tone="warning">{draft.editBlockedReason}</Alert>}

            <section className="card draft-credit-summary" aria-labelledby="draft-credit-heading">
                <div>
                    <h2 id="draft-credit-heading">Credit hours</h2>
                    <p className="draft-note">
                        {isBachelorDraft
                            ? `Bachelor project (${draft.bachelorProject.season}) is active: accompanying courses are treated as extra hours and must be approved and settled.`
                            : "Selected hours update as you add or remove courses. Extra hours count only after they are settled."}
                    </p>
                </div>
                <dl aria-live="polite" aria-atomic="true">
                    <div><dt>Selected</dt><dd>{creditHourValue(creditHours.selected)}</dd></div>
                    <div><dt>{isBachelorDraft ? "Allowed for courses" : "Allowed"}</dt><dd>{creditHourValue(creditHours.allowed)}</dd></div>
                    <div><dt>Extra</dt><dd>{creditHourValue(creditHours.extra)}</dd></div>
                    <div><dt>Remaining</dt><dd>{creditHourValue(creditHours.remaining)}</dd></div>
                </dl>
            </section>

            <div className="draft-columns">
                <div className="draft-main">
                    <section className="card draft-card" aria-labelledby="draft-bachelor-heading">
                        <div className="draft-card-head">
                            <div>
                                <h2 id="draft-bachelor-heading">Bachelor project</h2>
                                <p className="draft-note">
                                    {draft.bachelorProjectEligibility?.summary || "Eligibility could not be checked."}
                                </p>
                            </div>
                            {isBachelorDraft && (
                                <span className="badge badge-accent">Included · {draft.bachelorProject.season}</span>
                            )}
                        </div>

                        {bpError && <Alert tone="error" onDismiss={() => setBpError("")}>{bpError}</Alert>}

                        {isBachelorDraft ? (
                            <>
                                <p className="draft-note">
                                    Accompanying courses: {bpTotalCount} / 4 total ({bpCoreCount} / 2 core · {bpHumanityCount} / 2 humanities). All accompanying courses are treated as extra hours.
                                </p>
                                {draft.canEdit && (
                                    <div className="draft-bachelor-controls">
                                        <FormField label="Bachelor project season">
                                            <select
                                                value={bpSeason}
                                                disabled={bpBusy || saving || hasChanges}
                                                onChange={(event) => setBpSeason(event.target.value)}
                                            >
                                                <option value="Winter">Winter</option>
                                                <option value="Spring">Spring</option>
                                            </select>
                                        </FormField>
                                        <div className="draft-bachelor-actions">
                                            <Button
                                                className="btn-outline-danger"
                                                disabled={bpBusy || saving || hasChanges}
                                                onClick={deleteBachelorProject}
                                            >
                                                Remove bachelor project
                                            </Button>
                                            <Button
                                                loading={bpBusy}
                                                disabled={saving || hasChanges || bpSeason === draft.bachelorProject.season}
                                                onClick={saveBachelorProject}
                                            >
                                                Update season
                                            </Button>
                                        </div>
                                    </div>
                                )}
                                {draft.canEdit && hasChanges && (
                                    <p className="draft-note">Save or discard your course changes before modifying the bachelor project.</p>
                                )}
                                {draft.canEdit && user.permissionRole === "advisor" && (
                                    <Link className="draft-inline-link" to={extraHoursPath}>
                                        Request extra hours for bachelor-project courses
                                    </Link>
                                )}
                            </>
                        ) : draft.bachelorProjectEligibility?.eligible ? (
                            draft.canEdit ? (
                                <>
                                    <div className="draft-bachelor-controls">
                                        <FormField label="Bachelor project season">
                                            <select
                                                value={bpSeason}
                                                disabled={bpBusy || saving || hasChanges}
                                                onChange={(event) => setBpSeason(event.target.value)}
                                            >
                                                <option value="Winter">Winter</option>
                                                <option value="Spring">Spring</option>
                                            </select>
                                        </FormField>
                                        <Button
                                            loading={bpBusy}
                                            disabled={saving || hasChanges}
                                            onClick={saveBachelorProject}
                                        >
                                            Add bachelor project
                                        </Button>
                                    </div>
                                    {hasChanges && (
                                        <p className="draft-note">Save or discard your course changes before adding the bachelor project.</p>
                                    )}
                                </>
                            ) : (
                                <p className="draft-note">This student is eligible for the bachelor project, but the draft can no longer be edited.</p>
                            )
                        ) : (
                            <p className="draft-note">
                                Requires completion of all semester 1–6 courses (excluding German, with at most 2 failed) and all English courses including RPW.
                            </p>
                        )}
                    </section>

                    <section className="card draft-card" aria-labelledby="draft-selected-heading">
                        <h2 id="draft-selected-heading" ref={selectedHeadingRef} tabIndex={-1}>Chosen courses</h2>
                        <p className="draft-note">
                            {draft.updatedBy ? `Last saved ${formatDateTime(draft.updatedAt)} by ${draft.updatedBy.fullName}. ` : ""}
                            A draft can be saved incomplete. The student can't see it yet.
                        </p>
                        {form.length === 0 ? (
                            <p className="draft-note">No courses chosen yet.{draft.canEdit && addable.length > 0 ? " Add them from the eligible courses below." : ""}</p>
                        ) : (
                            <div className="draft-table-wrap">
                                <table className="table draft-table">
                                    <thead>
                                        <tr>
                                            <th scope="col">Course</th>
                                            <th scope="col">Credit hours</th>
                                            <th scope="col"><span className="sr-only">Sessions</span></th>
                                            {draft.canEdit && <th scope="col"><span className="sr-only">Remove</span></th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {form.map((offeringId) => {
                                            const course = courses.get(offeringId);
                                            const unavailable = !course?.available;
                                            const open = openSessions.has(offeringId);
                                            const code = course?.canonicalCode ?? "This course";
                                            return (
                                                <Fragment key={offeringId}>
                                                    <tr id={`draft-course-${offeringId}`} tabIndex={-1} className="draft-course-row">
                                                        <td>
                                                            {unavailable ? <span className="muted">A course that is no longer offered</span> : courseLabel(course)}
                                                            {unavailable && <span className="field-error">Its offering was deleted. It will be removed when you save.</span>}
                                                            {!unavailable && !course.isPublished && <span className="field-error">No longer published for this term.</span>}
                                                            {course?.isMandatory && <small className="draft-mandatory">Mandatory. It stays unless a mandatory-course removal request is approved.</small>}
                                                            {!unavailable && course.saved && <small className="draft-mandatory">{assignedSummary(draft.sessions, offeringId)}</small>}
                                                        </td>
                                                        <td>{unavailable ? "—" : course.creditHours}</td>
                                                        <td>
                                                            {!unavailable && course.isPublished && (
                                                                <Button
                                                                    className="btn-sm"
                                                                    icon={open ? ChevronUp : ChevronDown}
                                                                    aria-expanded={open}
                                                                    aria-controls={`draft-sessions-${offeringId}`}
                                                                    disabled={saving}
                                                                    onClick={() => toggleSessions(offeringId)}
                                                                >
                                                                    {open ? "Hide sessions" : "Show sessions"}
                                                                </Button>
                                                            )}
                                                        </td>
                                                        {draft.canEdit && (
                                                            <td className="draft-row-remove">
                                                                {course?.isMandatory
                                                                    ? <span className="badge">Mandatory</span>
                                                                    : <IconButton icon={X} disabled={saving} label={`Remove ${code}`} onClick={() => removeCourse(offeringId)} />}
                                                            </td>
                                                        )}
                                                    </tr>
                                                    {open && (
                                                        <tr className="draft-sessions-row">
                                                            <td colSpan={draft.canEdit ? 4 : 3} id={`draft-sessions-${offeringId}`}>
                                                                <DraftCourseSessions
                                                                    scheduleId={scheduleId}
                                                                    offeringId={offeringId}
                                                                    courseCode={code}
                                                                    draft={draft}
                                                                    canAssign={draft.canEdit}
                                                                    busy={saving}
                                                                    onAssign={assignSessions}
                                                                    onReload={reloadDraft}
                                                                    onDirtyChange={markSessionsPending}
                                                                />
                                                            </td>
                                                        </tr>
                                                    )}
                                                </Fragment>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>

                    {draft.canEdit && (
                        <>
                            <section className="card draft-card" aria-labelledby="draft-mandatory-heading">
                                <div className="draft-card-head">
                                    <div>
                                        <h2 id="draft-mandatory-heading">Mandatory courses</h2>
                                        <p className="draft-note">
                                            Mandatory courses are selected before other courses and count against available credit hours.
                                        </p>
                                    </div>
                                    {addableMandatory.length > 1 && (
                                        <Button className="btn-sm" disabled={saving} icon={Plus} onClick={addAllMandatory}>
                                            Add all offered mandatory courses
                                        </Button>
                                    )}
                                </div>
                                {mandatoryList.length === 0 ? (
                                    <p className="draft-note">No mandatory courses are required for this student in {termName}.</p>
                                ) : (
                                    <div className="draft-table-wrap">
                                        <table className="table draft-table">
                                            <thead>
                                                <tr>
                                                    <th scope="col">Course</th>
                                                    <th scope="col">Credit hours</th>
                                                    <th scope="col">Reason</th>
                                                    <th scope="col">Prerequisites</th>
                                                    <th scope="col"><span className="sr-only">Add</span></th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {mandatoryList.map((course) => {
                                                    const inDraft = course.offeringId && selected.has(course.offeringId);
                                                    return (
                                                        <tr key={course.courseId}>
                                                            <td>{courseLabel(course)}</td>
                                                            <td>{course.creditHours}</td>
                                                            <td>{course.basis === "unattended" ? "Unattended" : "Failed"}</td>
                                                            <td>{course.prerequisites?.length ? course.prerequisites.join(", ") : <span className="muted">None</span>}</td>
                                                            <td className="draft-row-action">
                                                                {inDraft ? (
                                                                    <span className="badge badge-success">In draft</span>
                                                                ) : !course.isOfferedInTerm ? (
                                                                    <span className="muted">Not offered in {termName}</span>
                                                                ) : (
                                                                    <Button
                                                                        className="btn-sm"
                                                                        disabled={saving}
                                                                        icon={Plus}
                                                                        aria-label={`Add mandatory ${course.canonicalCode}`}
                                                                        onClick={() => addCourse(course.offeringId)}
                                                                    >
                                                                        Add
                                                                    </Button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                                <Link className="draft-inline-link" to={mandatoryRequestsPath}>
                                    Manage mandatory-course removal requests
                                </Link>
                            </section>

                            <section className="card draft-card" aria-labelledby="draft-eligible-heading">
                                <h2 id="draft-eligible-heading">Other eligible courses</h2>
                                <p className="draft-note">
                                    {isBachelorDraft
                                        ? `Up to 2 core and 2 humanities courses (max 4 total) may accompany the bachelor project in ${termName}. All are treated as extra hours.`
                                        : `Published for ${termName} and offered in its season, not yet passed, with every prerequisite passed, and up to semester ${student.currentSemester}. Eligible electives are included; mandatory courses are listed above.`}
                                </p>
                                {otherCoursesBlockedReason && (
                                    <Alert tone="warning">
                                        {otherCoursesBlockedReason}{" "}
                                        {user.permissionRole === "advisor" && (
                                            <Link to={extraHoursPath}>Request extra hours</Link>
                                        )}
                                    </Alert>
                                )}
                                {state.eligible.length === 0 && addable.length === 0 ? (
                                    <p className="draft-note">No other courses are open to this student in {termName}. An administrator publishes offerings in Course offerings.</p>
                                ) : addable.length === 0 ? (
                                    <p className="draft-note">Every eligible course is in this draft.</p>
                                ) : (
                                    <div className="draft-table-wrap">
                                        <table className="table draft-table">
                                            <thead>
                                                <tr>
                                                    <th scope="col">Course</th>
                                                    <th scope="col">Semester</th>
                                                    <th scope="col">Credit hours</th>
                                                    <th scope="col">Prerequisites</th>
                                                    <th scope="col"><span className="sr-only">Add</span></th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {addable.map((course) => {
                                                    const bpCategoryBlocked = isBachelorDraft && (
                                                        (course.bachelorCategory === "core" && bpCoreCount >= 2)
                                                        || (course.bachelorCategory === "humanity" && bpHumanityCount >= 2)
                                                    );
                                                    const disableAdd = Boolean(otherCoursesBlockedReason) || bpCategoryBlocked;
                                                    return (
                                                        <tr key={course.offeringId}>
                                                            <td>
                                                                {courseLabel(course)}
                                                                {isBachelorDraft && course.bachelorCategory && (
                                                                    <small className="draft-mandatory">
                                                                        {course.bachelorCategory === "humanity" ? "Humanities" : "Core"}
                                                                    </small>
                                                                )}
                                                            </td>
                                                            <td>{course.recommendedSemester ?? "—"}</td>
                                                            <td>{course.creditHours}</td>
                                                            <td>{course.prerequisites?.length ? course.prerequisites.join(", ") : <span className="muted">None</span>}</td>
                                                            <td className="draft-row-action">
                                                                {bpCategoryBlocked && !otherCoursesBlockedReason ? (
                                                                    <span className="muted">
                                                                        {course.bachelorCategory === "core" ? "2/2 core used" : "2/2 humanities used"}
                                                                    </span>
                                                                ) : (
                                                                    <Button
                                                                        className="btn-sm"
                                                                        icon={Plus}
                                                                        disabled={saving || disableAdd}
                                                                        aria-label={`Add ${course.canonicalCode}`}
                                                                        onClick={() => addCourse(course.offeringId)}
                                                                    >
                                                                        Add
                                                                    </Button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </section>
                        </>
                    )}

                    {draft.sessions.length > 0 && (
                        <section className="card draft-card" aria-labelledby="draft-week-heading">
                            <h2 id="draft-week-heading">Assigned sessions</h2>
                            <GucCalendar sessions={draft.sessions} />
                        </section>
                    )}
                </div>

                <div className="draft-side">
                    {/* Req 79: issues in the saved draft, beside the courses while editing. */}
                    <div className="card draft-card">
                        <DraftValidation scheduleId={scheduleId} savedAt={draft.updatedAt} stale={hasChanges} onIssueSelect={showIssue} />
                    </div>
                    <PreferencesCard preferences={draft.schedulingPreferences} />
                </div>
            </div>

            {draft.canEdit && (
                <FormActions error={saveError} hint={hasChanges ? "You have unsaved changes." : "No unsaved changes."}>
                    {stale && <Button onClick={reloadDraft}>Reload draft</Button>}
                    <Link className="btn btn-outline-primary" to={backTo}>Cancel</Link>
                    <Button variant="primary" loading={saving} onClick={save}>Save draft</Button>
                </FormActions>
            )}
        </div>
    );
}
