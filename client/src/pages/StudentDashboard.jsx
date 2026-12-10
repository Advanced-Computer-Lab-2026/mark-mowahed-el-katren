import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, Car, Download, Inbox, Plus, Printer } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { useAuth } from "../auth/AuthContext.jsx";
import GucCalendar from "../components/GucCalendar.jsx";
import { Alert, Button, Dialog, EmptyState, ErrorState, FormField, LoadingState, useConfirm } from "../components/ui";
import { downloadScheduleCsv, printSchedule } from "../utils/scheduleExport.js";
import { REQUEST_TYPE_LABELS, SCHEDULE_STATUS_LABELS, formatDateTime, formatTerm } from "./students/studentsShared.js";
import "./StudentDashboard.css";
import ExtraHoursActionNotice from "./extraHours/ExtraHoursActionNotice.jsx";
import CalendarSyncCard from "./calendar/CalendarSyncCard.jsx";
import { ShowAll } from "../components/patterns/Dashboard.jsx";
import SwapRequestsCard from "./swapRequests/SwapRequestsCard.jsx";
import { AdvisorCard, NotificationsCard, RequestsCard, StudentSummary, TodayCard } from "./dashboards/StudentSummary.jsx";
import WorkspaceHeader from "../components/patterns/WorkspaceHeader.jsx";

const REQUEST_STATUS = {
    pending: { label: "Waiting for your advisor", badge: "badge-warning", next: "Your advisor decides. Nothing changes in your schedule until then." },
    approved: { label: "Approved", badge: "badge-success", next: "Your advisor will reflect this when preparing your schedule." },
    rejected: { label: "Rejected", badge: "badge-danger", next: "Your schedule stays as it is." },
    withdrawn: { label: "Withdrawn", badge: "", next: "You withdrew this request." },
};
// What each exception means, so the student picks the right one (2026-11-27).
const EXCEPTION_TYPES = [
    ["capacity", "The course or section is full", "Ask for a place even though no seats are left."],
    ["prerequisite", "I'm missing a prerequisite", "Ask to take the course before passing what it requires."],
    ["time_conflict", "It clashes with another course", "Ask to keep two courses whose sessions overlap."],
];
const SESSION_GROUPS = [["lectures", "Lecture"], ["tutorials", "Tutorial"], ["labs", "Lab"]];
const EMPTY_REQUEST = { courseId: "", type: "capacity", reason: "" };

function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

// The calendar and the print and CSV exports all read this shape.
function toCalendarSession(session, index) {
    return {
        id: index,
        offeringId: session.offeringId,
        slotId: session.slotId,
        course: session.courseCode,
        title: session.courseName,
        type: session.type.charAt(0).toUpperCase() + session.type.slice(1),
        groupNumber: session.groupNumber,
        day: session.day,
        start: session.startTime,
        end: session.endTime,
        location: session.room,
        isBiweekly: session.isBiweekly,
        conflict: session.conflict || false,
    };
}

// One row per assigned group: a group meeting twice a week is changed as a whole (D02).
function groupedSessions(sessions) {
    const groups = new Map();
    for (const session of sessions) {
        const key = `${session.offeringId}-${session.type}`;
        if (groups.has(key)) groups.get(key).meetings.push(session);
        else groups.set(key, { ...session, meetings: [session] });
    }
    return [...groups.values()];
}

function toSwapSession(session) {
    return { ...session, course: session.courseCode, type: session.type.charAt(0).toUpperCase() + session.type.slice(1) };
}

function NoSchedule({ isAdvising, hasAdvisor }) {
    if (!isAdvising) {
        return <EmptyState icon={Calendar} title="You don't have a schedule yet" description="A coordinator assigns you to a schedule group. Your schedule appears here once that's done." />;
    }
    return (
        <EmptyState
            icon={Calendar}
            title="You don't have a schedule yet"
            description={hasAdvisor
                ? "Your advisor prepares your schedule. It appears here when it's ready for you to review."
                : "A coordinator assigns you an advisor, who then prepares your schedule."}
            action={<Link className="btn btn-outline-primary" to="/student/preferences">Review your preferences</Link>}
        />
    );
}

