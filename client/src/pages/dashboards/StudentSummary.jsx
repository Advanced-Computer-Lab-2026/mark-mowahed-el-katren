import { Link } from "react-router-dom";
import { Bell, CalendarCheck, UserRound } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { PanelContent, SHOWN, ShowAll, StatStrip, StepTracker } from "../../components/patterns/Dashboard.jsx";
import { Alert, Button, EmptyState } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { money } from "../extraHours/extraHoursShared.jsx";
import { formatDateTime } from "../students/studentsShared.js";
import { deadlineStat, formatDay, useCurrentTerms } from "./dashboardShared.jsx";
import "./StudentSummary.css";

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const STEPS = ["Advisor assigned", "Schedule drafted", "Your review", "Schedule processed"];
const OPEN_EXTRA_HOURS = new Set(["pending", "awaiting_payment_choice", "awaiting_payment", "awaiting_deferred_confirmation"]);

// The workflow status comes from the server; these only say it to the student.
const NEXT_STEP = {
    Draft: "Your advisor is preparing your schedule.",
    Reopened: "Your advisor is updating your schedule.",
    "Ready for Student Review": "Review your schedule below. You can request slot changes until the advising deadline.",
    "Change Request Pending": "Your request is being reviewed. Your schedule stays the same until it's decided.",
    "Pending Approval": "A coordinator is reviewing your extra-hours request.",
    "Awaiting Payment Choice": "Choose how to settle your approved extra hours.",
    "Awaiting Payment": "Pay for your extra hours so they can be added to your schedule.",
    "Awaiting Installment Confirmation": "Your next-installment charge is waiting to be confirmed.",
    "Deferred to Next Installment": "Your extra hours are on your next installment.",
    Processed: "Your schedule is processed. No action is needed.",
};

function currentStep(profile) {
    if (profile.scheduleStatus === "processed") return STEPS.length;
    if (profile.scheduleStatus === "ready_for_student_review") return 2;
    return profile.advisor ? 1 : 0;
}

function nextStep(profile) {
    if (profile.workflowStatus === "Not Started") return profile.advisor ? "Your advisor prepares your schedule next." : "A coordinator assigns you an advisor next.";
    return NEXT_STEP[profile.workflowStatus] ?? "";
}

/** Classes mean something only while a processed schedule's term is being taught. */
function teaching(schedule) {
    if (schedule?.status !== "processed") return { state: "none" };
    const { teachingStartDate, teachingEndDate } = schedule.academicTerm ?? {};
    const now = Date.now();
    if (teachingStartDate && now < new Date(teachingStartDate).getTime()) return { state: "before", date: teachingStartDate };
    // The last day counts in full.
    if (teachingEndDate && now >= new Date(teachingEndDate).getTime() + 24 * 60 * 60 * 1000) return { state: "after" };
    return { state: "during" };
}

function sessionsOn(sessions, day) {
    return sessions.filter((session) => session.day === day).sort((a, b) => a.start.localeCompare(b.start));
}

function classesToday(schedule, sessions) {
    const { state, date } = teaching(schedule);
    if (state === "none") return { value: null, detail: "Once your schedule is processed" };
    if (state === "before") return { value: 0, detail: `Teaching starts ${formatDay(date)}` };
    if (state === "after") return { value: 0, detail: "Teaching has ended" };
    const now = new Date();
    return { value: sessionsOn(sessions, WEEK[now.getDay()]).length, detail: WEEK[now.getDay()] };
}

/** The student's key numbers and, for advising students, where their schedule is and who acts next. */
export function StudentSummary({ isAdvising, schedule, sessions, totalCredits, openSwapKey }) {
    const terms = useCurrentTerms();
    const profile = useLoad(async (signal) => (await axiosClient.get("/auth/me", { signal })).data.user, { key: openSwapKey, fallback: "We could not load your progress." });
    const wallet = useLoad(async (signal) => (isAdvising ? (await axiosClient.get("/wallet/me", { params: { limit: 1 }, signal })).data.wallet : {}), { fallback: "We could not load your wallet." });
    const swaps = useLoad(async (signal) => (isAdvising ? [] : (await axiosClient.get("/swap-requests/mine", { signal })).data.requests), { key: openSwapKey, fallback: "We could not load your swap requests." });

    const openSwaps = swaps.data?.filter((request) => request.status === "open").length;
    const today = classesToday(schedule, sessions);
    // An unprocessed schedule's own deadline matters most; otherwise the next one to close.
    const advisingTerm = schedule && schedule.status !== "processed" ? schedule.academicTerm : terms.data?.advisingTerm;
    const swapTerm = schedule?.academicTerm ?? terms.data?.swapTerm;
    const pendingTerm = { value: null };
    const failed = terms.error || wallet.error || swaps.error;

    return <>
        {failed && <Alert tone="error" action={<Button className="btn-sm" onClick={() => { terms.reload(); wallet.reload(); swaps.reload(); }}>Try again</Button>}>{failed}</Alert>}
        <StatStrip label="Your term at a glance" items={[
            { label: "Credit hours", value: totalCredits, detail: schedule ? undefined : "No schedule yet" },
            { label: "Classes today", ...today },
            isAdvising
                ? { label: "Wallet balance", value: wallet.data ? money(wallet.data.balance) : null, to: "/student/wallet" }
                : { label: "Open swap requests", value: openSwaps, to: "#swap-requests" },
            isAdvising
                ? { label: "Advising closes", ...(advisingTerm || terms.data ? deadlineStat("Advising closes", advisingTerm, "advisingDeadline") : pendingTerm) }
                : { label: "Swaps close", ...(swapTerm || terms.data ? deadlineStat("Swaps close", swapTerm, "swapDeadline") : pendingTerm) },
        ]} />
        {isAdvising && (
            <section className="card student-progress" aria-labelledby="student-progress-heading">
                <h2 id="student-progress-heading">Your schedule's progress</h2>
                <PanelContent state={profile} loadingLabel="Loading your progress...">
                    {(user) => <>
                        <StepTracker label="Schedule steps" steps={STEPS} current={currentStep(user)} />
                        <p>{nextStep(user)}</p>
                    </>}
                </PanelContent>
            </section>
        )}
    </>;
}

