import { useOutletContext } from "react-router-dom";
import { ClipboardList } from "lucide-react";
import { EmptyState } from "../../components/ui";
import { formatDateTime, formatPreference, formatTerm } from "./studentsShared.js";

export default function StudentPreferencesSection() {
    const { student } = useOutletContext();
    const preferences = student.schedulingPreferences;

    if (student.studentType !== "advising") {
        return <div className="card"><EmptyState icon={ClipboardList} title="Preferences are for advising students" description="Normal students follow a standard schedule group." /></div>;
    }
    if (!preferences) {
        return <div className="card"><EmptyState icon={ClipboardList} title="No preferences submitted" description="This student hasn't submitted scheduling preferences." /></div>;
    }

    return (
        <section className="card student-card" aria-labelledby="student-preferences-heading">
            <h2 id="student-preferences-heading">Preferences for {formatTerm(preferences.academicTerm)}</h2>
            <p className="student-card-note">Submitted {formatDateTime(preferences.submittedAt)} · Last updated {formatDateTime(preferences.updatedAt)}</p>
            {preferences.preferences.length === 0 ? <p className="muted">The student ranked no individual preferences.</p> : (
                <ol className="student-ranked">
                    {preferences.preferences.map((item) => (
                        <li key={`${item.priority}-${item.type}`}>
                            <span className="student-rank" aria-label={`Priority ${item.priority}`}>{item.priority}</span>
                            <span>{formatPreference(item)}</span>
                        </li>
                    ))}
                </ol>
            )}
            {preferences.note && <div className="student-note"><h3>Student note</h3><p>{preferences.note}</p></div>}
        </section>
    );
}
