import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import FormActions from "../../components/patterns/FormActions.jsx";
import { Button, ErrorState, FormField, LoadingState, PageHeader, recordTitle } from "../../components/ui";
import useUnsavedChanges from "../../hooks/useUnsavedChanges.js";
import { COURSE_TYPE_LABELS, MAJOR_SCOPE_LABELS, SEASONS, SEMESTERS, requestError } from "./adminShared.js";
import "./Admin.css";

const HOUR_FIELDS = [["lectureHours", "Lecture hours"], ["tutorialHours", "Tutorial hours"], ["labHours", "Lab hours"]];

const EMPTY_FORM = {
    code: "",
    title: "",
    courseType: "core",
    faculty: "MET",
    majorScope: "BOTH",
    recommendedSemester: "",
    csSemester: "",
    dmetSemester: "",
    offeringSeason: "Any",
    lectureHours: "0",
    tutorialHours: "0",
    labHours: "0",
    prerequisites: "",
    isActive: true,
};

function formFromCourse(course) {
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

function creditHours(form) {
    return HOUR_FIELDS.reduce((total, [field]) => total + (Number(form[field]) || 0), 0);
}

function validate(form) {
    const errors = {};
    if (!/^[A-Za-z]{2,5}[\s-]?\d{3,4}$/.test(form.code.trim())) errors.code = "Use a code such as CSEN 102.";
    if (form.title.trim().length < 2) errors.title = "Enter the course name.";
    if (!form.recommendedSemester) errors.recommendedSemester = "Choose a semester.";
    for (const [field] of HOUR_FIELDS) {
        const value = Number(form[field]);
        if (form[field] === "" || !Number.isInteger(value) || value < 0 || value > 20) errors[field] = "Enter a whole number from 0 to 20.";
    }
    if (!errors.lectureHours && !errors.tutorialHours && !errors.labHours && creditHours(form) < 1) {
        errors.lectureHours = "A course needs at least one weekly hour.";
    }
    return errors;
}

function buildPayload(form) {
    const [codePrefix, codeNumber] = form.code.trim().toUpperCase().match(/^([A-Z]+)[\s-]?(\d+)$/).slice(1);
    return {
        code: `${codePrefix} ${codeNumber}`,
        title: form.title.trim(),
        courseType: form.courseType,
        faculty: form.faculty,
        majorScope: form.majorScope,
        recommendedSemester: Number(form.recommendedSemester),
        majorSemesterOverrides: {
            ...(form.majorScope !== "DMET" && form.csSemester ? { CS: Number(form.csSemester) } : {}),
            ...(form.majorScope !== "CS" && form.dmetSemester ? { DMET: Number(form.dmetSemester) } : {}),
        },
        offeringSeason: form.offeringSeason,
        lectureHours: Number(form.lectureHours),
        tutorialHours: Number(form.tutorialHours),
        labHours: Number(form.labHours),
        prerequisites: form.prerequisites,
        isActive: form.isActive,
    };
}

function SemesterOptions({ placeholder }) {
    return <>
        <option value="">{placeholder}</option>
        {SEMESTERS.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
    </>;
}

export default function CourseEditorPage() {
    const { courseId } = useParams();
    const isNew = !courseId;
    const { search } = useLocation();
    const navigate = useNavigate();
    const formRef = useRef(null);
    const [course, setCourse] = useState(null);
    const [form, setForm] = useState(isNew ? EMPTY_FORM : null);
    const [savedForm, setSavedForm] = useState(isNew ? EMPTY_FORM : null);
    const [loadError, setLoadError] = useState(null);
    const [loadKey, setLoadKey] = useState(0);
    const [showErrors, setShowErrors] = useState(false);
    const [serverField, setServerField] = useState({});
    const [saveError, setSaveError] = useState("");
    const [saving, setSaving] = useState(false);
    const backTo = isNew ? `/admin/courses${search}` : `/admin/courses/${courseId}${search}`;
    const back = { to: backTo, label: isNew ? "Back to course catalogue" : "Back to course" };

    useEffect(() => {
        if (isNew) return undefined;
        const controller = new AbortController();
        setLoadError(null);
        axiosClient.get(`/courses/${courseId}`, { signal: controller.signal }).then(({ data }) => {
            setCourse(data.course);
            const initial = formFromCourse(data.course);
            setForm(initial);
            setSavedForm(initial);
        }).catch((error) => {
            if (controller.signal.aborted) return;
            setLoadError({ message: requestError(error, "We could not load this course."), canRetry: error.response?.status !== 404 });
        });
        return () => controller.abort();
    }, [courseId, isNew, loadKey]);

    const hasChanges = form !== null && JSON.stringify(form) !== JSON.stringify(savedForm);
    useUnsavedChanges(hasChanges && !saving);

    if (!form) {
        return (
            <div className="admin-reading">
                <PageHeader title={recordTitle("Edit course", loadError?.message)} back={back} />
                {loadError
                    ? <ErrorState message={loadError.message} onRetry={loadError.canRetry ? () => setLoadKey((key) => key + 1) : undefined} />
                    : <LoadingState label="Loading course..." />}
            </div>
        );
    }

    const errors = validate(form);
    const visible = { ...(showErrors ? errors : {}), ...serverField };

    function setField(name, value) {
        setSaveError("");
        setServerField({});
        setForm((current) => ({ ...current, [name]: value }));
    }

    function focusFirstError() {
        requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
    }

    async function submit(event) {
        event.preventDefault();
        setSaveError("");
        setServerField({});
        setShowErrors(true);
        if (Object.keys(errors).length > 0) {
            setSaveError("Fix the marked fields before saving.");
            focusFirstError();
            return;
        }
        setSaving(true);
        try {
            const { data } = isNew
                ? await axiosClient.post("/courses", buildPayload(form))
                : await axiosClient.put(`/courses/${courseId}`, buildPayload(form));
            navigate(`/admin/courses/${data.course._id}${search}`, { replace: true, state: { notice: isNew ? "Course created." : "Changes saved." } });
        } catch (error) {
            const message = requestError(error, "We could not save this course.");
            // Put the API's answer on the field it is about, where one is clear.
            if (error.response?.status === 409 && message.includes("already exists")) setServerField({ code: "A course with this code already exists." });
            else if (/prerequisite/i.test(message)) setServerField({ prerequisites: message });
            setSaveError(message);
            focusFirstError();
            setSaving(false);
        }
    }

    return (
        <div className="admin-reading">
            <PageHeader title={isNew ? "Add course" : `Edit ${course.canonicalCode}`} breadcrumbs={isNew ? undefined : [{ label: "Course catalogue", to: `/admin/courses${search}` }, { label: course.canonicalCode, to: backTo }]} back={back} />
            <form className="admin-editor" ref={formRef} noValidate onSubmit={submit}>
                <section className="card admin-card" aria-labelledby="course-identity-heading">
                    <h2 id="course-identity-heading">Course</h2>
                    <div className="admin-fields">
                        <FormField label="Course code" required description="For example CSEN 102." error={visible.code}>
                            <input value={form.code} maxLength={12} onChange={(event) => setField("code", event.target.value)} />
                        </FormField>
                        <FormField label="Course name" required error={visible.title}>
                            <input value={form.title} maxLength={220} onChange={(event) => setField("title", event.target.value)} />
                        </FormField>
                        <FormField label="Type" required>
                            <select value={form.courseType} onChange={(event) => setField("courseType", event.target.value)}>
                                {Object.entries(COURSE_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </FormField>
                        <FormField label="Faculty" required>
                            <select value={form.faculty} onChange={(event) => setField("faculty", event.target.value)}>
                                <option value="MET">MET</option>
                            </select>
                        </FormField>
                    </div>
                </section>

                <section className="card admin-card" aria-labelledby="course-placement-heading">
                    <h2 id="course-placement-heading">Who takes it and when</h2>
                    <div className="admin-fields">
                        <FormField label="Major" required>
                            <select value={form.majorScope} onChange={(event) => setField("majorScope", event.target.value)}>
                                {Object.entries(MAJOR_SCOPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </FormField>
                        <FormField label="Offering season" required>
                            <select value={form.offeringSeason} onChange={(event) => setField("offeringSeason", event.target.value)}>
                                <option value="Any">Any season</option>
                                {SEASONS.map((season) => <option key={season} value={season}>{season}</option>)}
                            </select>
                        </FormField>
                        <FormField label="Recommended semester" required error={visible.recommendedSemester}>
                            <select value={form.recommendedSemester} onChange={(event) => setField("recommendedSemester", event.target.value)}>
                                <SemesterOptions placeholder="Choose a semester" />
                            </select>
                        </FormField>
                        {form.majorScope !== "DMET" && (
                            <FormField label="CS semester" description="Only if different from the recommended semester.">
                                <select value={form.csSemester} onChange={(event) => setField("csSemester", event.target.value)}>
                                    <SemesterOptions placeholder="Same as recommended" />
                                </select>
                            </FormField>
                        )}
                        {form.majorScope !== "CS" && (
                            <FormField label="DMET semester" description="Only if different from the recommended semester.">
                                <select value={form.dmetSemester} onChange={(event) => setField("dmetSemester", event.target.value)}>
                                    <SemesterOptions placeholder="Same as recommended" />
                                </select>
                            </FormField>
                        )}
                    </div>
                </section>

                <section className="card admin-card" aria-labelledby="course-hours-heading">
                    <h2 id="course-hours-heading">Weekly hours</h2>
                    <div className="admin-fields admin-fields-3">
                        {HOUR_FIELDS.map(([field, label]) => (
                            <FormField key={field} label={label} required error={visible[field]}>
                                <input type="number" min="0" max="20" step="1" value={form[field]} onChange={(event) => setField(field, event.target.value)} />
                            </FormField>
                        ))}
                    </div>
                    <p className="admin-card-note" role="status">Credit hours: <strong>{creditHours(form)}</strong>. These are calculated from the weekly hours.</p>
                </section>

                <section className="card admin-card" aria-labelledby="course-rules-heading">
                    <h2 id="course-rules-heading">Prerequisites and status</h2>
                    <FormField label="Prerequisites" description="Existing course codes, separated by commas. Leave blank if there are none." error={visible.prerequisites}>
                        <input value={form.prerequisites} onChange={(event) => setField("prerequisites", event.target.value)} />
                    </FormField>
                    <label className="admin-check">
                        <input type="checkbox" checked={form.isActive} onChange={(event) => setField("isActive", event.target.checked)} />
                        Course is active
                    </label>
                </section>

                <FormActions error={saveError}>
                    <Link className="btn btn-outline-primary" to={backTo}>Cancel</Link>
                    <Button variant="primary" type="submit" loading={saving}>{isNew ? "Add course" : "Save changes"}</Button>
                </FormActions>
            </form>
        </div>
    );
}
