import { PageHeader } from "../../components/ui";
import ScheduleActivityHistory from "./ScheduleActivityHistory.jsx";

export default function ScheduleActivityPage() {
    return <div className="schedule-activity-page">
        <PageHeader title="Schedule activity" description="Processing and reopening actions recorded for advising schedules." />
        <section className="card"><ScheduleActivityHistory endpoint="/schedule-activity" /></section>
    </div>;
}
