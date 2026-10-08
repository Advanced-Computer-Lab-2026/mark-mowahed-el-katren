function outcomeLabel(outcome) {
    if (outcome === "passed") return "Passed";
    if (outcome === "failed") return "Failed";
    if (outcome === "unattended") return "Unattended";
    return outcome;
}

function gradeLabel(course) {
    if (course.outcome === "unattended" || course.grade === null || course.grade === undefined) {
        return "—";
    }
    return Number(course.grade).toFixed(1);
}

function CourseTable({ courses, columns }) {
    if (courses.length === 0) {
        return <p className="academic-history-empty">Nothing to show in this section.</p>;
    }

    return (
        <div className="academic-history-table-wrap">
            <table className="table">
                <thead>
                    <tr>
                        {columns.map((column) => <th key={column.key}>{column.label}</th>)}
                    </tr>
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

const completedColumns = [
    { key: "code", label: "Code", render: (course) => course.canonicalCode },
    { key: "title", label: "Course", render: (course) => course.title },
    { key: "hours", label: "Hours", render: (course) => course.creditHours },
    { key: "grade", label: "Grade", render: (course) => gradeLabel(course) },
    { key: "term", label: "Term", render: (course) => `${course.academicYear} · ${course.season}` },
];

const currentColumns = [
    { key: "code", label: "Code", render: (course) => course.canonicalCode },
    { key: "title", label: "Course", render: (course) => course.title },
    { key: "hours", label: "Hours", render: (course) => course.creditHours },
    { key: "term", label: "Term", render: (course) => course.academicYear ? `${course.academicYear} · ${course.season}` : "Current schedule" },
];

const remainingColumns = [
    { key: "code", label: "Code", render: (course) => course.canonicalCode },
    { key: "title", label: "Course", render: (course) => course.title },
    { key: "hours", label: "Hours", render: (course) => course.creditHours },
    { key: "semester", label: "Recommended semester", render: (course) => course.recommendedSemester ?? "—" },
];

const candidateColumns = [
    { key: "code", label: "Code", render: (course) => course.canonicalCode },
    { key: "title", label: "Course", render: (course) => course.title },
    { key: "hours", label: "Hours", render: (course) => course.creditHours },
    { key: "outcome", label: "Outcome", render: (course) => <span className={`badge ${course.outcome === "passed" ? "badge-success" : "badge-warning"}`}>{outcomeLabel(course.outcome)}</span> },
    { key: "grade", label: "Grade", render: (course) => gradeLabel(course) },
    { key: "term", label: "Term", render: (course) => `${course.academicYear} · ${course.season}` },
];

export default function AcademicHistoryView({
    history,
    academicYear,
    onAcademicYearChange,
    onDownload,
    downloading,
    showCandidates,
}) {
    return (
        <div className="academic-history-stack">
            <section className="card academic-history-card">
                <div className="academic-history-card-heading">
                    <div>
                        <h2>Transcript</h2>
                        <p className="muted">Choose an attended academic year, or view every year on record.</p>
                    </div>
                    <div className="academic-history-actions">
                        <label className="academic-history-year" htmlFor="academic-year">
                            Academic year
                            <select
                                id="academic-year"
                                value={academicYear}
                                onChange={(event) => onAcademicYearChange(event.target.value)}
                            >
                                <option value="">All attended years</option>
                                {history.attendedYears.map((year) => (
                                    <option key={year} value={year}>{year}</option>
                                ))}
                            </select>
                        </label>
                        <button className="btn btn-primary" type="button" onClick={onDownload} disabled={downloading}>
                            {downloading ? "Preparing PDF…" : "Download PDF"}
                        </button>
                    </div>
                </div>
                {history.transcript.years.length === 0 ? (
                    <p className="academic-history-empty">No transcript courses for this selection.</p>
                ) : history.transcript.years.map((year) => (
                    <div className="academic-history-year-block" key={year.academicYear}>
                        <h3>{year.academicYear}</h3>
                        {year.terms.map((term) => (
                            <div key={`${year.academicYear}-${term.season}`}>
                                <p className="academic-history-season">{term.season}</p>
                                <CourseTable
                                    courses={term.courses}
                                    columns={[
                                        { key: "code", label: "Code", render: (course) => course.canonicalCode },
                                        { key: "title", label: "Course", render: (course) => course.title },
                                        { key: "hours", label: "Hours", render: (course) => course.creditHours },
                                        { key: "grade", label: "Grade", render: (course) => gradeLabel(course) },
                                        { key: "outcome", label: "Outcome", render: (course) => <span className={`badge ${course.outcome === "passed" ? "badge-success" : "badge-warning"}`}>{outcomeLabel(course.outcome)}</span> },
                                    ]}
                                />
                            </div>
                        ))}
                    </div>
                ))}
            </section>

            {showCandidates && (
                <section className="card academic-history-card">
                    <div className="academic-history-card-heading">
                        <div>
                            <h2>Mandatory course candidates</h2>
                            <p className="muted">Failed and unattended courses that have not been passed later.</p>
                        </div>
                    </div>
                    <CourseTable courses={history.mandatoryCandidates || []} columns={candidateColumns} />
                </section>
            )}

            <section className="card academic-history-card">
                <div className="academic-history-card-heading"><div><h2>Completed</h2><p className="muted">Passed courses and their grades.</p></div></div>
                <CourseTable courses={history.completed} columns={completedColumns} />
            </section>

            <section className="card academic-history-card">
                <div className="academic-history-card-heading"><div><h2>Current</h2><p className="muted">Courses on the student schedule that are not already passed.</p></div></div>
                <CourseTable courses={history.current} columns={currentColumns} />
            </section>

            <section className="card academic-history-card">
                <div className="academic-history-card-heading"><div><h2>Remaining</h2><p className="muted">Required catalogue courses still to be taken. Electives are not listed until they are recorded.</p></div></div>
                <CourseTable courses={history.remaining} columns={remainingColumns} />
            </section>
        </div>
    );
}
