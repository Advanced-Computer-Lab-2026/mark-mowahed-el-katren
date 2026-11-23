import { Alert, EmptyState } from "../../components/ui";
import {
    PLAN_STATUS_LABELS,
    formatDateTime,
    formatTerm,
    groupPlanEntries,
    statusBadge,
} from "./graduationPlansShared.js";

export default function GraduationPlanView({ plan, showPeople = true }) {
    const groups = groupPlanEntries(plan.entries);

    return (
        <div className="graduation-plan-view">
            <section className="card graduation-plan-summary" aria-label="Graduation plan summary">
                <div>
                    <span className={statusBadge(plan.status)}>{PLAN_STATUS_LABELS[plan.status] ?? plan.status}</span>
                    {showPeople && <h2>{plan.student.fullName}</h2>}
                    {showPeople && <p>{plan.student.studentId} · {plan.student.email}</p>}
                </div>
                <dl>
                    {showPeople && <div><dt>Creating Advisor</dt><dd>{plan.advisor.fullName}<small>{plan.advisor.email}</small></dd></div>}
                    <div><dt>Last updated</dt><dd>{formatDateTime(plan.updatedAt)}</dd></div>
                    {plan.submittedAt && <div><dt>Submitted</dt><dd>{formatDateTime(plan.submittedAt)}</dd></div>}
                    {plan.acceptedAt && <div><dt>Accepted</dt><dd>{formatDateTime(plan.acceptedAt)}</dd></div>}
                </dl>
            </section>

            {plan.lastDecision?.decision === "rejected" && (
                <Alert tone="warning">
                    <strong>Returned for changes.</strong> {plan.lastDecision.responseNote}
                </Alert>
            )}

            {plan.exitExamRequest && (
                <section className="card graduation-plan-exit-exam" aria-labelledby="plan-exit-exam-heading">
                    <h2 id="plan-exit-exam-heading">Approved exit exam</h2>
                    <p><strong>{plan.exitExamRequest.courseCode}</strong> — {plan.exitExamRequest.courseTitle}</p>
                    {plan.exitExamRequest.responseNote && <p className="muted">Coordinator response: {plan.exitExamRequest.responseNote}</p>}
                </section>
            )}

            {groups.length === 0 ? (
                <section className="card">
                    <EmptyState title="No courses assigned yet" description="This private draft can be saved before every remaining course has been placed." />
                </section>
            ) : (
                <div className="graduation-plan-terms">
                    {groups.map((group) => (
                        <section className="card graduation-plan-term" key={String(group.academicTerm)}>
                            <div className="graduation-plan-term-head">
                                <h2>{formatTerm(group)}</h2>
                                <span>{group.entries.reduce((sum, entry) => sum + entry.creditHours, 0)} credit hours</span>
                            </div>
                            <ul>
                                {group.entries.map((entry) => (
                                    <li key={String(entry.course)}>
                                        <div><strong>{entry.canonicalCode}</strong><span>{entry.title}</span></div>
                                        <span>{entry.creditHours} hours</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
            )}

            {plan.decisionHistory?.length > 0 && (
                <section className="card graduation-plan-history" aria-labelledby="plan-decision-history-heading">
                    <h2 id="plan-decision-history-heading">Decision history</h2>
                    <ol>
                        {plan.decisionHistory.map((item) => (
                            <li key={item._id}>
                                <span className={statusBadge(item.decision)}>{item.decision === "accepted" ? "Accepted" : "Returned"}</span>
                                <div><strong>{item.decidedBy?.fullName ?? "Coordinator"}</strong><p>{item.responseNote}</p><small>{formatDateTime(item.decidedAt)}</small></div>
                            </li>
                        ))}
                    </ol>
                </section>
            )}
        </div>
    );
}
