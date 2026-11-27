import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import { History } from "lucide-react";
import { Alert, Button, Dialog, FormField, useConfirm } from "../../components/ui";
import AssignAdvisorDialog from "../advisors/AssignAdvisorDialog.jsx";
import EmailResultAlert from "../advisors/EmailResultAlert.jsx";
import RecordSemesterStandingDialog from "./RecordSemesterStandingDialog.jsx";
import { REQUEST_TYPE_LABELS, SCHEDULE_STATUS_LABELS, formatDateTime, formatTerm, workflowBadgeClass, workflowLabel } from "./studentsShared.js";

function Fact({ label, children }) {
    return (
        <div>
            <dt>{label}</dt>
            <dd>{children ?? "Not recorded"}</dd>
        </div>
    );
}

function requestError(error, fallback) {
    if (!error.response) return "We could not reach the server. Please try again.";
    return error.response.data?.message || fallback;
}

// Req 30: coordinators assign normal students here, from the student's own record.
function GroupAssignmentCard({ student, reload }) {
    const confirm = useConfirm();
    const [groups, setGroups] = useState(null);
    const [groupId, setGroupId] = useState("");
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState(null);
    const current = student.schedule?.scheduleGroup;

    useEffect(() => {
        let cancelled = false;
        axiosClient.get("/schedules/groups").then(({ data }) => {
            if (!cancelled) setGroups(data.groups);
        }).catch((error) => {
            if (!cancelled) {
                setGroups([]);
                setResult({ tone: "error", text: requestError(error, "We could not load schedule groups.") });
            }
        });
        return () => { cancelled = true; };
    }, []);

    // A convenience only: the API enforces the same match when assigning.
    const matching = (groups ?? []).filter((group) => group.semester === student.currentSemester
        && (group.major ?? null) === (student.major ?? null)
        && group._id !== current?._id);

    async function submit(event) {
        event.preventDefault();
        const group = matching.find((item) => item._id === groupId);
        if (current) {
            const confirmed = await confirm({
                title: `Move ${student.fullName} to group ${group.groupNumber}?`,
                message: `They leave group ${current.groupNumber}, and their schedule is replaced with group ${group.groupNumber}'s schedule.`,
                confirmLabel: "Move student",
            });
            if (!confirmed) return;
        }
        setSaving(true);
        setResult(null);
        try {
            await axiosClient.put(`/schedules/students/${student._id}/standard-group`, { scheduleGroupId: groupId });
            setResult(null);
            setGroupId("");
            reload();
        } catch (error) {
            setResult({ tone: "error", text: requestError(error, "We could not assign this student.") });
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="card student-card" aria-labelledby="student-group-heading">
            <h2 id="student-group-heading">Schedule group</h2>
            {result && <Alert tone={result.tone}>{result.text}</Alert>}
            <p className="student-card-note">{current ? `Currently in group ${current.groupNumber}.` : "Not assigned to a group yet."}</p>
            {groups && matching.length === 0 ? (
                <p className="muted">
                    No {current ? "other " : ""}published group matches {student.major || "undeclared"} semester {student.currentSemester}.{" "}
                    <Link to={`/coordinator/schedule-groups?major=${student.major ?? "none"}&semester=${student.currentSemester}`}>Open schedule groups</Link>
                </p>
            ) : (
                <form className="student-assign-form" onSubmit={submit}>
                    <FormField label={current ? "Move to group" : "Assign to group"} required>
                        <select value={groupId} onChange={(event) => setGroupId(event.target.value)} disabled={!groups}>
                            <option value="">{groups ? "Select a group..." : "Loading groups..."}</option>
                            {matching.map((group) => <option key={group._id} value={group._id}>Group {group.groupNumber}</option>)}
                        </select>
                    </FormField>
                    <div><Button variant="primary" type="submit" loading={saving}>{current ? "Move student" : "Assign student"}</Button></div>
                </form>
            )}
        </section>
    );
}

function AccountCard({ student, reload, canEdit }) {
    const confirm = useConfirm();
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    async function updateStatus() {
        const nextStatus = !student.isActive;
        const action = nextStatus ? "Activate" : "Deactivate";
        const confirmed = await confirm({
            title: `${action} ${student.fullName}'s account?`,
            message: nextStatus
                ? "The student will be able to sign in again."
                : "The student will not be able to sign in. Their academic and scheduling history will be kept.",
            confirmLabel: `${action} account`,
            danger: !nextStatus,
        });
        if (!confirmed) return;

        setSaving(true);
        setMessage(null);
        try {
            await axiosClient.patch(`/users/${student._id}/account-status`, { isActive: nextStatus });
            setMessage(null);
            reload();
        } catch (error) {
            setMessage({ tone: "error", text: requestError(error, `We could not ${action.toLowerCase()} this account.`) });
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="card student-card" aria-labelledby="student-account-heading">
            <h2 id="student-account-heading">Account</h2>
            {message && <Alert tone={message.tone}>{message.text}</Alert>}
            <dl className="student-facts">
                <Fact label="Status">{student.isActive ? "Active" : "Inactive"}</Fact>
                {!student.isActive && <Fact label="Deactivated">{formatDateTime(student.deactivatedAt)}</Fact>}
            </dl>
            {canEdit && (
                <div className="student-card-actions">
                    <Button variant={student.isActive ? "danger" : "primary"} loading={saving} onClick={updateStatus}>
                        {student.isActive ? "Deactivate account" : "Activate account"}
                    </Button>
                </div>
            )}
        </section>
    );
}

export default function StudentOverviewSection() {
    const { student, reload, root, search } = useOutletContext();
    const { user } = useAuth();
    const role = user.permissionRole;
    const { schedule, schedulingPreferences: preferences, pendingRequests = [], advisorHistory = [] } = student;
    const isAdvising = student.studentType === "advising";
    const canRecordStanding = (role === "coordinator" || role === "administrator") && isAdvising;
    const allowance = student.creditHourAllowance;
    const bachelor = student.bachelorProjectEligibility;
    const [assigningAdvisor, setAssigningAdvisor] = useState(false);
    const [showingAdvisorHistory, setShowingAdvisorHistory] = useState(false);
    const [advisorResult, setAdvisorResult] = useState(null);
    const [recordingStanding, setRecordingStanding] = useState(false);
    const canAssignAdvisor = role === "coordinator" && isAdvising;
    const currentAssignment = [...advisorHistory].reverse().find((entry) => !entry.unassignedAt && String(entry.advisor?._id) === String(student.advisor?._id));
    const [standingResult, setStandingResult] = useState(null);

    return (
        <div className="student-overview">
            <section className="card student-card" aria-labelledby="student-status-heading">
                <h2 id="student-status-heading">Scheduling status</h2>
                <dl className="student-facts">
                    <Fact label="Workflow"><span className={workflowBadgeClass(student.workflowStatus)}>{workflowLabel(student.workflowStatus)}</span></Fact>
                    <Fact label="Waiting on">{student.blockingStep}</Fact>
                    <Fact label="Last updated">{formatDateTime(student.lastUpdatedAt)}</Fact>
                    {schedule ? <>
                        <Fact label="Term">{formatTerm(schedule.academicTerm)}</Fact>
                        <Fact label="Schedule">{SCHEDULE_STATUS_LABELS[schedule.status] ?? schedule.status} · {schedule.courseCount} {schedule.courseCount === 1 ? "course" : "courses"}</Fact>
                        {schedule.bachelorProject && <Fact label="Bachelor project">{schedule.bachelorProject.season}</Fact>}
                    </> : <Fact label="Schedule">No schedule yet</Fact>}
                    {isAdvising && (
                        <Fact label="Preferences">
                            <Link to={`${root}/preferences${search}`}>{preferences ? `Submitted ${formatDateTime(preferences.submittedAt)}` : "Not submitted"}</Link>
                        </Fact>
                    )}
                    {student.advisingReasons && (
                        <Fact label="Advising reasons">
                            {student.advisingReasons.length > 0
                                ? <span className="student-badges">{student.advisingReasons.map((reason) => <span className="badge badge-accent" key={reason}>{reason}</span>)}</span>
                                : "None"}
                        </Fact>
                    )}
                </dl>
            </section>

            <section className="card student-card" aria-labelledby="student-info-heading">
                <h2 id="student-info-heading">Student information</h2>
                {standingResult && <EmailResultAlert result={standingResult} onDismiss={() => setStandingResult(null)} />}
                <dl className="student-facts">
                    <Fact label="GUC email"><a href={`mailto:${student.email}`}>{student.email}</a></Fact>
                    <Fact label="Student ID">{student.studentId}</Fact>
                    <Fact label="Faculty">{student.faculty}</Fact>
                    <Fact label="Major">{student.major || "Undeclared"}</Fact>
                    <Fact label="Current semester">{student.currentSemester}</Fact>
                    <Fact label="GPA">{student.gpa === null || student.gpa === undefined ? null : Number(student.gpa).toFixed(2)}</Fact>
                    <Fact label="Academic standing"><span className={student.academicStanding === "Probation" ? "badge badge-warning" : ""}>{student.academicStanding}</span></Fact>
                    {isAdvising && <Fact label="Consecutive probation semesters">{student.consecutiveProbationSemesters}</Fact>}
                    <Fact label="Transfer student">{student.isTransfer ? "Yes" : "No"}</Fact>
                    {student.isTransfer && <Fact label="Transfer note">{student.transferNote || "No note recorded"}</Fact>}
                </dl>
                {canRecordStanding && (
                    <div className="student-card-actions">
                        {student.currentSemester >= 10 ? (
                            <p className="muted">Already in semester 10, the last semester tracked - no further standing can be recorded.</p>
                        ) : (
                            <Button variant="outline" onClick={() => { setStandingResult(null); setRecordingStanding(true); }}>
                                Record semester standing
                            </Button>
                        )}
                    </div>
                )}
            </section>

            {isAdvising && (allowance || bachelor) && (
                <section className="card student-card" aria-labelledby="student-eligibility-heading">
                    <h2 id="student-eligibility-heading">Credit-hour allowance &amp; bachelor project</h2>
                    <dl className="student-facts">
                        {allowance && (
                            <>
                                <Fact label="Credit-hour allowance">
                                    {allowance.available
                                        ? `${allowance.standardAllowance} credit hours${allowance.isProbation ? ` (reduced 25% from ${allowance.baseAllowance} for probation)` : ""}`
                                        : allowance.reason}
                                </Fact>
                                <Fact label="Extra-hours increase">
                                    {allowance.available
                                        ? (allowance.canReceiveIncrease
                                            ? "Eligible to request up to 34 total hours"
                                            : "Not eligible (probation students cannot receive extra hours)")
                                        : "Unavailable"}
                                </Fact>
                            </>
                        )}
                        {bachelor && (
                            <>
                                <Fact label="Bachelor project">
                                    <span className={bachelor.eligible ? "badge badge-success" : "badge"}>
                                        {bachelor.eligible ? "Eligible" : "Not eligible"}
                                    </span>
                                </Fact>
                                <Fact label="Eligibility check">{bachelor.summary}</Fact>
                            </>
                        )}
                    </dl>
                    {bachelor && !bachelor.eligible && bachelor.reasons?.length > 1 && (
                        <>
                            <h3>Blocking requirements</h3>
                            <ul className="student-list">
                                {bachelor.reasons.map((reason) => (
                                    <li key={reason}>{reason}</li>
                                ))}
                            </ul>
                        </>
                    )}
                </section>
            )}

            {role === "coordinator" && student.studentType === "normal" && <GroupAssignmentCard student={student} reload={reload} />}

            <section className="card student-card" aria-labelledby="student-requests-heading">
                <h2 id="student-requests-heading">Pending requests</h2>
                {pendingRequests.length === 0 ? <p className="muted">No pending requests.</p> : (
                    <ul className="student-list">
                        {pendingRequests.map((request) => (
                            <li key={request._id}>
                                <div className="student-list-head">
                                    <strong>{request.course ? `${request.course.canonicalCode} · ${request.course.title}` : "Course unavailable"}</strong>
                                    <span className="badge badge-warning">{REQUEST_TYPE_LABELS[request.type] ?? request.type}</span>
                                </div>
                                <span>{request.reason}</span>
                                <small className="muted">Updated {formatDateTime(request.updatedAt || request.createdAt)}</small>
                            </li>
                        ))}
                    </ul>
                )}
                {role === "advisor" && pendingRequests.length > 0 && <div className="student-card-actions"><Link className="btn btn-outline-primary" to="/advisor">Review on dashboard</Link></div>}
            </section>

            <section className="card student-card" aria-labelledby="student-advisor-heading">
                <h2 id="student-advisor-heading">Advisor</h2>
                {advisorResult && <EmailResultAlert result={advisorResult} onDismiss={() => setAdvisorResult(null)} />}
                {student.advisor ? (
                    <div className="student-advisor-current">
                        <strong>{student.advisor.fullName}</strong>
                        <a href={`mailto:${student.advisor.email}`}>{student.advisor.email}</a>
                        {currentAssignment && <small className="muted">Assigned {formatDateTime(currentAssignment.assignedAt)} by {currentAssignment.assignedBy?.fullName || "staff"}</small>}
                    </div>
                ) : <p className="muted">No advisor is assigned.</p>}
                {(canAssignAdvisor || advisorHistory.length > 0) && (
                    <div className="student-card-actions student-advisor-actions">
                        {canAssignAdvisor && <Button variant="outline" onClick={() => { setAdvisorResult(null); setAssigningAdvisor(true); }}>{student.advisor ? "Change advisor" : "Assign advisor"}</Button>}
                        {advisorHistory.length > 0 && <Button variant="tertiary" icon={History} onClick={() => setShowingAdvisorHistory(true)}>View advisor history</Button>}
                    </div>
                )}
            </section>

            {showingAdvisorHistory && (
                <Dialog open onClose={() => setShowingAdvisorHistory(false)} title={`Advisor history for ${student.fullName}`} footer={<Button onClick={() => setShowingAdvisorHistory(false)}>Close</Button>}>
                    <ol className="student-list student-advisor-history">
                        {[...advisorHistory].reverse().map((entry, index) => (
                            <li key={`${entry.advisor?._id || index}-${entry.assignedAt}`}>
                                <strong>{entry.advisor?.fullName || "Advisor"}{!entry.unassignedAt && <span className="badge badge-success">Current</span>}</strong>
                                <small className="muted">Assigned {formatDateTime(entry.assignedAt)} by {entry.assignedBy?.fullName || "staff"}</small>
                                {entry.unassignedAt && <small className="muted">Unassigned {formatDateTime(entry.unassignedAt)}</small>}
                            </li>
                        ))}
                    </ol>
                </Dialog>
            )}

            {role !== "advisor" && <AccountCard student={student} reload={reload} canEdit={role === "administrator"} />}

            {assigningAdvisor && (
                <AssignAdvisorDialog
                    student={{ ...student, advisorHistory }}
                    onClose={() => setAssigningAdvisor(false)}
                    onAssigned={(_, result) => {
                        setAssigningAdvisor(false);
                        setAdvisorResult(result);
                        reload();
                    }}
                />
            )}

            {recordingStanding && (
                <RecordSemesterStandingDialog
                    student={student}
                    onClose={() => setRecordingStanding(false)}
                    onRecorded={(_, result) => {
                        setRecordingStanding(false);
                        setStandingResult(result);
                        reload();
                    }}
                />
            )}
        </div>
    );
}
