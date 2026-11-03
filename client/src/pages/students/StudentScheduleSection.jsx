import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Calendar } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui";
import { SCHEDULE_STATUS_LABELS, formatTerm } from "./studentsShared.js";

export default function StudentScheduleSection() {
    const { student } = useOutletContext();
    const [state, setState] = useState({ status: "loading" });
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        const controller = new AbortController();
        setState({ status: "loading" });
        axiosClient.get(`/schedules/students/${student._id}`, { signal: controller.signal })
            .then(({ data }) => setState({ status: "ready", schedule: data.schedule }))
            .catch((error) => {
                if (controller.signal.aborted) return;
                if (error.response?.status === 404) setState({ status: "empty" });
                else setState({ status: "error", message: error.response?.data?.message || "We could not load this schedule." });
            });
        return () => controller.abort();
    }, [reloadKey, student._id]);

    if (state.status === "loading") return <LoadingState label="Loading schedule..." />;
    if (state.status === "error") return <div className="card"><ErrorState message={state.message} onRetry={() => setReloadKey((key) => key + 1)} /></div>;
    if (state.status === "empty") {
        return <div className="card"><EmptyState icon={Calendar} title="No schedule yet" description={`Waiting on: ${student.blockingStep}`} /></div>;
    }

    return (
        <section className="card student-card" aria-labelledby="student-schedule-heading">
            <h2 id="student-schedule-heading">{formatTerm(state.schedule.academicTerm)}</h2>
            <p className="student-card-note">Status: {SCHEDULE_STATUS_LABELS[state.schedule.status] ?? state.schedule.status}</p>
            <GucCalendar sessions={state.schedule.sessions} />
        </section>
    );
}
