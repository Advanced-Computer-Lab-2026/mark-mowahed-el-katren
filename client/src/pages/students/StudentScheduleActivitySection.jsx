import { useOutletContext } from "react-router-dom";
import ScheduleActivityHistory from "../scheduleActivity/ScheduleActivityHistory.jsx";

export default function StudentScheduleActivitySection() {
    const { student } = useOutletContext();
    return <section className="schedule-activity-record" aria-labelledby="student-schedule-activity-heading">
        <h2 id="student-schedule-activity-heading">Schedule processing and reopening</h2>
        <ScheduleActivityHistory endpoint={`/schedule-activity/students/${student._id}`} student={student} />
    </section>;
}