export default function StudentDashboard() {
    const { user } = useAuth();
    const isAdvising = user.permissionRole === "advising_student";
    const hasAdvisor = Boolean(user.advisor);

    const [data, setData] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    // Counts actions taken here, so the summary above the calendar reloads after each one.
    const [changes, setChanges] = useState(0);
    const noteChange = () => setChanges((count) => count + 1);
    const [actionError, setActionError] = useState("");
    const [withdrawingException, setWithdrawingException] = useState("");
    const confirm = useConfirm();
    const [downloading, setDownloading] = useState(false);

    const [courseDetails, setCourseDetails] = useState(null);
    const [swapOptions, setSwapOptions] = useState(null);
    const [swapTerm, setSwapTerm] = useState(null);
    const [loadingSwaps, setLoadingSwaps] = useState(false);
    const [swapSelection, setSwapSelection] = useState([]);
    const [swapFailure, setSwapFailure] = useState("");
    const [showSwapSelectionError, setShowSwapSelectionError] = useState(false);
    const [submittingSwap, setSubmittingSwap] = useState(false);
    const [openSwapRequest, setOpenSwapRequest] = useState(null);
    const [swapReloadKey, setSwapReloadKey] = useState(0);

    const [requestOpen, setRequestOpen] = useState(false);
    const [requestForm, setRequestForm] = useState(EMPTY_REQUEST);
    const [requestFailure, setRequestFailure] = useState("");
    const [showReasonError, setShowReasonError] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [slotChangeOpen, setSlotChangeOpen] = useState(false);
    const [slotChangeSession, setSlotChangeSession] = useState(null);
    const [slotChangeNote, setSlotChangeNote] = useState("");
    const [slotChangeFailure, setSlotChangeFailure] = useState("");
    const [submittingSlotChange, setSubmittingSlotChange] = useState(false);

    const retry = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;

        async function load() {
            setLoadError("");
            try {
                // No schedule yet is a normal state, not a failure, so a 404 means "nothing to show".
                const scheduleResponse = await axiosClient.get("/schedules/me", { signal }).catch((error) => {
                    if (error.response?.status === 404) return null;
                    throw error;
                });
                const [coursesResponse, requestsResponse, slotChangesResponse] = await Promise.all([
                    scheduleResponse ? axiosClient.get("/schedules/me/courses", { signal }) : null,
                    axiosClient.get("/overrides/me", { signal }),
                    isAdvising && scheduleResponse ? axiosClient.get("/overrides/slot-changes/me", { signal }) : null,
                ]);
                setData({
                    schedule: scheduleResponse?.data.schedule ?? null,
                    sessions: scheduleResponse?.data.schedule.sessions.map(toCalendarSession) ?? [],
                    courses: coursesResponse?.data.courses ?? [],
                    totalCredits: coursesResponse?.data.totalCreditHours ?? 0,
                    requests: requestsResponse.data.overrides,
                    slotChangeRequests: slotChangesResponse?.data.overrides ?? [],
                });
            } catch (error) {
                if (!signal.aborted) setLoadError(requestError(error, "We could not load your schedule."));
            }
        }

        load();
        return () => controller.abort();
    }, [reloadKey]);

    if (!data) {
        return (
            <div>
                <WorkspaceHeader workspace="mySchedule" title="My schedule" />
                {loadError ? <ErrorState message={loadError} onRetry={retry} /> : <LoadingState label="Loading your schedule..." />}
            </div>
        );
    }

    const { schedule, sessions, courses, totalCredits, requests, slotChangeRequests } = data;
    const processed = schedule?.status === "processed" && sessions.length > 0;
    const conflicts = sessions.filter((session) => session.conflict);
    const canRequest = isAdvising && hasAdvisor && courses.length > 0;
    const showRequests = isAdvising || requests.length > 0;

    // The term label can be synthetic in demonstrations; the teaching period is what the timetable covers.
    const teachingPeriod = (() => {
        const { teachingStartDate, teachingEndDate } = schedule?.academicTerm ?? {};
        if (!teachingStartDate || !teachingEndDate) return null;
        const day = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Cairo" });
        return `Classes ${day.format(new Date(teachingStartDate))} – ${day.format(new Date(teachingEndDate))}`;
    })();
    const description = schedule ? [
        formatTerm(schedule.academicTerm),
        teachingPeriod,
        SCHEDULE_STATUS_LABELS[schedule.status] ?? schedule.status,
        ...(schedule.bachelorProject ? [`Bachelor project (${schedule.bachelorProject.season})`] : []),
        `${totalCredits} credit ${totalCredits === 1 ? "hour" : "hours"}`,
    ].filter(Boolean).join(" · ") : undefined;

    async function openCourse(offeringId) {
        if (!offeringId) return;
        setActionError("");
        try {
            const { data: details } = await axiosClient.get(`/schedules/me/courses/${offeringId}`);
            setCourseDetails(details);
        } catch (error) {
            setActionError(requestError(error, "We could not load this course's details."));
        }
    }

    async function openSwaps() {
        setLoadingSwaps(true);
        setActionError("");
        try {
            // A student may have only one open request (Req 35), so the dialog checks first
            // rather than offering a submit that can only be refused.
            const [{ data: swaps }, { data: mine }] = await Promise.all([
                axiosClient.get("/schedules/me/swap-options"),
                axiosClient.get("/swap-requests/mine"),
            ]);
            const termId = swaps.academicTerm?._id ?? swaps.academicTerm;
            setOpenSwapRequest(mine.requests.find((request) => request.status === "open" && request.academicTerm?._id === termId) ?? null);
            setSwapOptions(swaps.options);
            setSwapTerm(swaps.academicTerm);
            setSwapSelection([]);
            setSwapFailure("");
            setShowSwapSelectionError(false);
        } catch (error) {
            setActionError(requestError(error, "We could not load the other groups."));
        } finally {
            setLoadingSwaps(false);
        }
    }

    function toggleSwapGroup(groupId) {
        setSwapSelection((current) =>
            current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId]
        );
    }

    async function submitSwap(event) {
        event.preventDefault();
        setSwapFailure("");
        if (swapSelection.length === 0) {
            setShowSwapSelectionError(true);
            return;
        }
        setSubmittingSwap(true);
        try {
            await axiosClient.post("/swap-requests", {
                desiredGroupIds: swapSelection,
                academicTermId: swapTerm?._id ?? swapTerm,
            });
            setSwapOptions(null);
            noteChange();
            setSwapReloadKey((key) => key + 1);
        } catch (error) {
            setSwapFailure(requestError(error, "We could not submit your swap request."));
        } finally {
            setSubmittingSwap(false);
        }
    }

    async function downloadPdf() {
        setDownloading(true);
        setActionError("");
        try {
            const { data: blob } = await axiosClient.get("/schedules/me/pdf", { responseType: "blob" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = "my-schedule.pdf";
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (error) {
            setActionError(error.response ? "We could not download your schedule." : "We could not reach the server.");
        } finally {
            setDownloading(false);
        }
    }

    function openRequest() {
        setRequestFailure("");
        setShowReasonError(false);
        setRequestForm({ ...EMPTY_REQUEST, courseId: courses[0].courseId });
        setRequestOpen(true);
    }

    async function submitRequest(event) {
        event.preventDefault();
        setRequestFailure("");
        if (!requestForm.reason.trim()) {
            setShowReasonError(true);
            return;
        }
        setSubmitting(true);
        try {
            await axiosClient.post("/overrides", {
                ...requestForm,
                reason: requestForm.reason.trim(),
                academicTermId: schedule.academicTerm?._id ?? schedule.academicTerm,
            });
            setRequestOpen(false);
            noteChange();
            retry();
        } catch (error) {
            setRequestFailure(requestError(error, "We could not send this request."));
        } finally {
            setSubmitting(false);
        }
    }

    async function withdrawException(request) {
        const confirmed = await confirm({
            title: `Withdraw your ${request.course?.canonicalCode ?? "course"} exception request?`,
            message: "Your advisor will no longer see it. You can send a new one afterwards.",
            confirmLabel: "Withdraw request",
            danger: true,
        });
        if (!confirmed) return;
        setWithdrawingException(request._id);
        try {
            await axiosClient.patch(`/overrides/${request._id}/withdraw`);
            noteChange();
            retry();
        } catch (error) {
            setActionError(requestError(error, "We could not withdraw this request."));
        } finally {
            setWithdrawingException("");
        }
    }

    function openSlotChange(session) {
        setSlotChangeSession(session);
        setSlotChangeNote("");
        setSlotChangeFailure("");
        setSlotChangeOpen(true);
    }

    async function submitSlotChange(event) {
        event.preventDefault();
        if (submittingSlotChange || !slotChangeSession) return;
        if (slotChangeNote.trim().length > 1000) {
            setSlotChangeFailure("The preference note must be 1000 characters or fewer.");
            return;
        }
        setSubmittingSlotChange(true);
        setSlotChangeFailure("");
        try {
            await axiosClient.post("/overrides/slot-changes", {
                academicTermId: schedule.academicTerm?._id ?? schedule.academicTerm,
                offeringId: slotChangeSession.offeringId,
                slotType: slotChangeSession.type.toLowerCase(),
                preferenceNote: slotChangeNote.trim(),
            });
            setSlotChangeOpen(false);
            setSlotChangeSession(null);
            noteChange();
            retry();
        } catch (error) {
            setSlotChangeFailure(requestError(error, "We could not send your slot-change request."));
        } finally {
            setSubmittingSlotChange(false);
        }
    }

    return (
        <div>
            <WorkspaceHeader
                workspace="mySchedule"
                title="My schedule"
                description={description}
                actions={<>
                    <Link className="btn" to="/student/carpool"><Car size={16} aria-hidden="true" /> Find a ride</Link>
                    {processed && <>
                        <Button icon={Printer} onClick={() => { if (!printSchedule({ sessions, student: user, term: schedule.academicTerm })) setActionError("Your browser blocked the print window. Allow pop-ups for this site, then try again."); }}>Print</Button>
                        <Button icon={Download} loading={downloading} onClick={downloadPdf}>PDF</Button>
                        <Button icon={Download} onClick={() => downloadScheduleCsv({ sessions, term: schedule.academicTerm })}>CSV</Button>
                    </>}
                </>}
            />
            {isAdvising && <ExtraHoursActionNotice />}
            {/* Req 80: the advisor marked this schedule ready; the student reviews it, read-only. */}
            {schedule?.status === "ready_for_student_review" && (
                <Alert tone="info">
                    Your advisor has prepared this schedule for you to review. You can't change it directly. You can request a slot change below before the advising deadline; the schedule stays unchanged unless a coordinator or your advisor approves it.
                </Alert>
            )}
            {schedule?.bachelorProject && (
                <Alert tone="info">
                    Bachelor project ({schedule.bachelorProject.season}) is included in this schedule.
                </Alert>
            )}
            {actionError &&<Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}
            {conflicts.length > 0 && (
                <Alert tone="warning">
                    These sessions overlap: {conflicts.map((session) => `${session.course} ${session.type.toLowerCase()} (${session.day.slice(0, 3)} ${session.start}–${session.end})`).join(", ")}. Ask your advisor or coordinator to fix this.
                </Alert>
            )}

            <StudentSummary isAdvising={isAdvising} schedule={schedule} sessions={sessions} totalCredits={totalCredits} openSwapKey={`${reloadKey}-${swapReloadKey}-${changes}`} />

            <div className="my-schedule">
                <section className="card my-schedule-card" aria-labelledby="my-week-heading">
                    <h2 id="my-week-heading">Weekly schedule</h2>
                    {schedule
                        ? <GucCalendar sessions={sessions} onSessionClick={openCourse} />
                        : <NoSchedule isAdvising={isAdvising} hasAdvisor={hasAdvisor} />}
                </section>

                <div className="my-schedule-columns">
                    {schedule && (
                        <ShowAll items={courses} label="courses">{(visible, button) => <section className="card my-schedule-card" aria-labelledby="my-courses-heading">
                            <div className="my-schedule-card-head">
                                <h2 id="my-courses-heading">My courses</h2>
                                <div className="my-schedule-card-actions">
                                    {!isAdvising && <Button className="btn-sm" loading={loadingSwaps} onClick={openSwaps}>See other groups</Button>}
                                    {button}
                                </div>
                            </div>
                            {courses.length === 0 ? (
                                <p className="muted">
                                    {schedule.bachelorProject
                                        ? `Bachelor project (${schedule.bachelorProject.season}) only — no accompanying courses in this schedule.`
                                        : "No courses in this schedule yet."}
                                </p>
                            ) : (
                                <ul className="my-schedule-courses">
                                    {visible.map((course) => (
                                        <li key={course.courseId}>
                                            <button type="button" onClick={() => openCourse(course.offeringId)}>
                                                <strong>{course.courseCode}</strong> {course.courseName}
                                            </button>
                                            <small>{course.creditHours} {course.creditHours === 1 ? "credit" : "credits"}</small>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>}</ShowAll>
                    )}

                    <TodayCard schedule={schedule} sessions={sessions} />
                    {isAdvising && <RequestsCard requests={requests} slotChangeRequests={slotChangeRequests} openRequestsKey={String(reloadKey)} />}
                    {isAdvising && <AdvisorCard advisor={user.advisor} />}
                    <NotificationsCard />

                    {!isAdvising && <SwapRequestsCard hasSchedule={Boolean(schedule)} reloadKey={reloadKey + swapReloadKey} onChanged={noteChange} onScheduleChange={retry} />}

                    {isAdvising && schedule?.status === "ready_for_student_review" && (
                        <ShowAll items={groupedSessions(sessions)} label="sessions">{(visible, button) => { const closed = Date.now() > new Date(schedule.academicTerm?.advisingDeadline).getTime(); return <section className="card my-schedule-card" aria-labelledby="slot-change-options-heading">
                            <div className="my-schedule-card-head">
                                <h2 id="slot-change-options-heading">Request a slot change</h2>
                                {!closed && button}
                            </div>
                            <p className="muted">Choose an assigned session that does not work for you. Your advisor or a coordinator will review the request.</p>
                            {closed ? (
                                <Alert tone="warning">The advising deadline has passed, so new slot-change requests are closed.</Alert>
                            ) : sessions.length === 0 ? (
                                <p className="muted">There are no assigned sessions to request a change for.</p>
                            ) : (
                                <ul className="my-slot-change-options">
                                    {visible.map((session) => {
                                        const slotType = session.type.toLowerCase();
                                        const pending = slotChangeRequests.some((request) => request.status === "pending"
                                            && String(request.offeringId) === String(session.offeringId)
                                            && request.slotType === slotType);
                                        return (
                                            <li key={`${session.offeringId}-${session.slotId}`}>
                                                <span>
                                                    <strong>{session.course}</strong>
                                                    <small>{session.type} group {session.groupNumber} · {session.meetings.map((meeting) => `${meeting.day} ${meeting.start}–${meeting.end}`).join(" and ")} · {[...new Set(session.meetings.map((meeting) => meeting.location))].join(", ")}</small>
                                                </span>
                                                {pending
                                                    ? <span className="badge badge-warning">Request pending</span>
                                                    : <Button
                                                        className="btn-sm"
                                                        aria-label={`Request a change to ${session.course} ${session.type.toLowerCase()} group ${session.groupNumber}`}
                                                        onClick={() => openSlotChange(session)}
                                                    >Request change</Button>}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                            {!hasAdvisor && <p className="muted">No advisor is assigned yet; a coordinator can review your request.</p>}
                        </section>; }}</ShowAll>
                    )}

                    {/* Pending first, so the short list never hides one. */}
                    {showRequests && (
                        <ShowAll items={[...requests].sort((a, b) => (b.status === "pending") - (a.status === "pending"))} label="course exception requests">{(visible, button) => <section className="card my-schedule-card" id="course-exceptions" aria-labelledby="my-requests-heading">
                            <div className="my-schedule-card-head">
                                <h2 id="my-requests-heading">Course exceptions</h2>
                                <div className="my-schedule-card-actions">
                                    {canRequest && <Button className="btn-sm" variant="outline" icon={Plus} onClick={openRequest}>Ask for an exception</Button>}
                                    {button}
                                </div>
                            </div>
                            {/* Says how this differs from a slot change, so students pick the right request. */}
                            <p className="muted my-schedule-card-note">For a full section, a missing prerequisite or a time clash. To move one of your assigned sessions, use Request a slot change instead.</p>
                            {isAdvising && !hasAdvisor && <p className="muted">You can ask once a coordinator assigns you an advisor.</p>}
                            {isAdvising && hasAdvisor && courses.length === 0 && <p className="muted">You can ask once you have courses in your schedule.</p>}
                            {requests.length === 0 ? (
                                canRequest && <EmptyState icon={Inbox} title="No exception requests" description="Most students never need one." />
                            ) : (
                                <ul className="my-schedule-requests my-schedule-exceptions">
                                    {visible.map((request) => {
                                        const status = REQUEST_STATUS[request.status];
                                        return (
                                            <li key={request._id}>
                                                <div className="my-schedule-exception">
                                                    <div className="my-schedule-exception-head">
                                                        <strong>{request.course?.canonicalCode ?? "Course unavailable"}</strong>
                                                        <span className={`badge ${status?.badge ?? ""}`}>{status?.label ?? request.status}</span>
                                                    </div>
                                                    <small>{EXCEPTION_TYPES.find(([value]) => value === request.type)?.[1] ?? REQUEST_TYPE_LABELS[request.type] ?? request.type} · Sent {formatDateTime(request.createdAt)}</small>
                                                    {request.reason && <p className="my-schedule-exception-reason">{request.reason}</p>}
                                                    {request.responseNote && <p className="my-schedule-exception-response"><strong>{request.resolvedBy?.fullName ?? "Your advisor"}:</strong> {request.responseNote}</p>}
                                                    {status?.next && <small>{status.next}</small>}
                                                </div>
                                                {request.status === "pending" && (
                                                    <Button className="btn-sm" variant="outline-danger" loading={withdrawingException === request._id} disabled={Boolean(withdrawingException)} onClick={() => withdrawException(request)}>Withdraw</Button>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>}</ShowAll>
                    )}

                    <CalendarSyncCard schedule={schedule} onChanged={noteChange} />
                </div>
            </div>

            {courseDetails && (
                <Dialog open onClose={() => setCourseDetails(null)} title={`${courseDetails.course.courseCode} · ${courseDetails.course.courseName}`}>
                    <dl className="my-schedule-details">
                        <div><dt>Credits</dt><dd>{courseDetails.course.creditHours}</dd></div>
                        {SESSION_GROUPS.flatMap(([key, label]) => (courseDetails[key] ?? []).map((session, index) => (
                            <div key={`${key}-${index}`}>
                                <dt>{label}</dt>
                                <dd>{session.day} {session.startTime}–{session.endTime} in {session.room}{session.isBiweekly ? " (every two weeks)" : ""}</dd>
                            </div>
                        )))}
                    </dl>
                </Dialog>
            )}

            {requestOpen && (
                <Dialog
                    open
                    onClose={() => setRequestOpen(false)}
                    title="Ask for a course exception"
                    busy={submitting}
                    footer={<>
                        <Button onClick={() => setRequestOpen(false)} disabled={submitting}>Cancel</Button>
                        <Button variant="primary" type="submit" form="override-request-form" loading={submitting}>Send to my advisor</Button>
                    </>}
                >
                    <form id="override-request-form" className="my-schedule-form" noValidate onSubmit={submitRequest}>
                        {requestFailure && <Alert tone="error">{requestFailure}</Alert>}
                        <FormField label="Course" required>
                            <select value={requestForm.courseId} onChange={(event) => setRequestForm((current) => ({ ...current, courseId: event.target.value }))}>
                                {courses.map((course) => <option key={course.courseId} value={course.courseId}>{course.courseCode} · {course.courseName}</option>)}
                            </select>
                        </FormField>
                        <fieldset className="my-schedule-exception-types">
                            <legend>What do you need?</legend>
                            {EXCEPTION_TYPES.map(([value, label, hint]) => (
                                <label key={value} className={requestForm.type === value ? "is-selected" : undefined}>
                                    <input type="radio" name="exception-type" value={value} checked={requestForm.type === value} onChange={() => setRequestForm((current) => ({ ...current, type: value }))} />
                                    <span><strong>{label}</strong><small>{hint}</small></span>
                                </label>
                            ))}
                        </fieldset>
                        <FormField label="Reason" required description={`Your advisor reads this when deciding. ${requestForm.reason.trim().length} of 1000 characters.`} error={showReasonError && !requestForm.reason.trim() ? "Explain why you need this exception." : undefined}>
                            <textarea data-autofocus rows={3} maxLength={1000} value={requestForm.reason} onChange={(event) => setRequestForm((current) => ({ ...current, reason: event.target.value }))} />
                        </FormField>
                    </form>
                </Dialog>
            )}

            {slotChangeOpen && slotChangeSession && (
                <Dialog
                    open
                    onClose={() => setSlotChangeOpen(false)}
                    title={`Request a ${slotChangeSession.type.toLowerCase()} change`}
                    busy={submittingSlotChange}
                    footer={<>
                        <Button onClick={() => setSlotChangeOpen(false)} disabled={submittingSlotChange}>Cancel</Button>
                        <Button variant="primary" type="submit" form="slot-change-request-form" loading={submittingSlotChange}>Send request</Button>
                    </>}
                >
                    <form id="slot-change-request-form" className="my-schedule-form" noValidate onSubmit={submitSlotChange}>
                        {slotChangeFailure && <Alert tone="error">{slotChangeFailure}</Alert>}
                        <p>
                            <strong>{slotChangeSession.course}</strong> · {slotChangeSession.type} group {slotChangeSession.groupNumber}, {(slotChangeSession.meetings ?? [slotChangeSession]).map((meeting) => `${meeting.day} ${meeting.start}–${meeting.end}`).join(" and ")}
                        </p>
                        <FormField label="Preference note (optional)" description="You may mention a preferred group or day.">
                            <textarea data-autofocus rows={3} maxLength={1000} value={slotChangeNote} onChange={(event) => setSlotChangeNote(event.target.value)} />
                        </FormField>
                    </form>
                </Dialog>
            )}

            {swapOptions && (() => {
                const deadlinePassed = swapTerm?.swapDeadline && new Date(swapTerm.swapDeadline).getTime() < Date.now();
                const canSubmit = swapOptions.length > 0 && !deadlinePassed && !openSwapRequest;
                return (
                    <Dialog
                        open
                        onClose={() => setSwapOptions(null)}
                        title="Other groups with your courses"
                        size="lg"
                        busy={submittingSwap}
                        footer={canSubmit && <>
                            <Button onClick={() => setSwapOptions(null)} disabled={submittingSwap}>Cancel</Button>
                            <Button variant="primary" type="submit" form="swap-request-form" loading={submittingSwap}>Request a swap</Button>
                        </>}
                    >
                        {swapFailure && <Alert tone="error">{swapFailure}</Alert>}
                        {swapOptions.length === 0 ? (
                            <EmptyState title="No other groups" description="No other group this term has exactly the same courses as your schedule." />
                        ) : deadlinePassed ? (
                            <Alert tone="warning">
                                The swap deadline for {formatTerm(swapTerm)} was {formatDateTime(swapTerm.swapDeadline)}, so you can no longer submit a swap request.
                            </Alert>
                        ) : openSwapRequest ? (
                            <Alert tone="info">
                                You already have an open swap request for {formatTerm(swapTerm)}, asking to move into {openSwapRequest.desiredGroups.length === 1 ? "group" : "groups"} {openSwapRequest.desiredGroups.map((group) => group.groupNumber).join(", ")}. Withdraw it under Swap requests before submitting another.
                            </Alert>
                        ) : (
                            <form id="swap-request-form" className="my-schedule-form" noValidate onSubmit={submitSwap}>
                                <p className="muted">Choose one or more groups you would like to move into. A coordinator or another student completes the swap once you submit it.</p>
                                <div className="my-schedule-swaps">
                                    {swapOptions.map((option, index) => {
                                        const checked = swapSelection.includes(option.scheduleGroupId);
                                        return (
                                            <section key={option.scheduleGroupId} aria-label={`Group ${option.groupNumber}`}>
                                                <label className="my-schedule-swap-check">
                                                    <input
                                                        data-autofocus={index === 0 ? true : undefined}
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() => {
                                                            setShowSwapSelectionError(false);
                                                            toggleSwapGroup(option.scheduleGroupId);
                                                        }}
                                                    />
                                                    <h3>Group {option.groupNumber}</h3>
                                                </label>
                                                <GucCalendar sessions={option.sessions.map(toSwapSession)} />
                                            </section>
                                        );
                                    })}
                                </div>
                                <p className={showSwapSelectionError ? "field-error" : "muted"} role="status">
                                    {showSwapSelectionError ? "Choose at least one group." : `${swapSelection.length} selected`}
                                </p>
                            </form>
                        )}
                    </Dialog>
                );
            })()}
        </div>
    );
}
