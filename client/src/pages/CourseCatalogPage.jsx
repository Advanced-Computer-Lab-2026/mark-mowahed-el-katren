import { useEffect, useMemo, useState } from "react";
import { BookOpen, Check, FileUp, Pencil, Plus, RotateCcw, Save, Search, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import axiosClient from "../api/axiosClient.js";
import { useConfirm } from "../components/ui";
import "./AdminPages.css";

const EMPTY_FORM = {
    code: "",
    title: "",
    courseType: "core",
    faculty: "MET",
    majorScope: "BOTH",
    recommendedSemester: "1",
    csSemester: "",
    dmetSemester: "",
    offeringSeason: "Any",
    lectureHours: "0",
    tutorialHours: "0",
    labHours: "0",
    prerequisites: "",
    isActive: true,
};

function requestError(error, fallback) {
    return error.response?.data?.message || fallback;
}

function formForCourse(course) {
    return {
        code: course.canonicalCode,
        title: course.title,
        courseType: course.courseType,
        faculty: course.faculty,
        majorScope: course.majorScope,
        recommendedSemester: String(course.recommendedSemester),
        csSemester: course.majorSemesterOverrides?.CS ? String(course.majorSemesterOverrides.CS) : "",
        dmetSemester: course.majorSemesterOverrides?.DMET ? String(course.majorSemesterOverrides.DMET) : "",
        offeringSeason: course.offeringSeason,
        lectureHours: String(course.lectureHours),
        tutorialHours: String(course.tutorialHours),
        labHours: String(course.labHours),
        prerequisites: (course.prerequisites || []).join(", "),
        isActive: course.isActive,
    };
}

function displaySemester(course, major) {
    if (course.majorScope !== "BOTH" && course.majorScope !== major) return "—";
    return course.majorSemesterOverrides?.[major] ?? course.recommendedSemester;
}

export default function CourseCatalogPage() {
    const confirm = useConfirm();
    const [courses, setCourses] = useState([]);
    const [selectedCourse, setSelectedCourse] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("all");
    const [editing, setEditing] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    async function loadCourses() {
        setLoading(true);
        setError("");
        try {
            const { data } = await axiosClient.get("/courses");
            const nextCourses = data.courses || [];
            setCourses(nextCourses);
            if (selectedCourse?._id) {
                const refreshed = nextCourses.find((course) => course._id === selectedCourse._id);
                setSelectedCourse(refreshed || null);
            }
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load the course catalogue."));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadCourses();
    }, []);

    const filteredCourses = useMemo(() => {
        const query = search.trim().toLowerCase();
        return courses.filter((course) => {
            const matchesType = typeFilter === "all" || course.courseType === typeFilter;
            const matchesQuery = !query
                || course.canonicalCode?.toLowerCase().includes(query)
                || course.title?.toLowerCase().includes(query)
                || course.majorScope?.toLowerCase().includes(query);
            return matchesType && matchesQuery;
        });
    }, [courses, search, typeFilter]);

    function startCreate() {
        setSelectedCourse(null);
        setForm(EMPTY_FORM);
        setEditing(true);
        setError("");
        setNotice("");
    }

    async function selectCourse(course) {
        setError("");
        setNotice("");
        setEditing(false);
        try {
            const { data } = await axiosClient.get(`/courses/${course._id}`);
            setSelectedCourse(data.course);
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not load this course's details."));
        }
    }

    function startEdit() {
        if (!selectedCourse) return;
        setForm(formForCourse(selectedCourse));
        setEditing(true);
        setError("");
        setNotice("");
    }

    function updateField(event) {
        const { name, value, type, checked } = event.target;
        setForm((current) => ({ ...current, [name]: type === "checkbox" ? checked : value }));
    }

    async function submitForm(event) {
        event.preventDefault();
        setSaving(true);
        setError("");
        setNotice("");

        const [codePrefix, codeNumber] = form.code.trim().toUpperCase().split(/[\s-]+/);
        const overrides = {};
        if (form.csSemester) overrides.CS = Number(form.csSemester);
        if (form.dmetSemester) overrides.DMET = Number(form.dmetSemester);

        const payload = {
            code: `${codePrefix || ""} ${codeNumber || ""}`.trim(),
            title: form.title,
            courseType: form.courseType,
            faculty: form.faculty,
            majorScope: form.majorScope,
            recommendedSemester: Number(form.recommendedSemester),
            majorSemesterOverrides: {
                ...(form.majorScope !== "DMET" && overrides.CS ? { CS: overrides.CS } : {}),
                ...(form.majorScope !== "CS" && overrides.DMET ? { DMET: overrides.DMET } : {}),
            },
            offeringSeason: form.offeringSeason,
            lectureHours: Number(form.lectureHours),
            tutorialHours: Number(form.tutorialHours),
            labHours: Number(form.labHours),
            prerequisites: form.prerequisites,
            isActive: form.isActive,
        };

        try {
            const response = selectedCourse
                ? await axiosClient.put(`/courses/${selectedCourse._id}`, payload)
                : await axiosClient.post("/courses", payload);
            setNotice(response.data.message || `Course ${selectedCourse ? "updated" : "created"} successfully.`);
            setSelectedCourse(response.data.course);
            setEditing(false);
            await loadCourses();
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not save this course."));
        } finally {
            setSaving(false);
        }
    }

    async function deleteCourse() {
        if (!selectedCourse) return;
        const confirmed = await confirm({
            title: `Delete ${selectedCourse.canonicalCode}?`,
            message: `${selectedCourse.title} will be permanently removed from the catalogue. This cannot be undone.`,
            confirmLabel: "Delete course",
            danger: true,
        });
        if (!confirmed) return;

        setError("");
        setNotice("");
        try {
            const { data } = await axiosClient.delete(`/courses/${selectedCourse._id}`);
            setSelectedCourse(null);
            setNotice(data.message || "Course deleted successfully.");
            await loadCourses();
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not delete this course."));
        }
    }

    const totalHours = Number(form.lectureHours || 0) + Number(form.tutorialHours || 0) + Number(form.labHours || 0);

    return (
        <div className="admin-page">
            <div className="page-title-row">
                <div>
                    <span className="eyebrow">Curriculum management</span>
                    <h1>Course catalogue</h1>
                    <p>Maintain course details, semester placement, credit hours, and prerequisite relationships.</p>
                </div>
                <button className="btn btn-outline-primary" type="button" onClick={loadCourses} disabled={loading}>
                    <RotateCcw size={16} /> Refresh
                </button>
            </div>

            {error && <div className="alert alert-error" role="alert">{error}</div>}
            {notice && <div className="alert alert-success" role="status">{notice}</div>}

            <div className="admin-catalog-toolbar card">
                <label className="catalog-search">
                    <Search size={17} aria-hidden="true" />
                    <span className="sr-only">Search courses</span>
                    <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by code, title, or major" />
                </label>
                <label className="catalog-filter">
                    <span>Course type</span>
                    <select className="form-control" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                        <option value="all">All types</option>
                        <option value="core">Core</option>
                        <option value="elective">Elective</option>
                        <option value="huma">Humanities</option>
                    </select>
                </label>
                <div className="catalog-actions">
                    <Link className="btn btn-outline-primary" to="/admin/courses/import"><FileUp size={16} /> Import CSV</Link>
                    <button className="btn btn-primary" type="button" onClick={startCreate}><Plus size={16} /> Add course</button>
                </div>
            </div>

            <div className="admin-columns admin-catalog-columns">
                <section className="card admin-panel catalog-list-panel">
                    <div className="admin-panel-heading">
                        <div>
                            <h2>Catalogue</h2>
                            <p>{filteredCourses.length} of {courses.length} courses</p>
                        </div>
                    </div>

                    {loading ? (
                        <div className="state" role="status">Loading course catalogue…</div>
                    ) : filteredCourses.length === 0 ? (
                        <div className="admin-empty">
                            <BookOpen size={24} />
                            <strong>{courses.length ? "No matching courses" : "No courses in the catalogue"}</strong>
                            <span>{courses.length ? "Try changing the search or course type." : "Add a course to start building the catalogue."}</span>
                        </div>
                    ) : (
                        <div className="admin-table-wrap">
                            <table className="table admin-table">
                                <thead>
                                    <tr><th>Course</th><th>Type</th><th>Major</th><th>Credits</th><th>Status</th></tr>
                                </thead>
                                <tbody>
                                    {filteredCourses.map((course) => (
                                        <tr key={course._id} className={selectedCourse?._id === course._id ? "selected-row" : ""}>
                                            <td>
                                                <button className="course-row-button" type="button" onClick={() => selectCourse(course)}>
                                                    <strong className="mono">{course.canonicalCode}</strong>
                                                    <span>{course.title}</span>
                                                </button>
                                            </td>
                                            <td><span className="badge">{course.courseType}</span></td>
                                            <td>{course.majorScope}</td>
                                            <td>{course.creditHours}</td>
                                            <td><span className={`badge ${course.isActive ? "badge-success" : "badge-warning"}`}>{course.isActive ? "Active" : "Inactive"}</span></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <section className="card admin-panel catalog-detail-panel">
                    {editing ? (
                        <>
                            <div className="admin-panel-heading">
                                <div>
                                    <h2>{selectedCourse ? "Edit course" : "Add course"}</h2>
                                    <p>Credit hours are calculated from lecture, tutorial, and lab hours.</p>
                                </div>
                                <button className="icon-button" type="button" onClick={() => setEditing(false)} aria-label="Cancel editing"><X size={18} /></button>
                            </div>
                            <form className="admin-form" onSubmit={submitForm}>
                                <div className="admin-form-grid">
                                    <div className="form-field">
                                        <label htmlFor="course-code">Course code</label>
                                        <input id="course-code" name="code" value={form.code} onChange={updateField} placeholder="CSEN 102" pattern="[A-Za-z]{2,5}\s?\d{3,4}" title="Enter a code such as CSEN 102" required />
                                    </div>
                                    <div className="form-field">
                                        <label htmlFor="course-title">Course name</label>
                                        <input id="course-title" name="title" value={form.title} onChange={updateField} minLength={2} maxLength={220} required />
                                    </div>
                                    <div className="form-field">
                                        <label htmlFor="course-type">Course type</label>
                                        <select id="course-type" name="courseType" value={form.courseType} onChange={updateField}>
                                            <option value="core">Core</option>
                                            <option value="elective">Elective</option>
                                            <option value="huma">Humanities</option>
                                        </select>
                                    </div>
                                    <div className="form-field">
                                        <label htmlFor="course-faculty">Faculty</label>
                                        <select id="course-faculty" name="faculty" value={form.faculty} onChange={updateField}>
                                            <option value="MET">MET</option>
                                        </select>
                                    </div>
                                    <div className="form-field">
                                        <label htmlFor="major-scope">Major / eligibility</label>
                                        <select id="major-scope" name="majorScope" value={form.majorScope} onChange={updateField}>
                                            <option value="BOTH">CS and DMET</option>
                                            <option value="CS">CS only</option>
                                            <option value="DMET">DMET only</option>
                                        </select>
                                    </div>
                                    <div className="form-field">
                                        <label htmlFor="recommended-semester">Recommended semester</label>
                                        <select id="recommended-semester" name="recommendedSemester" value={form.recommendedSemester} onChange={updateField} required>
                                            {Array.from({ length: 10 }, (_, index) => index + 1).map((semester) => <option value={semester} key={semester}>Semester {semester}</option>)}
                                        </select>
                                    </div>
                                    <div className="form-field">
                                        <label htmlFor="offering-season">Offering season</label>
                                        <select id="offering-season" name="offeringSeason" value={form.offeringSeason} onChange={updateField}>
                                            <option value="Any">Any season</option>
                                            <option value="Winter">Winter</option>
                                            <option value="Spring">Spring</option>
                                            <option value="Summer">Summer</option>
                                        </select>
                                    </div>
                                </div>

                                <fieldset className="admin-fieldset">
                                    <legend>Major-specific semester (optional)</legend>
                                    <div className="admin-form-grid">
                                        <div className="form-field">
                                            <label htmlFor="cs-semester">CS semester</label>
                                            <select id="cs-semester" name="csSemester" value={form.csSemester} onChange={updateField} disabled={form.majorScope === "DMET"}>
                                                <option value="">Use recommended semester</option>
                                                {Array.from({ length: 10 }, (_, index) => index + 1).map((semester) => <option value={semester} key={semester}>Semester {semester}</option>)}
                                            </select>
                                        </div>
                                        <div className="form-field">
                                            <label htmlFor="dmet-semester">DMET semester</label>
                                            <select id="dmet-semester" name="dmetSemester" value={form.dmetSemester} onChange={updateField} disabled={form.majorScope === "CS"}>
                                                <option value="">Use recommended semester</option>
                                                {Array.from({ length: 10 }, (_, index) => index + 1).map((semester) => <option value={semester} key={semester}>Semester {semester}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                </fieldset>

                                <fieldset className="admin-fieldset">
                                    <legend>Weekly hours</legend>
                                    <div className="admin-form-grid admin-hours-grid">
                                        {[
                                            ["lectureHours", "Lecture hours"],
                                            ["tutorialHours", "Tutorial hours"],
                                            ["labHours", "Lab hours"],
                                        ].map(([field, label]) => (
                                            <div className="form-field" key={field}>
                                                <label htmlFor={field}>{label}</label>
                                                <input id={field} name={field} type="number" min="0" max="20" step="1" value={form[field]} onChange={updateField} required />
                                            </div>
                                        ))}
                                    </div>
                                    <p className="field-hint">Calculated credit hours: <strong>{totalHours}</strong> (at least one hour is required).</p>
                                </fieldset>

                                <div className="form-field">
                                    <label htmlFor="prerequisites">Prerequisites</label>
                                    <input id="prerequisites" name="prerequisites" value={form.prerequisites} onChange={updateField} placeholder="CSEN 101, MATH 101" />
                                    <small className="field-hint">Enter existing course codes separated by commas. Leave blank if there are none.</small>
                                </div>

                                <label className="admin-checkbox">
                                    <input type="checkbox" name="isActive" checked={form.isActive} onChange={updateField} />
                                    <span>Course is active</span>
                                </label>

                                <div className="admin-form-actions">
                                    <button className="btn" type="button" onClick={() => setEditing(false)}><X size={16} /> Cancel</button>
                                    <button className="btn btn-primary" type="submit" disabled={saving}>
                                        {saving ? "Saving…" : <><Save size={16} /> Save course</>}
                                    </button>
                                </div>
                            </form>
                        </>
                    ) : selectedCourse ? (
                        <>
                            <div className="admin-panel-heading">
                                <div>
                                    <span className="eyebrow">Course details</span>
                                    <h2 className="mono">{selectedCourse.canonicalCode}</h2>
                                    <p>{selectedCourse.title}</p>
                                </div>
                                <span className={`badge ${selectedCourse.isActive ? "badge-success" : "badge-warning"}`}>{selectedCourse.isActive ? "Active" : "Inactive"}</span>
                            </div>
                            <dl className="course-detail-grid">
                                <div><dt>Course type</dt><dd>{selectedCourse.courseType}</dd></div>
                                <div><dt>Faculty</dt><dd>{selectedCourse.faculty}</dd></div>
                                <div><dt>Major eligibility</dt><dd>{selectedCourse.majorScope}</dd></div>
                                <div><dt>Recommended semester</dt><dd>{selectedCourse.recommendedSemester}</dd></div>
                                <div><dt>CS semester</dt><dd>{displaySemester(selectedCourse, "CS")}</dd></div>
                                <div><dt>DMET semester</dt><dd>{displaySemester(selectedCourse, "DMET")}</dd></div>
                                <div><dt>Offering season</dt><dd>{selectedCourse.offeringSeason}</dd></div>
                                <div><dt>Credit hours</dt><dd>{selectedCourse.creditHours}</dd></div>
                                <div><dt>Lecture hours</dt><dd>{selectedCourse.lectureHours}</dd></div>
                                <div><dt>Tutorial hours</dt><dd>{selectedCourse.tutorialHours}</dd></div>
                                <div><dt>Lab hours</dt><dd>{selectedCourse.labHours}</dd></div>
                                <div className="course-detail-wide">
                                    <dt>Prerequisites</dt>
                                    <dd>{selectedCourse.prerequisites?.length ? selectedCourse.prerequisites.join(", ") : "None"}</dd>
                                </div>
                            </dl>
                            <div className="admin-form-actions">
                                <button className="btn btn-outline-primary" type="button" onClick={startEdit}><Pencil size={16} /> Edit course</button>
                                <button className="btn admin-danger-button" type="button" onClick={deleteCourse}><Trash2 size={16} /> Delete course</button>
                            </div>
                        </>
                    ) : (
                        <div className="admin-empty catalog-empty">
                            <BookOpen size={28} />
                            <strong>Select a course to view its details</strong>
                            <span>Choose a course from the catalogue, or add a new one.</span>
                            <button className="btn btn-outline-primary" type="button" onClick={startCreate}><Plus size={16} /> Add course</button>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
