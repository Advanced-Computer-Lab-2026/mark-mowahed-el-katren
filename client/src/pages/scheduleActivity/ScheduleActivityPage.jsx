
import ScheduleActivityHistory from "./ScheduleActivityHistory.jsx";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

export default function ScheduleActivityPage() {
    return <div>
        <WorkspaceHeader workspace="records" title="Schedule activity" description="Processing and reopening actions recorded for advising schedules." />
        <ScheduleActivityHistory endpoint="/schedule-activity" />
    </div>;
}
