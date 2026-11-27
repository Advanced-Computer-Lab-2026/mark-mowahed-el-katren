import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Clock, CheckCircle2, XCircle, MinusCircle, AlertTriangle } from "lucide-react";
import axiosClient from "../api/axiosClient.js";
import { Alert, Button, ErrorState, FormField, LoadingState, PageHeader, recordTitle, useConfirm } from "../components/ui";
import "./SlotChangeDetailPage.css";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const STATUS_CONFIG = {
    pending:   { label: "Pending",   badgeClass: "badge badge-warning",  Icon: Clock },
    approved:  { label: "Approved",  badgeClass: "badge badge-success",  Icon: CheckCircle2 },
    rejected:  { label: "Rejected",  badgeClass: "badge badge-danger",   Icon: XCircle },
    withdrawn: { label: "Withdrawn", badgeClass: "badge",                Icon: MinusCircle },
};

const SLOT_TYPE_LABELS = {
    lecture: "Lecture",
    tutorial: "Tutorial",
    lab: "Lab",
};

export default function SlotChangeDetailPage() {
    const { id } = useParams();
    const confirm = useConfirm();
    const [request, setRequest] = useState(null);
    const [alternatives, setAlternatives] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Req 48 action state
    const [selectedSlotId, setSelectedSlotId] = useState("");
    const [responseNote, setResponseNote] = useState("");
    const [resolving, setResolving] = useState(""); // "approve" | "reject" while saving
    const [actionMessage, setActionMessage] = useState("");
    const [actionError, setActionError] = useState("");

    useEffect(() => {
        let cancelled = false;
        async function load() {
            setLoading(true);
            setError("");
            try {
                const [detailRes, altRes] = await Promise.all([
                    axiosClient.get(`/overrides/${id}/detail`),
                    axiosClient.get(`/overrides/${id}/alternatives`),
                ]);
                if (!cancelled) {
                    setRequest(detailRes.data.override);
                    setAlternatives(altRes.data);
                }
            } catch (requestError) {
                if (!cancelled) setError(requestError.response?.data?.message || "Could not load request details.");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }
        load();
        return () => { cancelled = true; };
    }, [id]);

    async function handleResolve(action) {
        if (resolving) return;
        if (action === "reject") {
            const confirmed = await confirm({
                title: `Reject ${request?.student?.fullName ?? "this student"}'s slot change?`,
                message: "Their current session stays as it is, and they are notified with your note. This decision can't be changed afterwards.",
                confirmLabel: "Reject request",
                danger: true,
            });
            if (!confirmed) return;
        }
        setResolving(action);
        setActionMessage("");
        setActionError("");
        try {
            const body = { action, responseNote: responseNote.trim() || undefined };
            if (action === "approve") {
                if (!selectedSlotId) {
                    setActionError("Select a replacement slot before approving.");
                    setResolving("");
                    return;
                }
                body.replacementSlotId = selectedSlotId;
            }
            const { data } = await axiosClient.put(`/overrides/${id}/resolve`, body);
            setActionMessage(data.message);
            // Reload detail
            const detailRes = await axiosClient.get(`/overrides/${id}/detail`);
            setRequest(detailRes.data.override);
        } catch (requestError) {
            setActionError(requestError.response?.data?.message || "We could not save this decision. Reload the page to see whether it was recorded before trying again.");
        } finally {
            setResolving("");
        }
    }

    // Back returns to the filtered list it was opened from, when there was one.
    const { state: navState } = useLocation();
    const fromList = typeof navState?.from === "string" && navState.from.startsWith("/staff/slot-changes") ? navState.from : "/staff/slot-changes";
    const backLink = { to: fromList, label: "Back to slot-change requests" };
    const config = request ? (STATUS_CONFIG[request.status] || STATUS_CONFIG.pending) : STATUS_CONFIG.pending;
    const StatusIcon = config.Icon;
    const student = request?.student;
    const isPending = request?.status === "pending";

    return (
        <section className="scd-page">
            {/* Shared header, states and messages (2026-11-27), like every other record page. */}
            <PageHeader
                title={request ? `Slot change · ${student?.fullName ?? "Student unavailable"}` : recordTitle("Slot-change request", error)}
                description={request ? [student?.studentId, student?.email, student?.major || "Major undeclared"].filter(Boolean).join(" · ") : undefined}
                back={backLink}
                actions={request && <>
                    <span className={config.badgeClass}><StatusIcon size={14} aria-hidden="true" /> {config.label}</span>
                    <span className="badge">{SLOT_TYPE_LABELS[request.slotType] ?? request.slotType}</span>
                </>}
            />

            {loading ? <LoadingState label="Loading request details..." /> : !request ? (error && <ErrorState message={error} />) : (
                <>
                    {error && <Alert tone="error">{error}</Alert>}
                    {actionMessage && <Alert tone="success">{actionMessage}</Alert>}
                    {actionError && <Alert tone="error">{actionError}</Alert>}

                    <div className="scd-grid">
                        {/* Student info */}
                        <section className="card scd-section">
                            <h2>Student</h2>
                            <dl className="scd-facts">
                                <dt>Name</dt><dd>{student?.fullName ?? "—"}</dd>
                                <dt>Student ID</dt><dd className="mono">{student?.studentId ?? "—"}</dd>
                                <dt>Email</dt><dd>{student?.email ?? "—"}</dd>
                                <dt>Major</dt><dd>{student?.major || "Undeclared"}</dd>
                                <dt>Semester</dt><dd>{student?.currentSemester ?? "—"}</dd>
                                <dt>GPA</dt><dd>{student?.gpa ?? "—"}</dd>
                                <dt>Standing</dt><dd>{student?.academicStanding ?? "—"}</dd>
                            </dl>
                        </section>

                        {/* Request info */}
                        <section className="card scd-section">
                            <h2>Request details</h2>
                            <dl className="scd-facts">
                                <dt>Component</dt><dd>{SLOT_TYPE_LABELS[request.slotType] ?? request.slotType}</dd>
                                <dt>Course</dt><dd>{request.course ? `${request.course.canonicalCode} · ${request.course.title}` : "—"}</dd>
                                {request.course?.creditHours != null && (<><dt>Credit hours</dt><dd>{request.course.creditHours}</dd></>)}
                                <dt>Term</dt><dd>{request.academicTerm ? `${request.academicTerm.season} ${request.academicTerm.academicYear}` : "—"}</dd>
                                {request.preferenceNote && (<><dt>Preference</dt><dd>{request.preferenceNote}</dd></>)}
                                <dt>Submitted</dt><dd>{dateTime.format(new Date(request.createdAt))}</dd>
                            </dl>
                        </section>

                        {/* Current slot */}
                        {request.currentSlot && (
                            <section className="card scd-section">
                                <h2>Current slot</h2>
                                <dl className="scd-facts">
                                    <dt>Type</dt><dd>{request.currentSlot.type}</dd>
                                    <dt>Group</dt><dd>{request.currentSlot.groupNumber}</dd>
                                    <dt>Day / Time</dt><dd>{request.currentSlot.day} {request.currentSlot.startTime}–{request.currentSlot.endTime}</dd>
                                    <dt>Room</dt><dd>{request.currentSlot.room}</dd>
                                    <dt>Capacity</dt><dd>{request.currentSlot.assignedCount} / {request.currentSlot.maxCapacity} ({request.currentSlot.remainingCapacity} remaining)</dd>
                                </dl>
                            </section>
                        )}

                        {/* Replacement slot (if approved) */}
                        {request.replacementSlot && (
                            <section className="card scd-section">
                                <h2>Replacement slot</h2>
                                <dl className="scd-facts">
                                    <dt>Type</dt><dd>{request.replacementSlot.type}</dd>
                                    <dt>Group</dt><dd>{request.replacementSlot.groupNumber}</dd>
                                    <dt>Day / Time</dt><dd>{request.replacementSlot.day} {request.replacementSlot.startTime}–{request.replacementSlot.endTime}</dd>
                                    <dt>Room</dt><dd>{request.replacementSlot.room}</dd>
                                    <dt>Capacity</dt><dd>{request.replacementSlot.assignedCount} / {request.replacementSlot.maxCapacity} ({request.replacementSlot.remainingCapacity} remaining)</dd>
                                </dl>
                            </section>
                        )}

                        {/* Req 47: Slot alternatives comparison */}
                        {alternatives && alternatives.alternatives && (
                            <section className="card scd-section scd-wide">
                                <h2>Alternative slots</h2>
                                {alternatives.alternatives.length === 0 ? (
                                    <p className="scd-muted">No alternative slots of the same type are available on this offering.</p>
                                ) : (
                                    <div className="scd-alt-table-wrap">
                                        <table className="table scd-alt-table">
                                            <thead>
                                                <tr>
                                                    {isPending && <th></th>}
                                                    <th>Group</th>
                                                    <th>Day / Time</th>
                                                    <th>Room</th>
                                                    <th>Seats</th>
                                                    <th>Clashes</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {alternatives.alternatives.map((alt) => (
                                                    <tr key={alt._id} className={`${alt.remainingCapacity <= 0 ? "scd-alt-full" : ""} ${selectedSlotId === alt._id ? "scd-alt-selected" : ""}`}>
                                                        {isPending && (
                                                            <td>
                                                                <input
                                                                    type="radio"
                                                                    name="replacementSlot"
                                                                    value={alt._id}
                                                                    checked={selectedSlotId === alt._id}
                                                                    onChange={() => setSelectedSlotId(alt._id)}
                                                                    disabled={alt.remainingCapacity <= 0 || resolving}
                                                                />
                                                            </td>
                                                        )}
                                                        <td>{alt.groupNumber}</td>
                                                        <td>{alt.day} {alt.startTime}–{alt.endTime}</td>
                                                        <td>{alt.room}</td>
                                                        <td>
                                                            <span className={alt.remainingCapacity <= 0 ? "scd-seats-full" : alt.remainingCapacity <= 3 ? "scd-seats-low" : ""}>
                                                                {alt.remainingCapacity} / {alt.maxCapacity}
                                                            </span>
                                                        </td>
                                                        <td>
                                                            {alt.clashes && alt.clashes.length > 0 ? (
                                                                <ul className="scd-clash-list">
                                                                    {alt.clashes.map((clash, i) => (
                                                                        <li key={i} className="scd-clash">
                                                                            <AlertTriangle size={14} />
                                                                            <span>{clash.courseCode} {clash.type} · {clash.day} {clash.startTime}–{clash.endTime}</span>
                                                                        </li>
                                                                    ))}
                                                                </ul>
                                                            ) : (
                                                                <span className="scd-no-clash">None</span>
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </section>
                        )}

                        {/* Student's current timetable slots */}
                        {alternatives && alternatives.studentSlots && alternatives.studentSlots.length > 0 && (
                            <section className="card scd-section scd-wide">
                                <h2>Student's current timetable</h2>
                                <div className="scd-alt-table-wrap">
                                    <table className="table scd-alt-table">
                                        <thead>
                                            <tr>
                                                <th>Course</th>
                                                <th>Type</th>
                                                <th>Group</th>
                                                <th>Day / Time</th>
                                                <th>Room</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {alternatives.studentSlots.map((slot) => (
                                                <tr key={slot._id}>
                                                    <td>{slot.courseCode ?? "—"}</td>
                                                    <td>{slot.type}</td>
                                                    <td>{slot.groupNumber}</td>
                                                    <td>{slot.day} {slot.startTime}–{slot.endTime}</td>
                                                    <td>{slot.room}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        )}

                        {/* Req 48: Resolve action panel */}
                        <section className="card scd-section scd-wide">
                            <h2>Resolution</h2>
                            {isPending ? (
                                <div className="scd-resolve-panel">
                                    <FormField label="Response note (optional)" description="The student sees this with the decision.">
                                        <textarea rows={3} maxLength={1000} value={responseNote} onChange={(e) => setResponseNote(e.target.value)} disabled={resolving} />
                                    </FormField>
                                    <div className="scd-resolve-actions">
                                        <Button variant="outline-danger" icon={XCircle} loading={resolving === "reject"} disabled={Boolean(resolving)} onClick={() => handleResolve("reject")}>Reject</Button>
                                        <Button variant="primary" icon={CheckCircle2} loading={resolving === "approve"} disabled={Boolean(resolving) || !selectedSlotId} onClick={() => handleResolve("approve")}>Approve with selected slot</Button>
                                    </div>
                                    {!selectedSlotId && <p className="field-hint">Choose a replacement session above to approve. Rejecting needs no session.</p>}
                                </div>
                            ) : request.status === "withdrawn" ? (
                                <p className="scd-muted">This request was withdrawn by the student.</p>
                            ) : (
                                <dl className="scd-facts">
                                    <dt>Decision</dt><dd><span className={config.badgeClass}><StatusIcon size={14} /> {config.label}</span></dd>
                                    {request.responseNote && (<><dt>Note</dt><dd>{request.responseNote}</dd></>)}
                                    {request.resolvedBy && (<><dt>Resolved by</dt><dd>{request.resolvedBy.fullName} ({request.resolvedBy.email})</dd></>)}
                                    {request.resolvedAt && (<><dt>Resolved at</dt><dd>{dateTime.format(new Date(request.resolvedAt))}</dd></>)}
                                </dl>
                            )}
                        </section>

                        {/* Advisor */}
                        {request.advisor && (
                            <section className="card scd-section scd-wide">
                                <h2>Assigned advisor</h2>
                                <dl className="scd-facts">
                                    <dt>Name</dt><dd>{request.advisor.fullName}</dd>
                                    <dt>Email</dt><dd>{request.advisor.email}</dd>
                                </dl>
                            </section>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}
