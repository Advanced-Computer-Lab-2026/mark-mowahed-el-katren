import { useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Calendar, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import GucCalendar from "../../components/GucCalendar.jsx";
import { Alert, Button, EmptyState, ErrorState, FormField, LoadingState, useConfirm } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import CreateDraftDialog from "../advisingDrafts/CreateDraftDialog.jsx";
import DraftValidation from "../advisingDrafts/DraftValidation.jsx";
import ReopenScheduleDialog from "../advisingDrafts/ReopenScheduleDialog.jsx";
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
    const [searchParams, setSearchParams] = useSearchParams();
    // Links such as an extra-hours request's "Open term schedule" name the term to show.
    const academicTermId = searchParams.get("academicTermId") || "";
    const { user } = useAuth();
    const { basePath } = getStudentArea(user.permissionRole);
    const canDraft = canBuildDrafts(user.permissionRole, student);
    const [notice, clearNotice] = useLocationNotice();
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);
    const [creating, setCreating] = useState(false);
    // Req 80: the latest validation result decides whether the schedule can be marked ready.
    const confirm = useConfirm();
    const [validation, setValidation] = useState(null);
    const [marking, setMarking] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [markResult, setMarkResult] = useState({ tone: "", message: "" });
    // Req 82: reopen dialog.
    const [reopening, setReopening] = useState(false);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        setState({ status: "loading" });

        async function load() {
            try {
                const [scheduleResponse, termsResponse] = await Promise.all([
                    canDraft && !academicTermId ? null : axiosClient.get(`/schedules/students/${student._id}`, { params: academicTermId ? { academicTermId } : {}, signal })
                        .catch((error) => (error.response?.status === 404 ? null : Promise.reject(error))),
                    canDraft ? axiosClient.get(`/advising-schedules/students/${student._id}/terms`, { signal }) : null,
                ]);
                const schedule = scheduleResponse?.data.schedule ?? null;
                const draft = canDraft && schedule?.scheduleType === "advising"
                    ? (await axiosClient.get(`/advising-schedules/${schedule.id}`, { signal })).data.schedule
                    : null;
                if (!signal.aborted) setState({ status: "ready", academicTermId, schedule, draft, terms: termsResponse?.data.terms ?? [] });
            } catch (error) {
                if (signal.aborted) return;
                setState({ status: "error", message: loadError(error, "We could not load this schedule.") });
            }
        }

        load();
        return () => controller.abort();
    }, [academicTermId, canDraft, reloadKey, student._id]);

    if (state.status === "loading" || (state.status === "ready" && state.academicTermId !== academicTermId)) return <LoadingState label="Loading schedule..." />;
    if (state.status === "error") return <div className="card"><ErrorState message={state.message} onRetry={() => setReloadKey((key) => key + 1)} /></div>;

    const { schedule, draft, terms } = state;
    const openTerms = terms.filter((term) => term.isOpen && !term.schedule && term._id === academicTermId);
    const canCreate = canDraft && student.isActive && openTerms.length > 0;

    const createButton = (label) => <Button variant={schedule ? "secondary" : "primary"} icon={Plus} onClick={() => setCreating(true)}>{label}</Button>;
    const dialog = creating && <CreateDraftDialog student={student} basePath={basePath} terms={openTerms} onClose={() => setCreating(false)} />;
    const noticeAlert = notice && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>;
    const termPicker = canDraft && <div className="student-schedule-term"><FormField label="Academic term"
        description={!academicTermId ? "Choose an academic term to view its courses, sessions and validation, or create its draft." : undefined}>
        <select id="schedule-academic-term" value={academicTermId} onChange={(event) => {
            const next = new URLSearchParams(searchParams);
            if (event.target.value) next.set("academicTermId", event.target.value);
            else next.delete("academicTermId");
            setSearchParams(next);
        }}>
            <option value="">Choose a term to view its schedule</option>
            {terms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}{term.schedule ? ` - ${SCHEDULE_STATUS_LABELS[term.schedule.status] ?? term.schedule.status}` : " - No schedule"}</option>)}
        </select>
    </FormField></div>;

    if (canDraft && !academicTermId) return <section className="card student-card">
        {noticeAlert}{termPicker}
    </section>;

    // Who acts next when no draft can be started.
    let createBlocked = "";
    if (canDraft && openTerms.length === 0) {
        createBlocked = "This term is not open for creating a draft. An administrator sets advising deadlines in Academic terms.";
    } else if (canDraft && !student.isActive) {
        createBlocked = "This student's account is deactivated, so a schedule can't be created.";
    }

    if (!schedule) {
        return (
            <div className="card student-card">
                {noticeAlert}
                {termPicker}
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

    // Req 80: only offered while the draft can still be edited; explains why when it can't succeed.
    const canOfferReady = draft?.status === "draft" && draft.canEdit;
    let readyBlocked = "";
    if (canOfferReady) {
        if (draft.selectedCourses.length === 0 && !draft.bachelorProject) readyBlocked = "Add the student's courses and assign their sessions first.";
        else if (!validation) readyBlocked = "Checking the draft...";
        else if (validation.blockingCount > 0) {
            readyBlocked = `Fix the ${validation.blockingCount} blocking ${validation.blockingCount === 1 ? "issue" : "issues"} under Validation first.`;
        }
    }

    // Req 82: offered for a processed advising schedule; explains up front when it can't succeed.
    const canOfferReopen = draft?.status === "processed";
    let reopenBlocked = "";
    if (canOfferReopen) {
        if (!student.isActive) reopenBlocked = "This student's account is deactivated, so the schedule can't be reopened.";
        else if (Date.now() > new Date(draft.academicTerm.advisingDeadline).getTime()) {
            reopenBlocked = `The advising deadline for ${formatTerm(draft.academicTerm)} has passed, so a reopened schedule couldn't be edited. An administrator sets advising deadlines in Academic terms.`;
        }
    }
    const canOfferProcess = draft?.status === "ready_for_student_review";
    const processBlocked = canOfferProcess && !student.isActive
        ? "This student's account is deactivated, so the schedule can't be processed."
        : "";

    function scheduleReopened(message) {
        setReopening(false);
        setMarkResult({ tone: "success", message });
        setReloadKey((key) => key + 1);
    }

    async function markReady() {
        const confirmed = await confirm({
            title: `Mark ${student.fullName}'s schedule ready for review?`,
            message: `${student.fullName} will be able to see this ${formatTerm(draft.academicTerm)} schedule, read-only, and is notified. It can't be edited while it is under review.`,
            confirmLabel: "Mark ready for review",
        });
        if (!confirmed) return;
        setMarking(true);
        setMarkResult({ tone: "", message: "" });
        try {
            const { data } = await axiosClient.post(`/advising-schedules/${draft._id}/ready-for-review`, { expectedUpdatedAt: draft.updatedAt });
            setMarkResult({ tone: "success", message: data.message });
            setReloadKey((key) => key + 1);
        } catch (error) {
            setMarkResult({ tone: "error", message: loadError(error, "We could not mark this schedule ready for review.") });
            // Blocking issues or someone else's save: show the latest draft and validation.
            if (error.response?.status === 409) setReloadKey((key) => key + 1);
        } finally {
            setMarking(false);
        }
    }

    async function processSchedule() {
        const confirmed = await confirm({
            title: `Process ${student.fullName}'s schedule?`,
            message: `This finalizes the ${formatTerm(draft.academicTerm)} schedule. ${student.fullName} will be able to view and download it, and can no longer submit pre-processing slot-change requests.`,
            confirmLabel: "Process schedule",
        });
        if (!confirmed) return;
        setProcessing(true);
        setMarkResult({ tone: "", message: "" });
        try {
            const { data } = await axiosClient.post(`/advising-schedules/${draft._id}/process`, { expectedUpdatedAt: draft.updatedAt });
            setMarkResult({ tone: "success", message: data.message });
            setReloadKey((key) => key + 1);
        } catch (error) {
            setMarkResult({ tone: "error", message: loadError(error, "We could not process this schedule.") });
            if (error.response?.status === 409) setReloadKey((key) => key + 1);
        } finally {
            setProcessing(false);
        }
    }

    return (
        <>
            {noticeAlert}
            <section className="card student-card" aria-labelledby="student-schedule-heading">
                {termPicker}
                <h2 id="student-schedule-heading">{formatTerm(schedule.academicTerm)}</h2>
                <p className="student-card-note">
                    Status: {SCHEDULE_STATUS_LABELS[schedule.status] ?? schedule.status}
                    {schedule.bachelorProject ? ` · Bachelor project (${schedule.bachelorProject.season})` : ""}
                    {draft?.updatedBy ? ` · Last saved ${formatDateTime(draft.updatedAt)} by ${draft.updatedBy.fullName}` : ""}
                </p>

                {draft && <>
                    {draft.bachelorProject && (
                        <Alert tone="info">
                            Bachelor project ({draft.bachelorProject.season}) is included. Up to 2 core and 2 humanities courses (max 4) may accompany it and are treated as extra hours.
                        </Alert>
                    )}
                    <h3>Chosen courses</h3>
                    <DraftSummary draft={draft} />
                    {draft.status === "draft" && !draft.canEdit && <Alert tone="warning">{draft.editBlockedReason}</Alert>}
                    {draft.status === "ready_for_student_review" && (
                        <Alert tone="info">
                            {draft.readyForReviewBy
                                ? `Marked ready for student review ${formatDateTime(draft.readyForReviewAt)} by ${draft.readyForReviewBy.fullName}. `
                                : "Ready for student review. "}
                            {student.fullName} can see it, read-only. It can't be edited while it is under review.
                        </Alert>
                    )}
                    {draft.status === "draft" && draft.reopened && (
                        <Alert tone="info">
                            Reopened {formatDateTime(draft.reopened.at)}{draft.reopened.by ? ` by ${draft.reopened.by.fullName}` : ""}. Reason: {draft.reopened.reason} {student.fullName} can't see it until it is marked ready for review again.
                        </Alert>
                    )}
                    {markResult.message && (
                        <Alert tone={markResult.tone} onDismiss={() => setMarkResult({ tone: "", message: "" })}>{markResult.message}</Alert>
                    )}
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
                        {canOfferReady && (
                            <Button variant="success" disabled={Boolean(readyBlocked)} loading={marking} onClick={markReady}>
                                Mark ready for student review
                            </Button>
                        )}
                        {canOfferProcess && (
                            <Button variant="success" disabled={Boolean(processBlocked)} loading={processing} onClick={processSchedule}>
                                Process schedule
                            </Button>
                        )}
                        {canOfferReopen && (
                            <Button disabled={Boolean(reopenBlocked)} onClick={() => setReopening(true)}>Reopen schedule</Button>
                        )}
                    </div>
                    {canOfferReady && readyBlocked && <p className="student-card-note student-action-help">{readyBlocked}</p>}
                    {canOfferProcess && processBlocked && <p className="student-card-note student-action-help">{processBlocked}</p>}
                    {canOfferReopen && reopenBlocked && <p className="student-card-note student-action-help">{reopenBlocked}</p>}
                    {reopening && (
                        <ReopenScheduleDialog draft={draft} studentName={student.fullName} onClose={() => setReopening(false)} onReopened={scheduleReopened} />
                    )}
                    <DraftValidation scheduleId={draft._id} savedAt={draft.updatedAt} headingLevel={3} onChecked={setValidation} />
                    <h3>Week</h3>
                </>}

                {schedule.sessions.length === 0
                    ? <p className="student-card-note">No sessions assigned yet.</p>
                    : <GucCalendar sessions={schedule.sessions} />}

            </section>
            {dialog}
        </>
    );
}
