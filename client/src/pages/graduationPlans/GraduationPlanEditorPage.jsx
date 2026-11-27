import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Alert, Button, ErrorState, FormField, LoadingState, PageHeader, recordTitle } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { formatTerm, requestError } from "./graduationPlansShared.js";
import "./GraduationPlans.css";

function formSnapshot(assignments, exitExamRequestId) {
    return JSON.stringify({
        assignments: Object.entries(assignments).sort(([left], [right]) => left.localeCompare(right)),
        exitExamRequestId,
    });
}

export default function GraduationPlanEditorPage() {
    const { planId } = useParams();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const creating = !planId;
    const requestedStudentId = searchParams.get("studentId");
    const [state, setState] = useState({ status: "loading" });
    const [assignments, setAssignments] = useState({});
    const [exitExamRequestId, setExitExamRequestId] = useState("");
    const [savedSnapshot, setSavedSnapshot] = useState("");
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState("");
    const currentSnapshot = useMemo(() => formSnapshot(assignments, exitExamRequestId), [assignments, exitExamRequestId]);
    const changed = Boolean(savedSnapshot) && currentSnapshot !== savedSnapshot;
    useUnsavedChanges(changed && !saving);

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            setState({ status: "loading" });
            try {
                let plan = null;
                let studentId = requestedStudentId;
                if (!creating) {
                    const response = await axiosClient.get(`/graduation-plans/${planId}`, { signal: controller.signal });
                    plan = response.data.plan;
                    studentId = plan.student._id;
                    if (!plan.canEdit) {
                        setState({ status: "blocked", plan, message: "Only a private draft can be edited." });
                        return;
                    }
                }
                if (!studentId) {
                    setState({ status: "error", message: "Open an advising student's record to start a graduation plan." });
                    return;
                }
                const { data } = await axiosClient.get(`/graduation-plans/options/students/${studentId}`, { signal: controller.signal });
                if (creating && data.existingPlanId) {
                    navigate(`/advisor/graduation-plans/${data.existingPlanId}`, { replace: true });
                    return;
                }
                const remainingCourseIds = new Set(data.options.remainingCourses.map((course) => String(course._id)));
                const nextAssignments = Object.fromEntries((plan?.entries ?? [])
                    .filter((entry) => remainingCourseIds.has(String(entry.course)))
                    .map((entry) => [String(entry.course), String(entry.academicTerm)]));
                const approvedExitExamIds = new Set(data.options.approvedExitExamRequests.map((request) => String(request._id)));
                const savedExitExamId = plan?.exitExamRequest?._id ? String(plan.exitExamRequest._id) : "";
                const nextExitExam = approvedExitExamIds.has(savedExitExamId) ? savedExitExamId : "";
                const snapshot = formSnapshot(nextAssignments, nextExitExam);
                setAssignments(nextAssignments);
                setExitExamRequestId(nextExitExam);
                setSavedSnapshot(snapshot);
                setState({ status: "ready", plan, options: data.options });
            } catch (error) {
                if (!controller.signal.aborted) {
                    setState({ status: "error", message: requestError(error, "We could not load this graduation plan.") });
                }
            }
        }

        load();
        return () => controller.abort();
    }, [creating, navigate, planId, requestedStudentId]);

    async function save(event) {
        event.preventDefault();
        setSaving(true);
        setSaveError("");
        const entries = Object.entries(assignments)
            .filter(([, academicTermId]) => academicTermId)
            .map(([courseId, academicTermId]) => ({ courseId, academicTermId }));
        const body = {
            entries,
            exitExamRequestId: exitExamRequestId || null,
            ...(creating
                ? { studentId: state.options.student._id }
                : { expectedUpdatedAt: state.plan.updatedAt }),
        };
        try {
            const { data } = creating
                ? await axiosClient.post("/graduation-plans", body)
                : await axiosClient.put(`/graduation-plans/${planId}`, body);
            navigate(`/advisor/graduation-plans/${data.plan._id}`, {
                state: { notice: data.message },
            });
        } catch (error) {
            setSaveError(requestError(error, "We could not save this graduation-plan draft."));
        } finally {
            setSaving(false);
        }
    }

    const fromList = searchParams.get("from") === "plans";
    const back = fromList && creating ? { to: "/advisor/graduation-plans", label: "Back to graduation plans" } : {
        to: creating && requestedStudentId
            ? `/advisor/students/${requestedStudentId}/graduation-plan`
            : creating
                ? "/advisor/students"
                : `/advisor/graduation-plans/${planId}`,
        label: creating && requestedStudentId ? "Back to student" : creating ? "Back to students" : "Back to plan",
    };
    if (state.status === "loading") return <div className="graduation-plan-editor"><PageHeader title="Graduation plan" back={back} /><LoadingState label="Loading graduation plan..." /></div>;
    if (state.status === "error") return <div className="graduation-plan-editor"><PageHeader title={recordTitle("Graduation plan", state.message)} back={back} /><ErrorState message={state.message} /></div>;
    if (state.status === "blocked") return <div className="graduation-plan-editor"><PageHeader title="Graduation plan" back={back} /><Alert tone="warning">{state.message}</Alert></div>;

    const { options } = state;
    return (
        <div className="graduation-plan-editor">
            <PageHeader title={creating ? "New graduation plan" : "Edit graduation plan"} back={back} />
            <form className="graduation-plan-editor-form" noValidate onSubmit={save}>
                <section className="card graduation-plan-editor-intro" aria-labelledby="graduation-student-heading">
                    <h2 id="graduation-student-heading">{options.student.fullName}</h2>
                    <p className="muted">{options.student.studentId} · {options.student.email}</p>
                    <dl>
                        <div><dt>Major</dt><dd>{options.student.major || "Undeclared"}</dd></div>
                        <div><dt>Semester</dt><dd>{options.student.currentSemester}</dd></div>
                        <div><dt>Standard term limit</dt><dd>{options.standardCreditHourLimit} credit hours</dd></div>
                    </dl>
                </section>

                {options.planningTerms.length < 3 && (
                    <Alert tone="warning">An administrator must add the next Winter, Spring and Summer academic terms before this plan can be submitted. You can still save an unfinished private draft.</Alert>
                )}

                <section className="card graduation-plan-assignments" aria-labelledby="graduation-assignments-heading">
                    <h2 id="graduation-assignments-heading">Remaining courses</h2>
                    <p className="muted">Assign what is known now. Unassigned courses remain in this private draft and must be placed before submission.</p>
                    <div className="graduation-plans-table-wrap">
                        <table className="table graduation-plan-assignment-table">
                            <thead><tr><th>Course</th><th>Planned term</th></tr></thead>
                            <tbody>
                                {options.remainingCourses.map((course) => {
                                    const eligibleTerms = options.planningTerms.filter((term) => course.offeringSeason === "Any" || course.offeringSeason === term.season);
                                    const currentValue = assignments[course._id] ?? "";
                                    const currentAvailable = !currentValue || eligibleTerms.some((term) => term._id === currentValue);
                                    return (
                                        <tr key={course._id}>
                                            <td><strong>{course.canonicalCode}</strong><span>{course.title} · {course.creditHours} hours</span><small>{course.prerequisites.length ? `Prerequisites: ${course.prerequisites.join(", ")}` : "No prerequisites"} · Offered {course.offeringSeason}</small></td>
                                            <td>
                                                <select
                                                    aria-label={`Planned term for ${course.canonicalCode}`}
                                                    value={currentValue}
                                                    onChange={(event) => setAssignments((current) => ({ ...current, [course._id]: event.target.value }))}
                                                >
                                                    <option value="">Not assigned yet</option>
                                                    {!currentAvailable && <option value={currentValue}>Previously selected term is no longer available</option>}
                                                    {eligibleTerms.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                                                </select>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>

                <section className="card graduation-plan-assignments" aria-labelledby="graduation-exit-exam-heading">
                    <h2 id="graduation-exit-exam-heading">Exit-exam approval</h2>
                    <FormField label="Approved request" description="Use an approval only when its failed course is the single course left unassigned.">
                        <select value={exitExamRequestId} onChange={(event) => setExitExamRequestId(event.target.value)}>
                            <option value="">No exit exam used</option>
                            {options.approvedExitExamRequests.map((request) => <option key={request._id} value={request._id}>{request.courseCode} — {request.courseTitle}</option>)}
                        </select>
                    </FormField>
                </section>

                <FormActions error={saveError} hint="Saving keeps the plan private. Submission happens from the plan page after every rule passes.">
                    <Button variant="primary" type="submit" loading={saving}>Save private draft</Button>
                </FormActions>
            </form>
        </div>
    );
}
