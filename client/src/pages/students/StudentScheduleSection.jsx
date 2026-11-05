import { useEffect, useState } from "react";
import { Link, useOutletContext, useSearchParams } from "react-router-dom";
import { Calendar } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState, useConfirm } from "../../components/ui";
import { SCHEDULE_STATUS_LABELS, formatTerm } from "./studentsShared.js";

export default function StudentScheduleSection() {
    const { student, reload, root, search } = useOutletContext();
    const [params] = useSearchParams();
    const term = params.get("academicTermId") || "";
    const confirm = useConfirm();
    const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setState({ status: "loading" });
        axiosClient.get(`/schedules/students/${student._id}`, { params: term ? { academicTermId: term } : {}, signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setState({ status: "ready", schedule: data.schedule }); })
            .catch((error) => {
                if (controller.signal.aborted) return;
                if (error.response?.status === 404) setState({ status: "empty" });
                else setState({ status: "error", message: error.response?.data?.message || "We could not load this schedule." });
            });
        return () => controller.abort();
    }, [reloadKey, student._id, term]);

    async function remove(course) {
        if (busy || !await confirm({ title: `Remove ${course.courseCode} from the draft?`, message: "The course will be removed from this term's draft. Mandatory courses cannot be removed.", confirmLabel: "Remove course", danger: true })) return;
        setBusy(true); setError(""); setNotice("");
        try {
            const { data } = await axiosClient.delete(`/schedules/advising/${student._id}/courses/${course.offeringId}`, { params: { academicTermId: state.schedule.academicTerm._id || state.schedule.academicTerm.id, version: state.schedule.version } });
            setState({ status: "ready", schedule: data.schedule }); setNotice("Course removed from the draft."); reload();
            document.getElementById("student-schedule-heading")?.focus();
        } catch (failure) { setError(failure.response?.data?.message || "We could not remove this course."); setReloadKey((value) => value + 1); }
        finally { setBusy(false); }
    }

    if (state.status === "loading") return <LoadingState label="Loading schedule..." />;
    if (state.status === "error") return <div className="card"><ErrorState message={state.message} onRetry={() => setReloadKey((key) => key + 1)} /></div>;
    if (state.status === "empty") {
        return <div className="card"><EmptyState icon={Calendar} title="No schedule yet" description={`Waiting on: ${student.blockingStep}`} /></div>;
    }

    return (
        <section className="card student-card" aria-labelledby="student-schedule-heading">
            <h2 id="student-schedule-heading" tabIndex={-1}>{formatTerm(state.schedule.academicTerm)}</h2>
            {error && <Alert tone="error">{error}</Alert>}{notice && <Alert tone="success">{notice}</Alert>}
            <p className="student-card-note">Status: {SCHEDULE_STATUS_LABELS[state.schedule.status] ?? state.schedule.status}</p>
            <GucCalendar sessions={state.schedule.sessions} />
            {state.schedule.canEditDraft && root.startsWith("/advisor") && <Link className="btn" to={`${root}/extra-hours/new?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(search)), academicTermId: state.schedule.academicTerm._id || state.schedule.academicTerm.id })}`}>Request extra hours</Link>}
            {state.schedule.courses?.length > 0 && <div className="student-table-wrap"><table className="table"><thead><tr><th>Course</th><th>Hours</th><th>Requirement</th><th>Action</th></tr></thead><tbody>{state.schedule.courses.map((course) => <tr key={course.offeringId}><td>{course.courseCode} · {course.courseName}</td><td>{course.creditHours}</td><td>{course.isMandatory ? "Mandatory" : "Optional"}</td><td>{course.canRemove ? <Button disabled={busy} onClick={() => remove(course)}>Remove from draft</Button> : <span className="muted">{course.isMandatory ? "Mandatory course" : "Read only"}</span>}</td></tr>)}</tbody></table></div>}
        </section>
    );
}
