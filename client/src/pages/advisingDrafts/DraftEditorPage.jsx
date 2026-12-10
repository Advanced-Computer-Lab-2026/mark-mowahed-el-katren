import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronDown, ChevronUp, Plus, X } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import GucCalendar from "../../components/GucCalendar.jsx";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Alert, Button, ErrorState, FormField, IconButton, LoadingState, PageHeader, useConfirm } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { formatDateTime, formatPreference, formatTerm, getStudentArea } from "../students/studentsShared.js";
import DraftCourseSessions from "./DraftCourseSessions.jsx";
import DraftValidation from "./DraftValidation.jsx";
import EligibleCoursePicker from "./EligibleCoursePicker.jsx";
import ScheduleSuggestions from "./ScheduleSuggestions.jsx";
import { saveAndAssignSessions } from "./saveAndAssignSessions.js";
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
    // Req 60/63 and session writes: one draft write at a time, so a second click can't race the first.
    const writing = useRef(false);

    const [loadKey, setLoadKey] = useState(0);
    const [state, setState] = useState({ status: "loading" });
    const [openSessions, setOpenSessions] = useState(() => new Set());
    // The course being added or removed.
    const [saving, setSaving] = useState("");
    // The course just added, so its row in Chosen courses can show where it went.
    const [justAdded, setJustAdded] = useState("");
    const [saveError, setSaveError] = useState("");
    const [stale, setStale] = useState(false);
    // Courses with a session choice that hasn't been assigned yet (Req 76).
    const [pendingSessions, setPendingSessions] = useState(() => new Set());
    // Those choices' sessions, by offering, for the weekly diagram.
    const [previews, setPreviews] = useState(() => new Map());
    // Req 60: bachelor project season and its save state.
    const [bpSeason, setBpSeason] = useState("Winter");
    const [bpBusy, setBpBusy] = useState(false);
    const [bpError, setBpError] = useState("");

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
            ...(draft.mandatoryCourses ?? [])
                .filter((course) => course.isOfferedInTerm && course.offeringId)
                .map((course) => [course.offeringId, { ...course, available: true, isPublished: true, isMandatory: true }]),
            ...state.eligible.map((course) => [course.offeringId, { ...course, available: true, isPublished: true }]),
            ...draft.selectedCourses.map((course) => [course.offeringId, course]),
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
    const selected = new Set(form);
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

    // Bachelor-project categories that are already full can't take another course of that kind.
    const pickable = otherCoursesBlockedReason ? [] : addable.filter((course) => !(isBachelorDraft && (
        (course.bachelorCategory === "core" && bpCoreCount >= 2) || (course.bachelorCategory === "humanity" && bpHumanityCount >= 2))));

    function showError(error, fallback) {
        const message = requestError(error, fallback);
        setStale(error.response?.status === STALE_STATUS && message.startsWith(STALE_TEXT));
        setSaveError(message);
    }

    // Req 72/74: save the course list, then read the eligible list again since it leaves out chosen courses.
    async function saveCourses(next, offeringId, expectedUpdatedAt = draft.updatedAt) {
        if (writing.current) return false;
        writing.current = true;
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
            writing.current = false;
            setSaving("");
        }
    }

    async function addCourse(offeringId) {
        if (!(await saveCourses([...form, offeringId], offeringId))) return;
        setJustAdded(offeringId);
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

    async function addAllMandatory() {
        const toAdd = addableMandatory.map((course) => course.offeringId).filter((id) => !selected.has(id));
        if (toAdd.length === 0) return;
        await saveCourses([...form, ...toAdd], "mandatory");
    }

    async function saveBachelorProject() {
        if (writing.current || bpBusy || saving || pendingSessions.size > 0) return;
        setBpBusy(true);
        setBpError("");
        try {
            await axiosClient.put(`/advising-schedules/${scheduleId}/bachelor-project`, {
                season: bpSeason,
                expectedUpdatedAt: draft.updatedAt,
            });
            setLoadKey((key) => key + 1);
        } catch (error) {
            setBpError(requestError(error, "We could not save the bachelor project."));
        } finally {
            setBpBusy(false);
        }
    }

    async function deleteBachelorProject() {
        if (writing.current || bpBusy || saving || pendingSessions.size > 0) return;
        const confirmed = await confirm({
            title: "Remove bachelor project from this draft?",
            message: "The standard semester credit-hour allowance will apply to this draft again.",
            confirmLabel: "Remove bachelor project",
            danger: true,
        });
        if (!confirmed) return;
        setBpBusy(true);
        setBpError("");
        try {
            await axiosClient.delete(`/advising-schedules/${scheduleId}/bachelor-project`, {
                data: { expectedUpdatedAt: draft.updatedAt },
            });
            setLoadKey((key) => key + 1);
        } catch (error) {
            setBpError(requestError(error, "We could not remove the bachelor project."));
        } finally {
            setBpBusy(false);
        }
    }

    // Req 76: reserve the chosen sessions. The draft has no unsaved course changes (each course saves as it is added).
    async function assignSessions(offeringId, choice) {
        if (writing.current || saving) throw Object.assign(new Error("Draft save in progress"), {
            response: { status: 409, data: { message: "A draft change is already being saved. Wait and try again." } },
        });
        writing.current = true;
        setSaving(offeringId);
        try {
            return await saveAndAssignSessions({ client: axiosClient, scheduleId, offeringId, choice,
                draft, selectedCourses: form, hasChanges: false, onSaved: sessionsAssigned });
        } finally {
            writing.current = false;
            setSaving("");
        }
    }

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

    async function applySuggestedExample(option) {
        if (writing.current || saving || bpBusy || pendingSessions.size > 0) {
            throw new Error("Finish or save your current draft edits before applying an example.");
        }
        writing.current = true;
        setSaving("apply-example");
        setSaveError("");
        setStale(false);

        let latestDraft = draft;
        let wroteAnything = false;

        try {
            const targetCourses = Array.isArray(option?.selectedCourses) ? option.selectedCourses.map(String) : [];
            const sameSelection = targetCourses.length === form.length
                && targetCourses.every((id) => selected.has(id));

            if (!sameSelection) {
                const { data } = await axiosClient.put(`/advising-schedules/${scheduleId}`, {
                    selectedCourses: targetCourses,
                    expectedUpdatedAt: latestDraft.updatedAt,
                });
                latestDraft = data.schedule;
                wroteAnything = true;
            }

            for (const entry of option?.entries ?? []) {
                const offeringId = String(entry.offeringId);
                const { data } = await axiosClient.put(`/advising-schedules/${scheduleId}/offerings/${offeringId}/sessions`, {
                    lectureSlot: entry.lectureSlot ?? null,
                    tutorialSlot: entry.tutorialSlot ?? null,
                    labSlot: entry.labSlot ?? null,
                    expectedUpdatedAt: latestDraft.updatedAt,
                });
                latestDraft = data.schedule;
                wroteAnything = true;
            }

            const eligible = await axiosClient.get(`/advising-schedules/${scheduleId}/eligible-courses`)
                .then((response) => response.data.courses)
                .catch(() => state.eligible.filter((course) => !targetCourses.includes(course.offeringId)));

            setPendingSessions(new Set());
            setPreviews(new Map());
            setOpenSessions(new Set());
            setStale(false);
            setSaveError("");
            setState({ status: "ready", draft: latestDraft, eligible });
        } catch (error) {
            if (wroteAnything) {
                setLoadKey((key) => key + 1);
            }
            throw error;
        } finally {
            writing.current = false;
            setSaving("");
        }
    }

    const description = [termName, student.studentId, student.major || "Major undeclared", `Semester ${student.currentSemester}`].filter(Boolean).join(" · ");
    const calendarSessions = weekSessions(draft.sessions, previews);
    const extraHoursPath = `${basePath}/${studentId}/extra-hours/new?academicTermId=${academicTerm._id}`;
    const mandatoryRequestsPath = `${basePath}/${studentId}/mandatory-courses?academicTermId=${academicTerm._id}`;

    return (
        <div className="draft-editor">
            <PageHeader title={`Draft schedule for ${student.fullName}`} description={description} back={back} />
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
                                                disabled={bpBusy || saving || pendingSessions.size > 0}
                                                onChange={(event) => setBpSeason(event.target.value)}
                                            >
                                                <option value="Winter">Winter</option>
                                                <option value="Spring">Spring</option>
                                            </select>
                                        </FormField>
                                        <div className="draft-bachelor-actions">
                                            <Button
                                                className="btn-outline-danger"
                                                disabled={bpBusy || saving || pendingSessions.size > 0}
                                                onClick={deleteBachelorProject}
                                            >
                                                Remove bachelor project
                                            </Button>
                                            <Button
                                                loading={bpBusy}
                                                disabled={saving || pendingSessions.size > 0 || bpSeason === draft.bachelorProject.season}
                                                onClick={saveBachelorProject}
                                            >
                                                Update season
                                            </Button>
                                        </div>
                                    </div>
                                )}
                                {draft.canEdit && pendingSessions.size > 0 && (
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
                                                disabled={bpBusy || saving || pendingSessions.size > 0}
                                                onChange={(event) => setBpSeason(event.target.value)}
                                            >
                                                <option value="Winter">Winter</option>
                                                <option value="Spring">Spring</option>
                                            </select>
                                        </FormField>
                                        <Button
                                            loading={bpBusy}
                                            disabled={saving || pendingSessions.size > 0}
                                            onClick={saveBachelorProject}
                                        >
                                            Add bachelor project
                                        </Button>
                                    </div>
                                    {pendingSessions.size > 0 && (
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
                                                    <tr className={justAdded === offeringId ? "draft-course-added" : undefined} onAnimationEnd={() => setJustAdded("")}>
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
                                                                    busy={Boolean(saving)}
                                                                    onAssign={assignSessions}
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
                    )}

                    {draft.canEdit && (
                        <section className="card draft-card" aria-labelledby="draft-eligible-heading">
                            <div className="course-picker-head">
                                <h2 id="draft-eligible-heading">Add courses</h2>
                                {creditHours.remaining !== null && (
                                    <span className={`course-picker-hours ${creditHours.remaining < 0 ? "is-over" : ""}`}>
                                        {creditHours.selected} of {creditHours.allowed + creditHours.extra} hours used · {creditHours.remaining >= 0 ? `${creditHours.remaining} left` : `${-creditHours.remaining} over`}
                                    </span>
                                )}
                            </div>
                            {addable.length === 0 ? (
                                <p className="draft-note">{form.length > 0
                                    ? "Every eligible course is in this draft."
                                    : `No other courses are open to this student in ${termName}. An administrator publishes offerings in Course offerings.`}</p>
                            ) : (
                                <>
                                {otherCoursesBlockedReason && (
                                    <Alert tone="warning">
                                        {otherCoursesBlockedReason}{" "}
                                        {user.permissionRole === "advisor" && <Link to={extraHoursPath}>Request extra hours</Link>}
                                    </Alert>
                                )}
                                <EligibleCoursePicker
                                    courses={pickable}
                                    currentSemester={student.currentSemester}
                                    remaining={creditHours.remaining}
                                    used={creditHours.selected}
                                    limit={creditHours.allowed === null ? null : creditHours.allowed + creditHours.extra}
                                    saving={saving}
                                    onAdd={addCourse}
                                />
                                </>
                            )}
                        </section>
                    )}

                    {draft.canEdit && (
                        <ScheduleSuggestions
                            scheduleId={scheduleId}
                            canEdit={draft.canEdit}
                            draftUpdatedAt={draft.updatedAt}
                            draftBusy={Boolean(saving) || bpBusy || pendingSessions.size > 0}
                            onApplyExample={applySuggestedExample}
                        />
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
                        <DraftValidation scheduleId={scheduleId} savedAt={draft.updatedAt} onIssueSelect={showIssue} />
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