export function TodayCard({ schedule, sessions }) {
    const { state } = teaching(schedule);
    if (state !== "during") return null;

    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const today = WEEK[now.getDay()];
    const classes = sessionsOn(sessions, today);
    const next = classes.find((session) => session.end > time);
    // With nothing left today, show the next day that has classes.
    const laterDay = !next && Array.from({ length: 7 }, (_, index) => WEEK[(now.getDay() + index + 1) % 7]).find((day) => sessionsOn(sessions, day).length > 0);
    const day = next ? today : laterDay ?? today;
    // Classes already over come last, so the short list starts from the next one.
    const sorted = sessionsOn(sessions, day);
    const rows = next ? [...sorted.filter((session) => session.end > time), ...sorted.filter((session) => session.end <= time)] : sorted;
    const first = next ?? rows[0];

    return (
        <ShowAll items={rows} label="classes">{(visible, button) => <section className="card my-schedule-card" aria-labelledby="today-heading">
            <div className="my-schedule-card-head">
                <h2 id="today-heading">{next ? "Today's classes" : `Next classes: ${day}`}</h2>
                {button}
            </div>
            {rows.length === 0 ? <EmptyState icon={CalendarCheck} title="No classes this week" /> : (
                <ul className="student-summary-list">
                    {visible.map((session) => (
                        <li key={session.id}>
                            <span>
                                <strong>{session.start}–{session.end} · {session.course}</strong>
                                <small>{session.type} group {session.groupNumber} · {session.location}{session.isBiweekly ? " · every two weeks" : ""}</small>
                            </span>
                            {session === first && <span className="badge badge-accent">{next && session.start <= time ? "Now" : "Next"}</span>}
                        </li>
                    ))}
                </ul>
            )}
        </section>}</ShowAll>
    );
}

export function RequestsCard({ requests, slotChangeRequests, openRequestsKey }) {
    const extraHours = useLoad(async (signal) => (await axiosClient.get("/extra-hours/requests/me", { params: { limit: 100 }, signal })).data.records, { key: openRequestsKey, fallback: "We could not load your extra-hours requests." });
    const pending = (list) => list.filter((request) => request.status === "pending").length;
    return (
        <section className="card my-schedule-card" aria-labelledby="open-requests-heading">
            <h2 id="open-requests-heading">Requests in progress</h2>
            <PanelContent state={extraHours} loadingLabel="Loading your requests...">
                {(records) => (
                    <ul className="student-summary-list">
                        <li><Link to="/student/slot-changes">Slot changes</Link><strong>{pending(slotChangeRequests)}</strong></li>
                        <li><Link to="/student/extra-hours">Extra hours</Link><strong>{records.filter((request) => OPEN_EXTRA_HOURS.has(request.status)).length}</strong></li>
                        <li><a href="#override-requests">Override requests</a><strong>{pending(requests)}</strong></li>
                    </ul>
                )}
            </PanelContent>
        </section>
    );
}

export function AdvisorCard({ advisor }) {
    return (
        <section className="card my-schedule-card" aria-labelledby="my-advisor-heading">
            <h2 id="my-advisor-heading">My advisor</h2>
            {advisor?.fullName ? (
                <div className="student-summary-advisor">
                    <strong>{advisor.fullName}</strong>
                    <a href={`mailto:${advisor.email}`}>{advisor.email}</a>
                </div>
            ) : <EmptyState icon={UserRound} title="No advisor assigned yet" description="A coordinator assigns you an advisor." />}
        </section>
    );
}

export function NotificationsCard() {
    const notifications = useLoad(async (signal) => (await axiosClient.get("/notifications", { params: { limit: SHOWN + 1 }, signal })).data.notifications, { fallback: "We could not load your notifications." });
    return (
        <section className="card my-schedule-card" aria-labelledby="latest-notifications-heading">
            <div className="my-schedule-card-head">
                <h2 id="latest-notifications-heading">Latest notifications</h2>
                {notifications.data?.length > SHOWN && <Link className="btn btn-sm" to="/messages/inbox" aria-label="View all notifications">View all</Link>}
            </div>
            <PanelContent state={notifications} loadingLabel="Loading your notifications...">
                {(rows) => rows.length === 0 ? <EmptyState icon={Bell} title="No notifications yet" /> : (
                    <ul className="student-summary-list">
                        {rows.slice(0, SHOWN).map((notification) => (
                            <li key={notification._id}>
                                <span>
                                    <strong>{notification.title}</strong>
                                    <small>{formatDateTime(notification.createdAt)}</small>
                                </span>
                                {!notification.isRead && <span className="badge badge-accent">Unread</span>}
                            </li>
                        ))}
                    </ul>
                )}
            </PanelContent>
        </section>
    );
}
