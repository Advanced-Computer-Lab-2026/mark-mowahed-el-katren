import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import {
    Alert,
    Button,
    ErrorState,
    FormField,
    LoadingState,
    PageHeader,
    Sheet,
    SheetSection,
    useConfirm,
} from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import {
    RemovalStatusBadge,
    apiErrorMessage,
    basisLabel,
    formatDateTime,
    formatTerm,
} from "./mandatoryRemovalsShared.jsx";
import "./MandatoryRemovals.css";

/**
 * Reqs 68 & 69: details and coordinator decision for one mandatory-course removal request.
 * Works both standalone (Coordinator queue) and embedded inside StudentWorkspace.
 */
export default function RemovalRequestDetailPage({ workspace = null }) {
    const { requestId } = useParams();
    const { search } = useLocation();
    const { user } = useAuth();
    const confirm = useConfirm();
    const [request, setRequest] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [canRetry, setCanRetry] = useState(true);
    const [reloadKey, setReloadKey] = useState(0);

    const [note, setNote] = useState("");
    const [fieldError, setFieldError] = useState("");
    const [submitError, setSubmitError] = useState("");
    const [success, setSuccess] = useState("");
    const [busy, setBusy] = useState(false);

    const currentId = useRef(requestId);
    currentId.current = requestId;
    const inFlight = useRef(false);

    useUnsavedChanges(!busy && Boolean(request?.canDecide && note.trim()));

    const backTo = workspace
        ? `${workspace.root}/mandatory-courses${search}`
        : `/coordinator/removal-requests${search}`;
    const backLabel = workspace ? "Back to mandatory courses" : "Back to removal requests";

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError("");
        setCanRetry(true);
        setRequest(null);
        setNote("");
        setFieldError("");
        setSubmitError("");
        setSuccess("");

        axiosClient
            .get(`/mandatory-removals/${requestId}`, { signal: controller.signal })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                const item = data.request;
                if (workspace && String(item?.student?.id) !== String(workspace.student._id)) {
                    setError("This request belongs to a different student. Open it from that student's record.");
                    setCanRetry(false);
                    return;
                }
                setRequest(item);
            })
            .catch((failure) => {
                if (controller.signal.aborted) return;
                const status = failure.response?.status;
                setCanRetry(status !== 404);
                setError(apiErrorMessage(failure, "We could not load this mandatory-course removal request."));
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });

        return () => controller.abort();
    }, [reloadKey, requestId, workspace]);

    async function decide(action) {
        if (inFlight.current || busy || !request?.canDecide) return;

        const trimmedNote = note.trim();
        if (!trimmedNote) {
            setFieldError("Enter a response note explaining your decision.");
            document.getElementById("mr-decision-note")?.focus();
            return;
        }
        if (trimmedNote.length > 1000) {
            setFieldError("Keep the response note to 1000 characters or fewer.");
            document.getElementById("mr-decision-note")?.focus();
            return;
        }

        if (action === "reject") {
            const studentLabel = request.student?.fullName || "this student";
            const courseLabel = request.course?.canonicalCode || "this course";
            const confirmed = await confirm({
                title: `Reject ${courseLabel} removal for ${studentLabel}?`,
                message: `${courseLabel} will remain mandatory for ${formatTerm(request.academicTerm)}. This decision is final, though an advisor may submit a new request later.`,
                confirmLabel: "Reject request",
                danger: true,
            });
            if (!confirmed) return;
        }

        if (inFlight.current) return;
        inFlight.current = true;
        const targetId = requestId;
        setBusy(true);
        setSubmitError("");
        setSuccess("");
        setFieldError("");

        try {
            const { data } = await axiosClient.put(`/mandatory-removals/${targetId}/decision`, {
                action,
                responseNote: trimmedNote,
                version: request.version,
            });
            if (currentId.current !== targetId) return;
            setRequest(data.request);
            setNote("");
            setSuccess(
                data.message + (data.notificationWarning ? " Some notifications could not be delivered." : "")
            );
            window.scrollTo({ top: 0, behavior: "instant" });
        } catch (failure) {
            if (currentId.current !== targetId) return;
            setSubmitError(apiErrorMessage(failure, "We could not save your decision. Your response note has been kept."));
            try {
                const { data } = await axiosClient.get(`/mandatory-removals/${targetId}`);
                if (currentId.current === targetId && data.request) {
                    setRequest(data.request);
                }
            } catch {
                // Keep the loaded request so the coordinator can see what changed and retry.
            }
        } finally {
            inFlight.current = false;
            if (currentId.current === targetId) {
                setBusy(false);
            }
        }
    }

    const pageTitle = request
        ? `${request.course?.canonicalCode} removal · ${request.student?.fullName}`
        : "Mandatory-course removal request";

    const header = workspace ? (
        <header className="ui-page-header">
            <Link className="ui-page-back" to={backTo}>
                <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
            </Link>
            <div className="ui-page-header-row">
                <div className="ui-page-header-copy">
                    <h2>{request ? `${request.course?.canonicalCode} removal request` : "Removal request"}</h2>
                </div>
                {request && <RemovalStatusBadge status={request.status} />}
            </div>
        </header>
    ) : (
        <PageHeader
            title={pageTitle}
            back={{ to: backTo, label: backLabel }}
            actions={request && <RemovalStatusBadge status={request.status} />}
        />
    );

    const scheduleBase = workspace
        ? `${workspace.root}/schedule`
        : `${user.permissionRole === "advisor" ? "/advisor" : "/staff"}/students/${request?.student?.id}/schedule`;

    return (
        <section className={workspace ? "mr-page" : "mr-page mr-detail-page"}>
            {header}

            {loading ? (
                <LoadingState label="Loading removal request..." />
            ) : error ? (
                <div className="card">
                    <ErrorState
                        message={error}
                        onRetry={canRetry ? () => setReloadKey((value) => value + 1) : undefined}
                    />
                </div>
            ) : request && (
                <>
                    {success && <Alert tone="success">{success}</Alert>}
                    {submitError && <Alert tone="error">{submitError}</Alert>}
                    {request.status === "pending" && (
                        <Alert tone="warning">
                            Waiting for a coordinator&apos;s decision. {request.course?.canonicalCode} remains mandatory for{" "}
                            {formatTerm(request.academicTerm)} until a removal request is approved.
                        </Alert>
                    )}
                    {request.status === "approved" && !success && (
                        <Alert tone="success">
                            Approved. {request.course?.canonicalCode} is no longer treated as mandatory for{" "}
                            {formatTerm(request.academicTerm)}.
                        </Alert>
                    )}
                    {request.status === "rejected" && !success && (
                        <Alert tone="info">
                            Rejected. {request.course?.canonicalCode} remains mandatory for{" "}
                            {formatTerm(request.academicTerm)}.
                        </Alert>
                    )}

                    <Sheet>
                        <SheetSection title="Request summary">
                            <dl className="mr-facts">
                                <div>
                                    <dt>Course</dt>
                                    <dd>
                                        {request.course?.canonicalCode} — {request.course?.title} ({request.course?.creditHours} credit hours)
                                    </dd>
                                </div>
                                <div>
                                    <dt>Academic term</dt>
                                    <dd>{formatTerm(request.academicTerm)}</dd>
                                </div>
                                <div>
                                    <dt>Mandatory basis</dt>
                                    <dd>{basisLabel(request.mandatoryBasis)}</dd>
                                </div>
                                <div>
                                    <dt>Removal case</dt>
                                    <dd>{request.reasonCategoryLabel}</dd>
                                </div>
                                <div>
                                    <dt>Requested by</dt>
                                    <dd>
                                        {request.advisor?.fullName}
                                        {request.advisor?.email ? ` (${request.advisor.email})` : ""}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Submitted</dt>
                                    <dd>{formatDateTime(request.createdAt)}</dd>
                                </div>
                            </dl>
                        </SheetSection>

                        <SheetSection title="Student and academic snapshot">
                            <dl className="mr-facts">
                                <div>
                                    <dt>Student</dt>
                                    <dd>
                                        {request.student?.fullName}
                                        {request.student?.studentId ? ` (${request.student.studentId})` : ""}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Major and semester</dt>
                                    <dd>
                                        {request.student?.major || "Undeclared"}
                                        {request.student?.currentSemester ? ` · Semester ${request.student.currentSemester}` : ""}
                                    </dd>
                                </div>
                                <div>
                                    <dt>GPA and standing</dt>
                                    <dd>
                                        {Number.isFinite(request.student?.gpa) ? request.student.gpa.toFixed(2) : "—"}
                                        {request.student?.academicStanding ? ` · ${request.student.academicStanding}` : ""}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Completed credit hours at submission</dt>
                                    <dd>{request.eligibilitySnapshot?.completedCreditHours ?? 0} hours</dd>
                                </div>
                                <div>
                                    <dt>Failed / unattended courses at submission</dt>
                                    <dd>
                                        {request.eligibilitySnapshot?.failedCoursesCount ?? 0} failed ·{" "}
                                        {request.eligibilitySnapshot?.unattendedCoursesCount ?? 0} unattended
                                    </dd>
                                </div>
                                <div>
                                    <dt>Snapshot recorded</dt>
                                    <dd>{formatDateTime(request.eligibilitySnapshot?.checkedAt)}</dd>
                                </div>
                            </dl>

                            <p className="mr-inline-links">
                                {!workspace && request.student?.id && (
                                    <Link
                                        className="mr-inline-link"
                                        to={`/staff/students/${request.student.id}/mandatory-courses`}
                                    >
                                        Open student mandatory courses
                                    </Link>
                                )}
                                {request.student?.id && request.academicTerm?.id && (
                                    <Link
                                        className="mr-inline-link"
                                        to={`${scheduleBase}?academicTermId=${request.academicTerm.id}`}
                                    >
                                        Open term schedule
                                    </Link>
                                )}
                            </p>
                        </SheetSection>

                        <SheetSection title="Advisor's explanation">
                            <p className="mr-note">{request.reason}</p>
                        </SheetSection>

                        {request.canDecide && (
                            <SheetSection title="Coordinator decision">
                                <form
                                    className="mr-section-form"
                                    noValidate
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        decide("approve");
                                    }}
                                >
                                    <p className="mr-decision-help">
                                        Approving removes {request.course?.canonicalCode} from this student&apos;s mandatory list and any unprocessed draft schedule. Rejecting leaves it mandatory.
                                    </p>
                                    <FormField label="Response note" required error={fieldError}>
                                        <textarea
                                            id="mr-decision-note"
                                            rows={3}
                                            maxLength={1000}
                                            value={note}
                                            disabled={busy}
                                            onChange={(event) => {
                                                setNote(event.target.value);
                                                setFieldError("");
                                            }}
                                        />
                                    </FormField>
                                    {/* Reject is quiet and first; approve is the primary action and last. */}
                                    <div className="mr-actions">
                                        <Button
                                            className="btn-outline-danger"
                                            disabled={busy}
                                            onClick={() => decide("reject")}
                                        >
                                            Reject request
                                        </Button>
                                        <Button variant="primary" type="submit" loading={busy}>
                                            Approve request
                                        </Button>
                                    </div>
                                </form>
                            </SheetSection>
                        )}

                        {request.coordinatorDecision?.decision && (
                            <SheetSection title="Coordinator decision">
                                <dl className="mr-facts">
                                    <div>
                                        <dt>Decision</dt>
                                        <dd><RemovalStatusBadge status={request.coordinatorDecision.decision} /></dd>
                                    </div>
                                    <div>
                                        <dt>Decided by</dt>
                                        <dd>
                                            {request.coordinatorDecision.decidedBy?.fullName || "Coordinator"}
                                            {request.coordinatorDecision.decidedAt
                                                ? ` · ${formatDateTime(request.coordinatorDecision.decidedAt)}`
                                                : ""}
                                        </dd>
                                    </div>
                                </dl>
                                {request.coordinatorDecision.responseNote && (
                                    <p className="mr-note">{request.coordinatorDecision.responseNote}</p>
                                )}
                            </SheetSection>
                        )}
                    </Sheet>
                </>
            )}
        </section>
    );
}
