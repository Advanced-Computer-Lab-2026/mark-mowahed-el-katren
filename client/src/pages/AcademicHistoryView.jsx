import { Download } from "lucide-react";
import { Button, FormField } from "../components/ui";
import "./AcademicHistory.css";

const OUTCOMES = {
    passed: { label: "Passed", badge: "badge-success" },
    failed: { label: "Failed", badge: "badge-danger" },
    unattended: { label: "Unattended", badge: "badge-warning" },
};

function OutcomeBadge({ outcome }) {
    const details = OUTCOMES[outcome];
    return <span className={`badge ${details?.badge ?? ""}`}>{details?.label ?? outcome}</span>;
}

function gradeLabel(course) {
    if (course.outcome === "unattended" || course.grade === null || course.grade === undefined) return "—";
    return Number(course.grade).toFixed(1);
}

function termLabel(course) {
    return course.academicYear ? `${course.season} ${course.academicYear}` : "Current schedule";
}

const CODE = { key: "code", label: "Code", render: (course) => course.canonicalCode };
const TITLE = { key: "title", label: "Course", render: (course) => course.title };
const HOURS = { key: "hours", label: "Hours", render: (course) => course.creditHours };
const GRADE = { key: "grade", label: "Grade", render: gradeLabel };
const OUTCOME = { key: "outcome", label: "Outcome", render: (course) => <OutcomeBadge outcome={course.outcome} /> };
const TERM = { key: "term", label: "Term", render: termLabel };

const TRANSCRIPT_COLUMNS = [CODE, TITLE, HOURS, GRADE, OUTCOME];
const COMPLETED_COLUMNS = [CODE, TITLE, HOURS, GRADE, TERM];
const CURRENT_COLUMNS = [CODE, TITLE, HOURS, TERM];
const REMAINING_COLUMNS = [CODE, TITLE, HOURS, { key: "semester", label: "Recommended semester", render: (course) => course.recommendedSemester ?? "—" }];
const CANDIDATE_COLUMNS = [CODE, TITLE, HOURS, OUTCOME, GRADE, TERM];

function CourseTable({ courses, columns, emptyText }) {
    if (courses.length === 0) return <p className="muted">{emptyText}</p>;

    return (
        <div className="history-table-wrap">
            <table className="table history-table">
                <thead>
                    <tr>{columns.map((column) => <th scope="col" key={column.key}>{column.label}</th>)}</tr>
                </thead>
                <tbody>
                    {courses.map((course) => (
                        <tr key={`${course.courseId}-${course.academicYear || ""}-${course.season || ""}`}>
                            {columns.map((column) => <td key={column.key}>{column.render(course)}</td>)}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function HistorySection({ id, title, note, children }) {
    return (
        <section className="card history-card" aria-labelledby={id}>
            <div>
                <h2 id={id}>{title}</h2>
                {note && <p className="muted">{note}</p>}
            </div>
            {children}
        </section>
    );
}

export default function AcademicHistoryView({ history, academicYear, onAcademicYearChange, onDownload, downloading, updating, showCandidates }) {
    return (
        <div className={`history-sections ${updating ? "is-refreshing" : ""}`} aria-busy={updating}>
            <section className="card history-card" aria-labelledby="history-transcript-heading">
                <div className="history-transcript-head">
                    <h2 id="history-transcript-heading">Transcript</h2>
                    <div className="history-transcript-actions">
                        <FormField label="Academic year">
                            <select value={academicYear} onChange={(event) => onAcademicYearChange(event.target.value)}>
                                <option value="">All attended years</option>
                                {history.attendedYears.map((year) => <option key={year} value={year}>{year}</option>)}
                            </select>
                        </FormField>
                        <Button icon={Download} loading={downloading} onClick={onDownload}>Download PDF</Button>
                    </div>
                </div>
                {history.transcript.years.length === 0 ? (
                    <p className="muted">No courses are on record for this selection.</p>
                ) : history.transcript.years.map((year) => year.terms.map((term) => (
                    <div className="history-term" key={`${year.academicYear}-${term.season}`}>
                        <h3>{term.season} {year.academicYear}</h3>
                        <CourseTable courses={term.courses} columns={TRANSCRIPT_COLUMNS} emptyText="No courses this term." />
                    </div>
                )))}
            </section>

            {showCandidates && (
                <HistorySection id="history-candidates-heading" title="Mandatory course candidates" note="Failed and unattended courses that haven't been passed since.">
                    <CourseTable courses={history.mandatoryCandidates || []} columns={CANDIDATE_COLUMNS} emptyText="No mandatory course candidates." />
                </HistorySection>
            )}

            <HistorySection id="history-current-heading" title="Current" note="Courses on the current schedule that haven't been passed.">
                <CourseTable courses={history.current} columns={CURRENT_COLUMNS} emptyText="No current courses." />
            </HistorySection>

            <HistorySection id="history-completed-heading" title="Completed">
                <CourseTable courses={history.completed} columns={COMPLETED_COLUMNS} emptyText="No completed courses yet." />
            </HistorySection>

            <HistorySection id="history-remaining-heading" title="Remaining" note="Required courses still to take. Electives appear once they are recorded.">
                <CourseTable courses={history.remaining} columns={REMAINING_COLUMNS} emptyText="No required courses remain." />
            </HistorySection>
        </div>
    );
}
