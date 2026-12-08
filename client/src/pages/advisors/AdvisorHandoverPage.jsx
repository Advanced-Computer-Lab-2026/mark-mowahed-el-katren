import { Link, useParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import useLoad from "../../hooks/useLoad.js";
import { ClipboardList, RefreshCw } from "lucide-react";
import { Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import "./AdvisorHandover.css";

const label = value => value[0].toUpperCase() + value.slice(1).replaceAll("_", " ");
const deadline = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo",
});

function HandoverCase({ item }) {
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
                <strong>{a.actor?.fullName ?? label(a.role)}</strong>{a.action === "withdraw" ? " can withdraw the request" : ` can ${a.action.replaceAll("_", " ")}`}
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
    const { data, error, reload } = useLoad(async signal =>
        (await axiosClient.get(`/students/${studentId}/advisor-handover`, { signal })).data, { key: studentId });
    const current = !error && data?.student.id === studentId ? data : null;
    return <div className="advisor-handover">
        <PageHeader title="Advisor handover" back={{ to: "/advisor/students", label: "Back to students" }}
            description={current && `${current.student.fullName} · ${current.student.studentId}`}
            actions={<Button icon={RefreshCw} onClick={reload}>Refresh handover</Button>} />
        {error ? <ErrorState message={error} onRetry={reload} /> : current ? <>
            <dl className="card handover-assignment">
                <div><dt>Current advisor</dt><dd>{current.currentAdvisor.fullName}</dd></div>
                {current.previousAdvisor && <div><dt>Previous advisor</dt><dd>{current.previousAdvisor.fullName}</dd></div>}
                {current.assignedAt && <div><dt>Assigned on</dt><dd>{deadline.format(new Date(current.assignedAt))} (Cairo)</dd></div>}
            </dl>
            {current.items.length ? <section className="handover-cases">
                <h2>Outstanding cases ({current.items.length})</h2>
                {current.items.map(item => <HandoverCase key={item.kind + item.recordId} item={item} />)}
            </section> : <EmptyState icon={ClipboardList} title="No outstanding cases" />}
        </> : <LoadingState label="Loading handover…" />}
    </div>;
}
