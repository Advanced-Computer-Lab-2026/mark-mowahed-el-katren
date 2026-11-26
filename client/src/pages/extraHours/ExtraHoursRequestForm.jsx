import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Alert, Button, FormField, LoadingState, PageHeader, useConfirm } from "../../components/ui";
import FormActions from "../../components/patterns/FormActions.jsx";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import axiosClient from "../../api/axiosClient.js";
import { SCHEDULE_STATUS_LABELS } from "../students/studentsShared.js";
import { ExtraHoursQuote, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

export default function ExtraHoursRequestForm({ workspace = null }) {
    const [params] = useSearchParams();
    const [studentId, setStudentId] = useState(workspace?.student._id || params.get("studentId") || "");
    const [academicTermId, setAcademicTermId] = useState(params.get("academicTermId") || "");
    const navigate = useNavigate();
    const location = useLocation();
    const confirm = useConfirm();
    const base = workspace ? `${workspace.root}/extra-hours` : "/advisor/extra-hours";
    const back = base + (workspace?.search || location.state?.fromSearch || "");
    const onClose = () => navigate(back);
    const [options, setOptions] = useState(null);
    const [selected, setSelected] = useState({});
    const [reason, setReason] = useState("");
    const [preview, setPreview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [reload, setReload] = useState(0);
    const formId = useId();
    const inFlight = useRef(false);
    const dirty = Boolean(reason.trim() || Object.keys(selected).length);
    useUnsavedChanges(dirty && !busy);
    async function leave(callback) {
        if (!dirty || await confirm({ title: "Discard this request?", message: "Your unsaved course selections and reason will be lost.", confirmLabel: "Discard changes", danger: true })) callback();
    }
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
        if (inFlight.current || busy || !options?.canRequest) return;
        const errors = {};
        if (!studentId) errors.student = "Select a student.";
        if (!options?.selectedTerm) errors.term = "Select an academic term.";
        if (!reason.trim()) errors.reason = "Explain why extra hours are needed.";
        for (const [offeringId, value] of Object.entries(selected)) {
            const hours = Number(value);
            if (!Number.isInteger(hours) || hours < 1) errors[offeringId] = "Enter a positive whole number.";
        }
        setFieldErrors(errors);
        if (Object.keys(errors).length) { requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus()); return; }
        const view = viewKey;
        if (!reason.trim() || !Object.keys(selected).length) { setError("Select a course and enter a reason."); return; }
        inFlight.current = true;
        setBusy("preview"); setError(""); setPreview(null);
        try {
            const { data } = await axiosClient.post("/extra-hours/requests/preview", payload());
            if (currentView.current === view) {
                setPreview(data);
                // The preview button is replaced, so keep the keyboard on the review instead of the page's start.
                requestAnimationFrame(() => document.getElementById(`${formId}-review`)?.focus());
            }
        } catch (failure) {
            if (currentView.current === view) setError(failure.response?.data?.message || "Could not preview the request.");
        } finally { inFlight.current = false; if (currentView.current === view) setBusy(""); }
    }
    async function submitRequest() {
        if (!preview || inFlight.current || busy) return;
        const view = viewKey;
        inFlight.current = true;
        setBusy("submit"); setError("");
        try {
            const { data } = await axiosClient.post("/extra-hours/requests", { ...payload(), quoteFingerprint: preview.quoteFingerprint });
            if (currentView.current === view) { navigate(`${base}/${data.request.id}${workspace?.search || ""}`, {
                state: { notice: data.message + (data.notificationWarning ? " Some notifications could not be delivered." : "") },
            }); }
        } catch (failure) {
            if (currentView.current === view) { setError(failure.response?.data?.message || "Could not submit the request."); setPreview(null); }
        } finally { inFlight.current = false; if (currentView.current === view) setBusy(""); }
    }

    const isBachelor = Boolean(options?.bachelorProject);
    const selectedOfferings = options?.offerings.filter((item) => Object.hasOwn(selected, item.offeringId)) || [];
    const projected = (options?.currentSelectedHours || 0) + selectedOfferings.reduce((sum, item) => sum + item.courseCreditHours, 0);
    const usable = isBachelor ? (options?.existingActiveExtraHours || 0) : ((options?.allowance?.standardAllowance || 0) + (options?.existingActiveExtraHours || 0));
    const needed = Math.max(0, projected - usable);
    const allocated = Object.values(selected).reduce((sum, value) => sum + (Number(value) || 0), 0);
    const totalBachelorCount = (options?.bachelorProject?.totalUsed || 0) + selectedOfferings.length;
    const coreBachelorCount = (options?.bachelorProject?.coreUsed || 0) + selectedOfferings.filter((item) => item.bachelorCategory === "core").length;
    const humanityBachelorCount = (options?.bachelorProject?.humanitiesUsed || 0) + selectedOfferings.filter((item) => item.bachelorCategory === "humanity").length;
    const bachelorCapMessage = !isBachelor ? ""
        : coreBachelorCount > 2 ? "At most 2 core courses may be taken with the bachelor project."
        : humanityBachelorCount > 2 ? "At most 2 humanities courses may be taken with the bachelor project."
        : totalBachelorCount > 4 ? "At most 4 courses may be taken with the bachelor project."
        : "";
    const allocationMessage = projected > 34 ? "The projected schedule exceeds the 34-hour maximum. Remove a course."
        : bachelorCapMessage ? bachelorCapMessage
        : selectedOfferings.length === 0 ? "Select at least one eligible course."
        : needed === 0 ? "These courses fit the available allowance. Add them through the normal draft workflow."
        : allocated !== needed ? `Allocate exactly ${needed} extra hours across the selected courses.`
        : !reason.trim() ? "Enter a reason before previewing your request." : "Ready to check eligibility and calculate the charge.";
    const validAllocation = selectedOfferings.length > 0 && !bachelorCapMessage && allocated === needed && needed > 0 && projected <= 34 && Boolean(reason.trim());

    return <section className="extra-hours-page">{workspace ? <header className="ui-page-header"><Link className="ui-page-back" to={back}><ArrowLeft size={16} aria-hidden="true" /> Back to requests</Link><h2>Request extra hours</h2></header> : <PageHeader title="Request extra hours" back={{ to: back, label: "Back to requests" }} />}
<div className="eh-dialog-content">
        <ol className="eh-steps" aria-label="Request progress"><li className={!preview ? "is-current" : ""}>1. Student & courses</li><li className={preview ? "is-current" : ""}>2. Review & submit</li></ol>
        {error && <Alert tone="error" action={!options && <Button onClick={() => setReload((value) => value + 1)}>Try again</Button>}>{error}</Alert>}
        {!preview && <form id={formId} noValidate onSubmit={previewRequest} className="eh-dialog-content">
            <fieldset disabled={loading || Boolean(busy)} className="extra-hours-fieldset">
                <legend>Student and term</legend>
                <div className="eh-form-grid">
                    {/* From a student's record the student is fixed, and may be anyone's advisee (Req 83). */}
                    {workspace ? <FormField label="Student"><input readOnly value={[workspace.student.studentId, workspace.student.fullName].filter(Boolean).join(" · ")} /></FormField>
                        : <FormField label="Student" required description="Your assigned students. To request for another advising student, start from their record." error={fieldErrors.student}><select value={studentId} onChange={(event) => { const value = event.target.value; leave(() => { setStudentId(value); setAcademicTermId(""); setReason(""); setFieldErrors({}); }); }}>
                        <option value="">Select a student</option>
                        {options?.students.map((student) => <option key={student.id} value={student.id}>{student.studentId} · {student.fullName}</option>)}
                    </select></FormField>}
                    <FormField label="Academic term" required error={fieldErrors.term}><select value={options?.selectedTerm?.id || ""} disabled={!studentId || !options?.terms.length} onChange={(event) => { const value = event.target.value; leave(() => { setAcademicTermId(value); setReason(""); setFieldErrors({}); }); }}>
                        <option value="">Select a term</option>
                        {options?.terms.map((term) => <option key={term.id} value={term.id}>{term.season} {term.academicYear} · {SCHEDULE_STATUS_LABELS[term.status] ?? term.status}</option>)}
                    </select></FormField>
                </div>
            </fieldset>
            {loading && <LoadingState label="Loading students and eligible courses..." />}
            {!loading && options && !options.canRequest && <Alert tone="warning">{options.blockingReason}
                {options.unresolvedRequestId && <> <Link to={`${base}/${options.unresolvedRequestId}${workspace?.search || ""}`}>Open existing request</Link></>}
            </Alert>}
            {options?.canRequest && <fieldset disabled={Boolean(busy)} className="extra-hours-fieldset">
                <legend>Courses and requested extra hours</legend>
                {isBachelor && <Alert tone="info">Bachelor project ({options.bachelorProject.season}) active: up to 2 core and 2 humanities courses (max 4 total; currently {options.bachelorProject.coreUsed}/2 core, {options.bachelorProject.humanitiesUsed}/2 humanities) count as extra hours.</Alert>}
                <div className="eh-hour-strip">
                    {isBachelor ? <span>Course allowance <strong>0h (Bachelor project)</strong></span> : <span>Standard <strong>{options.allowance.standardAllowance}h</strong></span>}
                    <span>Already active <strong>+{options.existingActiveExtraHours}h</strong></span>
                    <span>Draft <strong>{options.currentSelectedHours}h</strong></span>
                </div>
                <p className="muted">Choose courses outside the draft. Allocate only the hours above your available allowance; each extra hour uses the shown course rate.</p>
                <div className="extra-hours-table-wrap"><table className="table">
                    <thead><tr><th scope="col">Select course</th><th scope="col">Full hours</th><th scope="col">Rate / extra hour</th><th scope="col">Requested extra hours</th></tr></thead>
                    <tbody>{options.offerings.map((course) => {
                        const checked = Object.hasOwn(selected, course.offeringId);
                        return <tr key={course.offeringId}>
                            <td><label className="extra-hours-course-check"><input type="checkbox" checked={checked} onChange={(event) => editSelection(course.offeringId,
                                event.target.checked ? String(Math.min(course.courseCreditHours, Math.max(1, options.currentSelectedHours + course.courseCreditHours - usable))) : null)} />
                                <span><strong>{course.courseCode}</strong><br />{course.courseName}<span className="eh-cell-meta">{course.isRepeated ? "Repeated" : "New"}</span></span></label></td>
                            <td>{course.courseCreditHours}</td><td>{money(course.ratePerHour)}</td>
                            <td><FormField label={`Extra hours for ${course.courseCode}`} error={fieldErrors[course.offeringId]}><input type="number" min="1" max={Math.min(34, course.courseCreditHours)} step="1" required={checked} disabled={!checked} value={selected[course.offeringId] ?? ""} onChange={(event) => editSelection(course.offeringId, event.target.value)} /></FormField></td>
                        </tr>;
                    })}</tbody>
                </table></div>
                <div className="eh-hour-strip" aria-live="polite"><span>Projected <strong>{projected} / 34h</strong></span><span>Extra needed <strong>{needed}h</strong></span><span>Allocated <strong>{allocated}h</strong></span></div>
                <FormField label="Reason" required error={fieldErrors.reason}><textarea maxLength={1000} rows={3} value={reason} onChange={(event) => { setReason(event.target.value); setPreview(null); setFieldErrors((old) => ({ ...old, reason: event.target.value.trim() ? "" : "Explain why extra hours are needed." })); }} /></FormField>
                <p id="allocation-hint" className={selectedOfferings.length && !validAllocation ? "field-error" : "muted"} role="status">{allocationMessage}</p>
            </fieldset>}
        </form>}
        {preview && <section className="eh-dialog-content" aria-label="Server-calculated preview">
            <h3 id={`${formId}-review`} tabIndex={-1}>Review and submit</h3><ExtraHoursQuote quote={preview.quote} compact />
            <div className="eh-reason"><strong>Reason</strong><p className="extra-hours-note">{reason}</p></div>
            <p>Submitting requests approval only. Hours and courses remain inactive until the approved request is settled.</p>
        </section>}
    </div>
    <FormActions error={error}>
            <Button className="btn" type="button" disabled={Boolean(busy)} onClick={() => leave(onClose)}>Cancel</Button>
            {preview ? <><Button className="btn" type="button" disabled={Boolean(busy)} onClick={() => setPreview(null)}>Back to edit</Button><Button type="button" variant="primary" loading={busy === "submit"} onClick={submitRequest}>{busy === "submit" ? "Submitting…" : "Submit request"}</Button></>
                : <Button variant="primary" loading={busy === "preview"} form={formId} type="submit" disabled={loading || !options?.canRequest || !validAllocation}>Preview eligibility and price</Button>}
        </FormActions>
    </section>;
}
