import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronDown, ChevronUp, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import GucCalendar from "../../components/GucCalendar.jsx";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Alert, Button, ErrorState, IconButton, LoadingState, PageHeader, useConfirm } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { formatDateTime, formatPreference, formatTerm, getStudentArea } from "../students/studentsShared.js";
import DraftCourseSessions from "./DraftCourseSessions.jsx";
import DraftValidation from "./DraftValidation.jsx";
import EligibleCoursePicker from "./EligibleCoursePicker.jsx";
import { SESSION_GROUPS, STALE_STATUS, STALE_TEXT, courseLabel, formatCredits, requestError } from "./advisingDraftsShared.js";
import "./AdvisingDrafts.css";

// Req 76: what a course has assigned, read in its row without opening the sessions.
function assignedSummary(sessions, offeringId) {
    const assigned = sessions.filter((session) => session.offeringId === offeringId);
    if (assigned.length === 0) return "No sessions assigned";
    // A group meeting twice a week has a session per meeting; name the group once (D02).
    const ordered = SESSION_GROUPS.flatMap(({ type }) => assigned.filter((session) => session.type === type).slice(0, 1));
    return `Assigned: ${ordered.map((session) => `${session.type} group ${session.groupNumber}`).join(", ")}`;
}

// Req 73: update selected and remaining totals as staff add or remove courses,
// using course-hour values and settled extra hours supplied by the server.
function draftCreditHourSummary(draft, selectedOfferingIds, courses) {
    const offeringIds = new Set([
        ...selectedOfferingIds,
        ...draft.sessions.map((session) => session.offeringId),
    ]);
    const selected = [...offeringIds].reduce((total, offeringId) => {
        const hours = courses.get(offeringId)?.creditHours;
        return total + (Number.isInteger(hours) ? hours : 0);
    }, 0);
    const { allowed, extra } = draft.creditHours;

    return {
        selected,
        allowed,
        extra,
        remaining: allowed === null ? null : allowed + extra - selected,
    };
}

