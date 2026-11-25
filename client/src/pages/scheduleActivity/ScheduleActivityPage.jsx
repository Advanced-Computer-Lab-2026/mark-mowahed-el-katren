import { PageHeader } from "../../components/ui";
import ScheduleActivityHistory from "./ScheduleActivityHistory.jsx";

export default function ScheduleActivityPage() {
    return <div>
        <PageHeader title="Schedule activity" description="Processing and reopening actions recorded for advising schedules." />
        <ScheduleActivityHistory endpoint="/schedule-activity" />
    </div>;
}
