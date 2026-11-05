import { useEffect, useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { ErrorState, LoadingState, PageHeader } from "../../components/ui";

// Keep bookmarks and notification links working after moving the advisor workflow.
export default function AdvisorExtraHoursRedirect({ createMode = false }) {
    const { requestId } = useParams();
    const { search, state } = useLocation();
    const [studentId, setStudentId] = useState(null);
    const [error, setError] = useState("");
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        if (!requestId) return;
        const controller = new AbortController();
        setError(""); setStudentId(null);
        axiosClient.get(`/extra-hours/requests/${requestId}`, { signal: controller.signal })
            .then(({ data }) => { if (!controller.signal.aborted) setStudentId(data.request.student.id); })
            .catch((failure) => { if (!controller.signal.aborted) setError(failure.response?.data?.message || "We could not open this request."); });
        return () => controller.abort();
    }, [requestId, retry]);
    if (requestId && studentId) return <Navigate replace to={`/advisor/students/${studentId}/extra-hours/${requestId}`} state={state} />;
    if (!requestId) {
        const params = new URLSearchParams(search);
        const selectedStudent = params.get("studentId");
        const term = params.get("academicTermId");
        return <Navigate replace to={createMode && selectedStudent
            ? `/advisor/students/${encodeURIComponent(selectedStudent)}/extra-hours/new${term ? `?academicTermId=${encodeURIComponent(term)}` : ""}`
            : "/advisor/students?advisor=me"} state={state} />;
    }
    return <><PageHeader title="Extra-hours request" back={{ to: "/advisor/students?advisor=me", label: "Back to students" }} />
        {error ? <ErrorState message={error} onRetry={() => setRetry((value) => value + 1)} /> : <LoadingState label="Opening the student's request..." />}</>;
}