// The weekly diagram: assigned sessions, with a course's chosen-but-unassigned sessions in
// place of its assigned ones, and every overlap marked.
function weekSessions(assigned, previews) {
    const savedIds = new Set(assigned.map((session) => String(session.slotId)));
    const sessions = [
        ...assigned.filter((session) => !previews.has(String(session.offeringId))),
        ...[...previews.values()].flat().map((session) => ({ ...session, preview: !savedIds.has(String(session.slotId)) })),
    ];
    return sessions.map((session) => ({
        ...session,
        conflict: sessions.some((other) => other !== session && other.day === session.day
            && other.startTime < session.endTime && session.startTime < other.endTime),
    }));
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
// Adding or removing a course saves at once, so its sessions can be chosen straight away and
// appear in the weekly schedule as they are chosen.
export default function DraftEditorPage() {
    const { studentId, scheduleId } = useParams();
    const { user } = useAuth();
    const { basePath } = getStudentArea(user.permissionRole);
    const confirm = useConfirm();
    const selectedHeadingRef = useRef(null);

    const [loadKey, setLoadKey] = useState(0);
    const [state, setState] = useState({ status: "loading" });
    const [openSessions, setOpenSessions] = useState(() => new Set());
    // The course being added or removed.
    const [saving, setSaving] = useState("");
    const [saveError, setSaveError] = useState("");
    const [stale, setStale] = useState(false);
    // Courses with a session choice that hasn't been assigned yet (Req 76).
    const [pendingSessions, setPendingSessions] = useState(() => new Set());
    // Those choices' sessions, by offering, for the weekly diagram.
    const [previews, setPreviews] = useState(() => new Map());

    const markSessionsPending = useCallback((offeringId, pending) => {
        setPendingSessions((current) => {
            if (current.has(offeringId) === pending) return current;
            const next = new Set(current);
            if (pending) next.add(offeringId);
            else next.delete(offeringId);
            return next;
        });
    }, []);

    const previewSessions = useCallback((offeringId, sessions) => {
        setPreviews((current) => {
            const key = String(offeringId);
            if (!sessions && !current.has(key)) return current;
            const next = new Map(current);
            if (sessions) next.set(key, sessions);
            else next.delete(key);
            return next;
        });
    }, []);

    // An assignment writes the draft, so the page takes the returned draft as its new saved state.
    const sessionsAssigned = useCallback((schedule) => {
        setStale(false);
        setSaveError("");
        setState((current) => (current.status === "ready" ? { ...current, draft: schedule } : current));
    }, []);

    const backTo = `${basePath}/${studentId}/schedule`;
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
                setOpenSessions(new Set());
                setStale(false);
                setSaveError("");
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

    // Everything known about each course the page may show, from the draft and the eligible list.
    const courses = useMemo(() => {
        if (!draft) return new Map();
        return new Map([
            ...draft.selectedCourses.map((course) => [course.offeringId, course]),
            ...state.eligible.map((course) => [course.offeringId, { ...course, available: true, isPublished: true }]),
        ]);
    }, [draft, state.eligible]);

    useUnsavedChanges(pendingSessions.size > 0);

    if (!ready) {
        return (
            <div>
                <PageHeader title="Draft schedule" back={back} />
                {state.status === "error"
                    ? <ErrorState message={state.message} onRetry={state.canRetry ? () => setLoadKey((key) => key + 1) : undefined} />
                    : <LoadingState label="Loading draft schedule..." />}
            </div>
        );
    }

    const { student, academicTerm } = draft;
    const termName = formatTerm(academicTerm);
    const form = draft.selectedCourses.map((course) => course.offeringId);
    // The eligible list leaves out courses already in the draft.
    const addable = [...state.eligible]
        .sort((left, right) => (left.recommendedSemester ?? 0) - (right.recommendedSemester ?? 0) || left.canonicalCode.localeCompare(right.canonicalCode));
    const creditHours = draftCreditHourSummary(draft, form, courses);

    function showError(error, fallback) {
        const message = requestError(error, fallback);
        setStale(error.response?.status === STALE_STATUS && message.startsWith(STALE_TEXT));
        setSaveError(message);
    }

    // Req 72/74: save the course list, then read the eligible list again since it leaves out chosen courses.
    async function saveCourses(next, offeringId, expectedUpdatedAt = draft.updatedAt) {
        setSaveError("");
        setStale(false);
        setSaving(offeringId);
        try {
            const { data } = await axiosClient.put(`/advising-schedules/${scheduleId}`, {
                selectedCourses: next,
                expectedUpdatedAt,
            });
            const eligible = await axiosClient.get(`/advising-schedules/${scheduleId}/eligible-courses`)
                .then((response) => response.data.courses)
                .catch(() => state.eligible.filter((course) => !next.includes(course.offeringId)));
            setState((current) => ({ ...current, draft: data.schedule, eligible }));
            return true;
        } catch (error) {
            showError(error, "We could not save this draft.");
            return false;
        } finally {
            setSaving("");
        }
    }

    async function addCourse(offeringId) {
        if (!(await saveCourses([...form, offeringId], offeringId))) return;
        // The session choice opens under the new course. The Add button has gone, so focus moves there.
        setOpenSessions((current) => new Set(current).add(offeringId));
        requestAnimationFrame(() => {
            const panel = document.getElementById(`draft-sessions-${offeringId}`);
            panel?.focus({ preventScroll: true });
            panel?.scrollIntoView({ block: "center" });
        });
    }

    async function removeCourse(offeringId) {
        const code = courses.get(offeringId)?.canonicalCode ?? "this course";
        let expectedUpdatedAt = draft.updatedAt;
        // A course with assigned sessions releases its seats first, after a confirmation.
        if (draft.sessions.some((session) => session.offeringId === offeringId)) {
            const confirmed = await confirm({
                title: `Remove ${code}?`,
                message: `${student.fullName}'s seats in its sessions are released straight away, so another student can take them.`,
                confirmLabel: "Remove course",
                danger: true,
            });
            if (!confirmed) return;
            setSaveError("");
            setSaving(offeringId);
            try {
                const { data } = await axiosClient.put(`/advising-schedules/${scheduleId}/offerings/${offeringId}/sessions`, {
                    lectureSlot: null,
                    tutorialSlot: null,
                    labSlot: null,
                    expectedUpdatedAt,
                });
                expectedUpdatedAt = data.schedule.updatedAt;
                setState((current) => ({ ...current, draft: data.schedule }));
            } catch (error) {
                showError(error, `We could not remove the sessions of ${code}.`);
                setSaving("");
                return;
            }
        }
        if (!(await saveCourses(form.filter((id) => id !== offeringId), offeringId, expectedUpdatedAt))) return;
        setOpenSessions((current) => {
            const next = new Set(current);
            next.delete(offeringId);
            return next;
        });
        // The remove button is gone, so keep the keyboard somewhere useful.
        requestAnimationFrame(() => selectedHeadingRef.current?.focus());
    }

    function toggleSessions(offeringId) {
        setOpenSessions((current) => {
            const next = new Set(current);
            if (next.has(offeringId)) next.delete(offeringId);
            else next.add(offeringId);
            return next;
        });
    }

    async function reloadDraft() {
        if (pendingSessions.size > 0) {
            const confirmed = await confirm({
                title: "Reload this draft?",
                message: "Session choices you haven't assigned will be replaced by the latest saved draft.",
                confirmLabel: "Reload draft",
                danger: true,
            });
            if (!confirmed) return;
        }
        setLoadKey((key) => key + 1);
    }

    const description = [termName, student.studentId, student.major || "Major undeclared", `Semester ${student.currentSemester}`].filter(Boolean).join(" · ");
    const calendarSessions = weekSessions(draft.sessions, previews);

    return (
        <div className="draft-editor">
            <PageHeader title={`Draft schedule for ${student.fullName}`} description={description} back={back} />
            {!draft.canEdit && <Alert tone="warning">{draft.editBlockedReason}</Alert>}

            <section className="card draft-credit-summary" aria-labelledby="draft-credit-heading">
                <div>
                    <h2 id="draft-credit-heading">Credit hours</h2>
                    <p className="draft-note">Selected hours update as you add or remove courses. Extra hours count only after they are settled.</p>
                </div>
                <dl>
                    <div><dt>Selected</dt><dd>{creditHourValue(creditHours.selected)}</dd></div>
                    <div><dt>Allowed</dt><dd>{creditHourValue(creditHours.allowed)}</dd></div>
                    <div><dt>Extra</dt><dd>{creditHourValue(creditHours.extra)}</dd></div>
                    <div><dt>Remaining</dt><dd>{creditHourValue(creditHours.remaining)}</dd></div>
                </dl>
            </section>

            <div className="draft-columns">
                <div className="draft-main">
                    <section className="card draft-card" aria-labelledby="draft-selected-heading">
                        <h2 id="draft-selected-heading" ref={selectedHeadingRef} tabIndex={-1}>Chosen courses</h2>
                        <p className="draft-note">
                            {draft.updatedBy ? `Last saved ${formatDateTime(draft.updatedAt)} by ${draft.updatedBy.fullName}. ` : ""}
                            Courses save as you add them. A draft can stay incomplete, and the student can't see it yet.
                        </p>
                        {form.length === 0 ? (
                            <p className="draft-note">No courses chosen yet.{draft.canEdit && addable.length > 0 ? " Add them from Add courses below." : ""}</p>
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
                                                    <tr>
                                                        <td>
                                                            {unavailable ? <span className="muted">A course that is no longer offered</span> : courseLabel(course)}
                                                            {unavailable && <span className="field-error">Its offering was deleted. Remove it from the draft.</span>}
                                                            {!unavailable && !course.isPublished && <span className="field-error">No longer published for this term.</span>}
                                                            {course?.isMandatory && <small className="draft-mandatory">Mandatory. It stays unless a mandatory-course removal request is approved.</small>}
                                                            {!unavailable && <small className="draft-mandatory">{assignedSummary(draft.sessions, offeringId)}</small>}
                                                        </td>
                                                        <td>{unavailable ? "—" : course.creditHours}</td>
                                                        <td>
                                                            {!unavailable && course.isPublished && (
                                                                <Button
                                                                    className="btn-sm"
                                                                    icon={open ? ChevronUp : ChevronDown}
                                                                    aria-expanded={open}
                                                                    aria-controls={`draft-sessions-${offeringId}`}
                                                                    onClick={() => toggleSessions(offeringId)}
                                                                >
                                                                    {open ? "Hide sessions" : "Choose sessions"}
                                                                </Button>
                                                            )}
                                                        </td>
                                                        {draft.canEdit && (
                                                            <td className="draft-row-remove">
                                                                {course?.isMandatory
                                                                    ? <span className="badge">Mandatory</span>
                                                                    : <IconButton icon={X} label={`Remove ${code}`} disabled={Boolean(saving)} onClick={() => removeCourse(offeringId)} />}
                                                            </td>
                                                        )}
                                                    </tr>
                                                    {open && (
                                                        <tr className="draft-sessions-row">
                                                            <td colSpan={draft.canEdit ? 4 : 3} id={`draft-sessions-${offeringId}`} tabIndex={-1} aria-label={`${code} sessions`}>
                                                                <DraftCourseSessions
                                                                    scheduleId={scheduleId}
                                                                    offeringId={offeringId}
                                                                    courseCode={code}
                                                                    draft={draft}
                                                                    canAssign={draft.canEdit}
                                                                    onAssigned={sessionsAssigned}
                                                                    onReload={reloadDraft}
                                                                    onDirtyChange={markSessionsPending}
                                                                    onPreviewChange={previewSessions}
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
                        <section className="card draft-card" aria-labelledby="draft-eligible-heading">
                            <div className="course-picker-head">
                                <h2 id="draft-eligible-heading">Add courses</h2>
                                {creditHours.remaining !== null && (
                                    <span className={`course-picker-hours ${creditHours.remaining < 0 ? "is-over" : ""}`}>
                                        {creditHours.remaining >= 0 ? `${creditHours.remaining} h left` : `${-creditHours.remaining} h over`}
                                    </span>
                                )}
                            </div>
                            {addable.length === 0 ? (
                                <p className="draft-note">{form.length > 0
                                    ? "Every eligible course is in this draft."
                                    : `No other courses are open to this student in ${termName}. An administrator publishes offerings in Course offerings.`}</p>
                            ) : (
                                <EligibleCoursePicker
                                    courses={addable}
                                    currentSemester={student.currentSemester}
                                    remaining={creditHours.remaining}
                                    saving={saving}
                                    onAdd={addCourse}
                                />
                            )}
                        </section>
                    )}

                    {/* The student's week as it is built: assigned sessions, and choices not assigned yet. */}
                    <section className="card draft-card" aria-labelledby="draft-week-heading">
                        <h2 id="draft-week-heading">Weekly schedule</h2>
                        <p className="draft-note">
                            {previews.size > 0
                                ? "Dashed sessions are chosen but not assigned yet. Assign them to reserve the student's seats."
                                : form.length === 0
                                    ? "Add a course, then choose its sessions. They appear here as you choose them."
                                    : "Choose a course's sessions above. They appear here as you choose them."}
                        </p>
                        <GucCalendar sessions={calendarSessions} />
                    </section>
                </div>

                <div className="draft-side">
                    {/* Req 79: issues in the saved draft, beside the courses while editing. */}
                    <div className="card draft-card">
                        <DraftValidation scheduleId={scheduleId} savedAt={draft.updatedAt} />
                    </div>
                    <PreferencesCard preferences={draft.schedulingPreferences} />
                </div>
            </div>

            {draft.canEdit && (
                <FormActions error={saveError} hint={pendingSessions.size > 0 ? "Some session choices aren't assigned yet." : "Course changes are saved as you make them."}>
                    {stale && <Button onClick={reloadDraft}>Reload draft</Button>}
                    <Link className="btn btn-primary" to={backTo}>Done</Link>
                </FormActions>
            )}
        </div>
    );
}
