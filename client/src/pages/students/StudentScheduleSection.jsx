import { useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Calendar, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import GucCalendar from "../../components/GucCalendar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import CreateDraftDialog from "../advisingDrafts/CreateDraftDialog.jsx";
import DraftValidation from "../advisingDrafts/DraftValidation.jsx";
import { canBuildDrafts, draftEditorPath, formatCredits } from "../advisingDrafts/advisingDraftsShared.js";
import { SCHEDULE_STATUS_LABELS, formatDateTime, formatTerm, getStudentArea } from "./studentsShared.js";

function loadError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

// Reqs 62 and 74 for Advisors and Coordinators: what an advising student's draft holds, and the way into it.
function DraftSummary({ draft }) {
    if (draft.selectedCourses.length === 0) return <p className="student-card-note">No courses chosen yet.</p>;
    return (
        <ul className="student-list">
            {draft.selectedCourses.map((course) => (
                <li key={course.offeringId}>
                    {course.available ? <>
                        <span>{course.canonicalCode} — {course.title}</span>
                        <small className="muted">
                            {formatCredits(course.creditHours)}{course.isMandatory ? " · Mandatory" : ""}{course.isPublished ? "" : " · No longer published for this term"}
                        </small>
                    </> : <span className="muted">A course that is no longer offered</span>}
                </li>
            ))}
        </ul>
    );
}

export default function StudentScheduleSection() {
    const { student, root, search } = useOutletContext();
    const [searchParams] = useSearchParams();
    // Links such as an extra-hours request's "Open term schedule" name the term to show.
    const academicTermId = searchParams.get("academicTermId") || "";
    const { user } = useAuth();
    const { basePath } = getStudentArea(user.permissionRole);
    const canDraft = canBuildDrafts(user.permissionRole, student);
    const [notice, clearNotice] = useLocationNotice();
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const [creating, setCreating] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        setState({ status: "loading" });

        async function load() {
            try {
                const [scheduleResponse, termsResponse] = await Promise.all([
                    axiosClient.get(`/schedules/students/${student._id}`, { params: academicTermId ? { academicTermId } : {}, signal })
                        .catch((error) => (error.response?.status === 404 ? null : Promise.reject(error))),
                    canDraft ? axiosClient.get(`/advising-schedules/students/${student._id}/terms`, { signal }) : null,
                ]);
                const schedule = scheduleResponse?.data.schedule ?? null;
                const draft = canDraft && schedule?.scheduleType === "advising"
                    ? (await axiosClient.get(`/advising-schedules/${schedule.id}`, { signal })).data.schedule
                    : null;
                setState({ status: "ready", schedule, draft, terms: termsResponse?.data.terms ?? [] });
            } catch (error) {
                if (signal.aborted) return;
                setState({ status: "error", message: loadError(error, "We could not load this schedule.") });
            }
        }

        load();
        return () => controller.abort();
    }, [academicTermId, canDraft, reloadKey, student._id]);

    if (state.status === "loading") return <LoadingState label="Loading schedule..." />;
    if (state.status === "error") return <div className="card"><ErrorState message={state.message} onRetry={() => setReloadKey((key) => key + 1)} /></div>;

    const { schedule, draft, terms } = state;
    const openTerms = terms.filter((term) => term.isOpen && !term.schedule);
    const otherSchedules = terms.filter((term) => term.schedule && term.schedule._id !== schedule?.id);
    const canCreate = canDraft && student.isActive && openTerms.length > 0;

    const createButton = (label) => <Button variant={schedule ? "secondary" : "primary"} icon={Plus} onClick={() => setCreating(true)}>{label}</Button>;
    const dialog = creating && <CreateDraftDialog student={student} basePath={basePath} terms={openTerms} onClose={() => setCreating(false)} />;
    const noticeAlert = notice && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>;

    // Who acts next when no draft can be started.
    let createBlocked = "";
    if (canDraft && openTerms.length === 0) {
        createBlocked = terms.some((term) => term.isOpen)
            ? "Every term still open for advising already has a schedule for this student."
            : "No term is open for advising: every term's advising deadline has passed. An administrator sets deadlines in Academic terms.";
    } else if (canDraft && !student.isActive) {
        createBlocked = "This student's account is deactivated, so a schedule can't be created.";
    }

    if (!schedule) {
        return (
            <div className="card">
                {noticeAlert}
                {canDraft ? (
                    <EmptyState
                        icon={Calendar}
                        title="No schedule yet"
                        description={canCreate ? "Create a draft to start building this student's schedule. It stays hidden from the student until it's ready for review." : createBlocked}
                        action={canCreate ? createButton("Create draft schedule") : undefined}
                    />
                ) : <EmptyState icon={Calendar} title="No schedule yet" description={`Waiting on: ${student.blockingStep}`} />}
                {dialog}
            </div>
        );
    }

    const editorPath = draft ? draftEditorPath(basePath, student._id, draft._id) : null;

    return (
        <>
            {noticeAlert}
            <section className="card student-card" aria-labelledby="student-schedule-heading">
                <h2 id="student-schedule-heading">{formatTerm(schedule.academicTerm)}</h2>
                <p className="student-card-note">
                    Status: {SCHEDULE_STATUS_LABELS[schedule.status] ?? schedule.status}
                    {draft?.updatedBy ? ` · Last saved ${formatDateTime(draft.updatedAt)} by ${draft.updatedBy.fullName}` : ""}
                </p>

                {draft && <>
                    <h3>Chosen courses</h3>
                    <DraftSummary draft={draft} />
                    {draft.status === "draft" && !draft.canEdit && <Alert tone="warning">{draft.editBlockedReason}</Alert>}
                    <div className="student-card-actions">
                        <Link className={`btn ${draft.canEdit ? "btn-primary" : "btn-outline-primary"}`} to={editorPath}>
                            {draft.canEdit ? "Edit draft" : "View draft"}
                        </Link>
                        {/* Req 83: an advisor submits extra-hours requests for an editable draft. */}
                        {draft.canEdit && user.permissionRole === "advisor" && (
                            <Link
                                className="btn"
                                to={`${root}/extra-hours/new?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(search)), academicTermId: draft.academicTerm._id })}`}
                            >
                                Request extra hours
                            </Link>
                        )}
                    </div>
                    <DraftValidation scheduleId={draft._id} savedAt={draft.updatedAt} headingLevel={3} />
                    <h3>Week</h3>
                </>}

                {schedule.sessions.length === 0
                    ? <p className="student-card-note">No sessions assigned yet.</p>
                    : <GucCalendar sessions={schedule.sessions} />}

                {canDraft && (otherSchedules.length > 0 || openTerms.length > 0) && <>
                    <h3>Other terms</h3>
                    {otherSchedules.length > 0 && (
                        <ul className="student-list">
                            {otherSchedules.map((term) => (
                                <li key={term._id}>
                                    <Link to={draftEditorPath(basePath, student._id, term.schedule._id)}>{formatTerm(term)}</Link>
                                    <small className="muted">{SCHEDULE_STATUS_LABELS[term.schedule.status] ?? term.schedule.status}</small>
                                </li>
                            ))}
                        </ul>
                    )}
                    {canCreate && <div className="student-card-actions">{createButton("Create a draft for another term")}</div>}
                </>}
            </section>
            {dialog}
        </>
    );
}
