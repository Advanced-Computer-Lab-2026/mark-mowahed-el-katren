import { useEffect, useState } from "react";
import { Link, useOutletContext, useParams, useSearchParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { Alert, Button, EmptyState, ErrorState, FormField, LoadingState } from "../../components/ui";
import RemovalRequestDetailPage from "../mandatoryRemovals/RemovalRequestDetailPage.jsx";
import RequestRemovalDialog from "../mandatoryRemovals/RequestRemovalDialog.jsx";
import {
    RemovalStatusBadge,
    apiErrorMessage,
    basisLabel,
    formatDateTime,
    formatTerm,
} from "../mandatoryRemovals/mandatoryRemovalsShared.jsx";
import "../mandatoryRemovals/MandatoryRemovals.css";

/**
 * Advising-student workspace tab for viewing mandatory courses by term,
 * submitting Req 64 removal requests (Advisor), and viewing this student's requests.
 */
export default function StudentMandatoryCoursesSection() {
    const workspace = useOutletContext();
    const { student, root, search } = workspace;
    const { requestId } = useParams();
    const { user } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const academicTermId = searchParams.get("academicTermId") || "";

    const [context, setContext] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const [activeCourse, setActiveCourse] = useState(null);
    const [notice, setNotice] = useState("");

    const isAdvisor = user.permissionRole === "advisor";

    useEffect(() => {
        if (student.studentType !== "advising" || requestId) return undefined;

        const controller = new AbortController();
        setLoading(true);
        setError("");

        axiosClient
            .get(`/mandatory-removals/students/${student._id}/context`, {
                params: academicTermId ? { academicTermId } : {},
                signal: controller.signal,
            })
            .then(({ data }) => {
                if (!controller.signal.aborted) {
                    setContext(data);
                }
            })
            .catch((failure) => {
                if (!controller.signal.aborted) {
                    setError(apiErrorMessage(failure, "We could not load this student's mandatory courses."));
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [academicTermId, reloadKey, requestId, student._id, student.studentType]);

    if (student.studentType !== "advising") {
        return (
            <div className="card">
                <EmptyState
                    title="Mandatory courses apply to advising students"
                    description="This is a normal student, so mandatory-course removal requests do not apply."
                />
            </div>
        );
    }

    if (requestId) {
        return <RemovalRequestDetailPage workspace={workspace} />;
    }

    if (loading && !context) {
        return <LoadingState label="Loading mandatory courses..." />;
    }

    if (error && !context) {
        return (
            <div className="card">
                <ErrorState message={error} onRetry={() => setReloadKey((value) => value + 1)} />
            </div>
        );
    }

    const terms = context?.terms ?? [];
    const selectedTerm = context?.selectedTerm ?? null;
    const summary = context?.summary ?? null;
    const mandatoryCourses = context?.mandatoryCourses ?? [];
    const requests = context?.requests ?? [];
    const isAssignedAdvisor = Boolean(context?.isAssignedAdvisor);

    function handleTermChange(nextTermId) {
        const next = new URLSearchParams(searchParams);
        if (nextTermId) next.set("academicTermId", nextTermId);
        else next.delete("academicTermId");
        setSearchParams(next);
        setNotice("");
    }

    function handleSubmitted(data) {
        setActiveCourse(null);
        setNotice(
            data.message
            + (data.notificationWarning ? " Some coordinator notifications could not be delivered." : "")
        );
        setReloadKey((value) => value + 1);
    }

    return (
        <section className="mr-page" aria-busy={loading}>
            {notice && (
                <Alert tone="success" onDismiss={() => setNotice("")}>
                    {notice}
                </Alert>
            )}

            {error && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={() => setReloadKey((value) => value + 1)}>Try again</Button>}>
                    {error}
                </Alert>
            )}

            <section className="card mr-card" aria-labelledby="mr-term-courses-heading">
                <div className="mr-card-header">
                    <h2 id="mr-term-courses-heading">Mandatory courses by term</h2>
                    <p>
                        Failed and unattended courses that have not been passed since or cleared by an approved removal request.
                    </p>
                </div>

                <div className="mr-term-field">
                    <FormField
                        label="Academic term"
                        description={!academicTermId ? "Choose an academic term to check mandatory courses for that term." : undefined}
                    >
                        <select
                            value={academicTermId}
                            onChange={(event) => handleTermChange(event.target.value)}
                        >
                            <option value="">Choose an academic term</option>
                            {terms.map((term) => (
                                <option key={term._id} value={term._id}>
                                    {formatTerm(term)}{term.isOpen ? "" : " (Closed)"}
                                </option>
                            ))}
                        </select>
                    </FormField>
                </div>

                {selectedTerm && (
                    <>
                        {summary && (
                            <dl className="mr-summary-strip">
                                <div>
                                    <dt>Completed hours (as of term)</dt>
                                    <dd>{summary.completedCreditHours} credit hours</dd>
                                </div>
                                <div>
                                    <dt>Current failed courses</dt>
                                    <dd>{summary.failedCoursesCount}</dd>
                                </div>
                                <div>
                                    <dt>Current unattended courses</dt>
                                    <dd>{summary.unattendedCoursesCount}</dd>
                                </div>
                            </dl>
                        )}

                        {isAdvisor && !isAssignedAdvisor && (
                            <Alert tone="info">
                                You can view {student.fullName}&apos;s mandatory courses and requests, but only the advisor assigned to this student can submit removal requests.
                            </Alert>
                        )}

                        {isAdvisor && !student.isActive && (
                            <Alert tone="warning">
                                This student&apos;s account is deactivated, so removal requests can&apos;t be submitted.
                            </Alert>
                        )}

                        {isAdvisor && student.isActive && !selectedTerm.isOpen && (
                            <Alert tone="warning">
                                The advising deadline for {formatTerm(selectedTerm)} has passed, so new removal requests can&apos;t be submitted.
                            </Alert>
                        )}

                        {mandatoryCourses.length === 0 ? (
                            <EmptyState
                                title="No mandatory courses for this term"
                                description="This student has no unresolved failed or unattended courses as of this term."
                            />
                        ) : (
                            <div className="mr-table-wrap">
                                <table className="table mr-table">
                                    <thead>
                                        <tr>
                                            <th scope="col">Course</th>
                                            <th scope="col">Hours</th>
                                            <th scope="col">Reason mandatory</th>
                                            <th scope="col">Offered in term</th>
                                            <th scope="col">Removal status</th>
                                            {isAdvisor && <th scope="col"><span className="sr-only">Action</span></th>}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {mandatoryCourses.map((course) => (
                                            <tr key={course.courseId}>
                                                <td>
                                                    <strong>{course.canonicalCode}</strong>
                                                    <span className="mr-cell-meta">{course.title}</span>
                                                </td>
                                                <td>{course.creditHours}</td>
                                                <td>
                                                    {basisLabel(course.basis)}
                                                    {course.sourceTerm && (
                                                        <span className="mr-cell-meta">
                                                            {formatTerm(course.sourceTerm)}
                                                        </span>
                                                    )}
                                                </td>
                                                <td>{course.isOfferedInTerm ? "Published" : "Not offered"}</td>
                                                <td>
                                                    {course.latestRequest ? (
                                                        <>
                                                            <RemovalStatusBadge status={course.latestRequest.status} />
                                                            <span className="mr-cell-meta">
                                                                {course.latestRequest.reasonCategoryLabel}
                                                            </span>
                                                        </>
                                                    ) : (
                                                        <span className="muted">No request</span>
                                                    )}
                                                </td>
                                                {isAdvisor && (
                                                    <td>
                                                        {course.pendingRequestId ? (
                                                            <Link
                                                                className="btn btn-sm"
                                                                to={`${root}/mandatory-courses/${course.pendingRequestId}${search}`}
                                                            >
                                                                View pending
                                                            </Link>
                                                        ) : course.canRequestRemoval ? (
                                                            <Button
                                                                className="btn-sm"
                                                                onClick={() => setActiveCourse(course)}
                                                            >
                                                                Request removal
                                                            </Button>
                                                        ) : (
                                                            <span className="muted">
                                                                {!isAssignedAdvisor
                                                                    ? "Assigned advisor only"
                                                                    : !student.isActive
                                                                        ? "Account inactive"
                                                                        : "Deadline passed"}
                                                            </span>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}
            </section>

            <section className="card mr-card" aria-labelledby="mr-student-requests-heading">
                <div className="mr-card-header">
                    <h2 id="mr-student-requests-heading">Removal requests for this student</h2>
                    <p>Submitted requests across all academic terms for {student.fullName}.</p>
                </div>

                {requests.length === 0 ? (
                    <EmptyState
                        title="No removal requests for this student"
                        description={isAdvisor && isAssignedAdvisor
                            ? "Select an open academic term above to request the removal of a mandatory course."
                            : "Removal requests submitted by the student's assigned advisor will appear here."}
                    />
                ) : (
                    <div className="mr-table-wrap">
                        <table className="table mr-table">
                            <thead>
                                <tr>
                                    <th scope="col">Term</th>
                                    <th scope="col">Course</th>
                                    <th scope="col">Reason case</th>
                                    <th scope="col">Advisor</th>
                                    <th scope="col">Status</th>
                                    <th scope="col">Submitted</th>
                                    <th scope="col"><span className="sr-only">Action</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {requests.map((request) => (
                                    <tr key={request.id}>
                                        <td>{formatTerm(request.academicTerm)}</td>
                                        <td>
                                            <strong>{request.course?.canonicalCode}</strong>
                                            <span className="mr-cell-meta">{request.course?.title}</span>
                                        </td>
                                        <td>{request.reasonCategoryLabel}</td>
                                        <td>{request.advisor?.fullName}</td>
                                        <td><RemovalStatusBadge status={request.status} /></td>
                                        <td>{formatDateTime(request.createdAt)}</td>
                                        <td>
                                            <Link
                                                className="btn btn-sm"
                                                to={`${root}/mandatory-courses/${request.id}${search}`}
                                            >
                                                View details
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {activeCourse && selectedTerm && (
                <RequestRemovalDialog
                    student={student}
                    term={selectedTerm}
                    course={activeCourse}
                    summary={summary}
                    reasonEligibility={context?.reasonEligibility}
                    onClose={() => setActiveCourse(null)}
                    onSubmitted={handleSubmitted}
                />
            )}
        </section>
    );
}
