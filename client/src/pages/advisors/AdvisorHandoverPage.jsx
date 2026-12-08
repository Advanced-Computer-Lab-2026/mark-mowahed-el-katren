import { useEffect } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import useLoad from "../../hooks/useLoad.js";
import { ClipboardList, RefreshCw } from "lucide-react";
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import { announceInboxChange } from "../messages/inboxShared.js";
import HandoverQuestions from "./HandoverQuestions.jsx";
import "./AdvisorHandover.css";

const label = value => value[0].toUpperCase() + value.slice(1).replaceAll("_", " ");
const deadline = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo",
});

// An advisor action with no named person belongs to the current advisor.
const isMine = (action, me) => action.role === "advisor" && (action.actor?.id ?? action.actorId ?? me) === me;
const needsMe = (item, me) => item.nextActions.some(action => isMine(action, me));
const time = item => item.deadline ? new Date(item.deadline).getTime() : Infinity;

/** Earliest deadline first, then what the advisor can act on. */
const byUrgency = me => (a, b) => (time(a) === time(b) ? needsMe(b, me) - needsMe(a, me) : time(a) < time(b) ? -1 : 1);

function actorName(action, me, student) {
    if (isMine(action, me)) return "You";
    if (action.actor) return action.actor.fullName;
    return action.actorId === student.id ? student.fullName : label(action.role);
}

/** Counted from the case list, so it needs no language model. */
function HandoverSummary({ items, me }) {
    const mine = items.filter(item => needsMe(item, me)).length;
    const passed = items.filter(item => time(item) < Date.now()).length;
    const next = items.filter(item => item.deadline && time(item) >= Date.now()).sort((a, b) => time(a) - time(b))[0];
    return <dl className="card handover-assignment" aria-label="Handover summary">
        <div><dt>Outstanding cases</dt><dd>{items.length}</dd></div>
        <div><dt>You can act on</dt><dd>{mine}</dd></div>
        <div><dt>Next deadline</dt><dd>{next ? `${deadline.format(new Date(next.deadline))} (Cairo), ${next.summary}` : "None upcoming"}</dd></div>
        {passed > 0 && <div><dt>Past deadline</dt><dd>{passed}</dd></div>}
    </dl>;
}

function HandoverCase({ item, me, student }) {
    return <article className="card handover-case">
        <header>
            <h3>{item.source ? <Link to={item.source}>{item.summary}</Link> : item.summary}</h3>
            <span className={`badge ${item.status === "pending" ? "badge-warning" : "badge-accent"}`}>{label(item.status)}</span>
        </header>
        {item.totalCost != null && <p>Amount requested <strong>{item.currency} {item.totalCost.toLocaleString("en-GB")}</strong></p>}
        {item.deadline && <p>{item.deadlineLabel} <time dateTime={item.deadline}>{deadline.format(new Date(item.deadline))} (Cairo)</time></p>}
        <div className="handover-actions">
            <h4>Next actions</h4>
            <ul>{item.nextActions.map(a => <li key={a.role + a.action}>
                <strong>{actorName(a, me, student)}</strong>{a.action === "withdraw" ? " can withdraw the request" : ` can ${a.action.replaceAll("_", " ")}`}
            </li>)}</ul>
        </div>
        {!!item.blockers?.length && <details>
            <summary>{item.blockers.length} schedule {item.blockers.length === 1 ? "issue" : "issues"}</summary>
            <ul>{item.blockers.map((b, index) => <li key={index}>{b.message}</li>)}</ul>
        </details>}
    </article>;
}

export default function AdvisorHandoverPage() {
    const { studentId } = useParams();
    const [search] = useSearchParams();
    const from = useLocation().state?.from;
    // Opened from a student's record, Back returns there; otherwise to the list.
    const back = from?.startsWith(`/advisor/students/${studentId}`)
        ? { to: from, label: "Back to student" }
        : { to: "/advisor/students", label: "Back to students" };
    const notificationId = search.get("notification");
    const { data, error, reload } = useLoad(async signal =>
        (await axiosClient.get(`/students/${studentId}/advisor-handover`, { signal })).data, { key: studentId });
    const current = !error && data?.student.id === studentId ? data : null;
    const loaded = Boolean(current);

    // Opened from the dashboard: seeing the handover is what makes it no longer new.
    useEffect(() => {
        if (!loaded || !/^[a-f0-9]{24}$/i.test(notificationId ?? "")) return;
        axiosClient.patch(`/notifications/${notificationId}/read`, null, { feedback: false })
            .then(() => announceInboxChange("handover"))
            .catch(() => {}); // It stays listed as new, and the handover itself is unaffected.
    }, [loaded, notificationId]);

    const me = current?.currentAdvisor.id;
    return <div className="advisor-handover">
        <PageHeader title="Advisor handover" back={back}
            description={current && `${current.student.fullName} · ${current.student.studentId}`}
            actions={<Button icon={RefreshCw} onClick={reload}>Refresh handover</Button>} />
        {error ? <ErrorState message={error} onRetry={reload} /> : current ? <>
            <dl className="card handover-assignment">
                <div><dt>Current advisor</dt><dd>{current.currentAdvisor.fullName}</dd></div>
                {current.previousAdvisor && <div><dt>Previous advisor</dt><dd>{current.previousAdvisor.fullName}</dd></div>}
                {current.assignedAt && <div><dt>Assigned on</dt><dd>{deadline.format(new Date(current.assignedAt))} (Cairo)</dd></div>}
            </dl>
            {current.items.length ? <>
                <HandoverSummary items={current.items} me={me} />
                <HandoverQuestions key={studentId} studentId={studentId} />
                <section className="handover-cases">
                    <h2>Outstanding cases ({current.items.length})</h2>
                    {[...current.items].sort(byUrgency(me)).map(item =>
                        <HandoverCase key={item.kind + item.recordId} item={item} me={me} student={current.student} />)}
                </section>
            </> : <EmptyState icon={ClipboardList} title="No outstanding cases" />}
        </> : <LoadingState label="Loading handover…" />}
    </div>;
}
