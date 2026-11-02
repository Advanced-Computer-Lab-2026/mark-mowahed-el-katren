import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Dialog from "../components/Dialog.jsx";
import useUnsavedChanges from "../components/useUnsavedChanges.jsx";
import axiosClient from "../api/axiosClient.js";
import { ExtraHoursQuote, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

export default function ExtraHoursRequestForm({ onClose }) {
    const [params] = useSearchParams();
    const [studentId, setStudentId] = useState(params.get("studentId") || "");
    const [academicTermId, setAcademicTermId] = useState(params.get("academicTermId") || "");
    const navigate = useNavigate();
    const [options, setOptions] = useState(null);
    const [selected, setSelected] = useState({});
    const [reason, setReason] = useState("");
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [reload, setReload] = useState(0);
    const formId = useId();
    const guard = useUnsavedChanges(Boolean(reason.trim() || Object.keys(selected).length), Boolean(busy));
    const viewKey = `${studentId}:${academicTermId}`;
    const currentView = useRef(viewKey);
    currentView.current = viewKey;

    useEffect(() => {
        currentView.current = viewKey;
        let cancelled = false;
        setLoading(true); setOptions(null); setPreview(null); setSelected({}); setError(""); setBusy("");
        axiosClient.get("/extra-hours/options", { params: { ...(studentId && { studentId }), ...(academicTermId && { academicTermId }) } })
            .then(({ data }) => { if (!cancelled) setOptions(data); })
            .catch((failure) => { if (!cancelled) setError(failure.response?.data?.message || "Could not load request options."); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; if (currentView.current === viewKey) currentView.current = null; };
    }, [studentId, academicTermId, reload, viewKey]);

    function editSelection(offeringId, value) {
        setSelected((previous) => {
            const next = { ...previous };
            if (value === null) delete next[offeringId]; else next[offeringId] = value;
            return next;
        });
        setPreview(null); setError("");
    }
    function payload() {
        return { studentId, academicTermId: options.selectedTerm.id, reason,
            requestedItems: Object.entries(selected).map(([offeringId, hours]) => ({ offeringId, requestedExtraHours: Number(hours) })) };
    }
    async function previewRequest(event) {
        event.preventDefault();
        if (busy || !options?.canRequest) return;
        const view = viewKey;
        setBusy("preview"); setError(""); setPreview(null);
        try {
            const { data } = await axiosClient.post("/extra-hours/requests/preview", payload());
            if (currentView.current === view) setPreview(data);
        } catch (failure) {
            if (currentView.current === view) setError(failure.response?.data?.message || "Could not preview the request.");
        } finally { if (currentView.current === view) setBusy(""); }
    }
    async function submitRequest() {
        if (!preview || busy) return;
        const view = viewKey;
        setBusy("submit"); setError("");
        try {
            const { data } = await axiosClient.post("/extra-hours/requests", { ...payload(), quoteFingerprint: preview.quoteFingerprint });
            if (currentView.current === view) { guard.markSaved(); navigate(`/advisor/extra-hours/${data.request.id}`, {
                state: { message: data.message + (data.notificationWarning ? " Some notifications could not be delivered." : "") },
            }); }
        } catch (failure) {
            if (currentView.current === view) { setError(failure.response?.data?.message || "Could not submit the request."); setPreview(null); }
        } finally { if (currentView.current === view) setBusy(""); }
    }

    const selectedOfferings = options?.offerings.filter((item) => Object.hasOwn(selected, item.offeringId)) || [];
    const projected = (options?.currentSelectedHours || 0) + selectedOfferings.reduce((sum, item) => sum + item.courseCreditHours, 0);
    const usable = (options?.allowance?.standardAllowance || 0) + (options?.existingActiveExtraHours || 0);
    const needed = Math.max(0, projected - usable);
    const allocated = Object.values(selected).reduce((sum, value) => sum + (Number(value) || 0), 0);
    const allocationMessage = projected > 34 ? "The projected schedule exceeds the 34-hour maximum. Remove a course."
        : selectedOfferings.length === 0 ? "Select at least one eligible course."
        : needed === 0 ? "These courses fit the available allowance. Add them through the normal draft workflow."
        : allocated !== needed ? `Allocate exactly ${needed} extra hours across the selected courses.`
        : !reason.trim() ? "Enter a reason before previewing your request." : "Ready to check eligibility and calculate the charge.";
    const validAllocation = selectedOfferings.length > 0 && allocated === needed && needed > 0 && projected <= 34 && Boolean(reason.trim());

    return <><Dialog open wide title="Request extra hours" description="Select courses, check the charge, then send to the coordinator." busy={Boolean(busy)} onClose={() => guard.requestLeave(onClose)}
        footer={<>
            <button className="btn" type="button" disabled={Boolean(busy)} onClick={() => guard.requestLeave(onClose)}>Cancel</button>
            {preview ? <><button className="btn" type="button" disabled={Boolean(busy)} onClick={() => setPreview(null)}>Back to edit</button><button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={submitRequest}>{busy === "submit" ? "Submitting…" : "Submit request"}</button></>
                : <button className="btn btn-primary" form={formId} type="submit" disabled={loading || Boolean(busy) || !options?.canRequest || !validAllocation}>{busy === "preview" ? "Calculating…" : "Preview eligibility and price"}</button>}
        </>}><div className="eh-dialog-content">
        <ol className="eh-steps" aria-label="Request progress"><li className={!preview ? "is-current" : ""}>1. Student & courses</li><li className={preview ? "is-current" : ""}>2. Review & submit</li></ol>
        {error && <div className="extra-hours-message extra-hours-error" role="alert">{error} {!options && <button type="button" className="btn" onClick={() => setReload((value) => value + 1)}>Retry</button>}</div>}
        {!preview && <form id={formId} onSubmit={previewRequest} className="eh-dialog-content">
            <fieldset disabled={loading || Boolean(busy)} className="extra-hours-fieldset">
                <legend>Student and term</legend>
                <div className="eh-form-grid">
                    <label>Assigned student<select value={studentId} onChange={(event) => { const value = event.target.value; guard.requestLeave(() => { setStudentId(value); setAcademicTermId(""); setReason(""); }); }}>
                        <option value="">Select a student</option>
                        {options?.students.map((student) => <option key={student.id} value={student.id}>{student.studentId} · {student.fullName}</option>)}
                    </select></label>
                    <label>Academic term<select value={options?.selectedTerm?.id || ""} disabled={!studentId || !options?.terms.length} onChange={(event) => { const value = event.target.value; guard.requestLeave(() => { setAcademicTermId(value); setReason(""); }); }}>
                        <option value="">Select a term</option>
                        {options?.terms.map((term) => <option key={term.id} value={term.id}>{term.season} {term.academicYear} · {term.status.replaceAll("_", " ")}</option>)}
                    </select></label>
                </div>
            </fieldset>
            {loading && <p role="status">Loading students and eligible courses…</p>}
            {!loading && options && !options.canRequest && <div className="extra-hours-message" role="status">{options.blockingReason}
                {options.unresolvedRequestId && <> <Link to={`/advisor/extra-hours/${options.unresolvedRequestId}`}>Open existing request</Link></>}
            </div>}
            {options?.canRequest && <fieldset disabled={Boolean(busy)} className="extra-hours-fieldset">
                <legend>Courses and requested extra hours</legend>
                <div className="eh-hour-strip"><span>Standard <strong>{options.allowance.standardAllowance}h</strong></span><span>Already active <strong>+{options.existingActiveExtraHours}h</strong></span><span>Draft <strong>{options.currentSelectedHours}h</strong></span></div>
                <p className="muted">Choose courses outside the draft. Allocate only the hours above your available allowance; each extra hour uses the shown course rate.</p>
                <div className="extra-hours-table-wrap"><table className="table">
                    <thead><tr><th scope="col">Select course</th><th scope="col">Full hours</th><th scope="col">Rate / extra hour</th><th scope="col">Requested extra hours</th></tr></thead>
                    <tbody>{options.offerings.map((course) => {
                        const checked = Object.hasOwn(selected, course.offeringId);
                        return <tr key={course.offeringId}>
                            <td><label className="extra-hours-course-check"><input type="checkbox" checked={checked} onChange={(event) => editSelection(course.offeringId,
                                event.target.checked ? String(Math.min(course.courseCreditHours, Math.max(1, options.currentSelectedHours + course.courseCreditHours - usable))) : null)} />
                                <span><strong>{course.courseCode}</strong><br />{course.courseName}<br /><span className="muted">{course.isRepeated ? "Repeated" : "New"}</span></span></label></td>
                            <td>{course.courseCreditHours}</td><td>{money(course.ratePerHour)}</td>
                            <td><input aria-label={`Extra hours for ${course.courseCode}`} type="number" min="1" max={Math.min(34, course.courseCreditHours)} step="1" required={checked} disabled={!checked} value={selected[course.offeringId] ?? ""} onChange={(event) => editSelection(course.offeringId, event.target.value)} /></td>
                        </tr>;
                    })}</tbody>
                </table></div>
                <div className="eh-hour-strip" aria-live="polite"><span>Projected <strong>{projected} / 34h</strong></span><span>Extra needed <strong>{needed}h</strong></span><span>Allocated <strong>{allocated}h</strong></span></div>
                <label>Reason<textarea required maxLength={1000} rows={3} value={reason} onChange={(event) => { setReason(event.target.value); setPreview(null); }} /></label>
                <p id="allocation-hint" className={selectedOfferings.length && !validAllocation ? "field-error" : "muted"} role="status">{allocationMessage}</p>
            </fieldset>}
        </form>}
        {preview && <section className="eh-dialog-content" aria-label="Server-calculated preview">
            <h3>Review and submit</h3><ExtraHoursQuote quote={preview.quote} compact />
            <div className="eh-reason"><strong>Reason</strong><p className="extra-hours-note">{reason}</p></div>
            <p>Submitting requests approval only. Hours and courses remain inactive until the approved request is settled.</p>
        </section>}
    </div></Dialog>{guard.discardDialog}</>;
}
