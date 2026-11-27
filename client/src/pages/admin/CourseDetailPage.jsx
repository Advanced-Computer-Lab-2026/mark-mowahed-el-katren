import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, ErrorState, LoadingState, PageHeader, useConfirm, recordTitle } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import { COURSE_TYPE_LABELS, MAJOR_SCOPE_LABELS, requestError } from "./adminShared.js";
import "./Admin.css";

function majorSemester(course, major) {
    if (course.majorScope !== "BOTH" && course.majorScope !== major) return "Not offered";
    return course.majorSemesterOverrides?.[major] ?? course.recommendedSemester;
}

export default function CourseDetailPage() {
    const { courseId } = useParams();
    const { search } = useLocation();
    const navigate = useNavigate();
    const confirm = useConfirm();
    const [notice, clearNotice] = useLocationNotice();
    const [course, setCourse] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [deleting, setDeleting] = useState(false);
    const [actionError, setActionError] = useState("");
    const reload = useCallback(() => setReloadKey((key) => key + 1), []);
    const back = { to: `/admin/courses${search}`, label: "Back to course catalogue" };

    useEffect(() => {
        const controller = new AbortController();
        setLoadError(null);
        axiosClient.get(`/courses/${courseId}`, { signal: controller.signal })
            .then(({ data }) => setCourse(data.course))
            .catch((error) => {
                if (controller.signal.aborted) return;
                setLoadError({ message: requestError(error, "We could not load this course."), canRetry: error.response?.status !== 404 });
            });
        return () => controller.abort();
    }, [courseId, reloadKey]);

    if (!course) {
        return (
            <div className="admin-reading">
                <PageHeader title={recordTitle("Course", loadError?.message)} back={back} />
                {loadError
                    ? <ErrorState message={loadError.message} onRetry={loadError.canRetry ? reload : undefined} />
                    : <LoadingState label="Loading course..." />}
            </div>
        );
    }

    async function deleteCourse() {
        const confirmed = await confirm({
            title: `Delete ${course.canonicalCode}?`,
            message: `${course.title} will be permanently removed from the catalogue. This cannot be undone.`,
            confirmLabel: "Delete course",
            danger: true,
        });
        if (!confirmed) return;
        setDeleting(true);
        setActionError("");
        clearNotice();
        try {
            await axiosClient.delete(`/courses/${course._id}`);
            navigate(`/admin/courses${search}`, { state: { notice: `${course.canonicalCode} was deleted.` } });
        } catch (error) {
            setActionError(requestError(error, "We could not delete this course."));
            setDeleting(false);
        }
    }

    const facts = [
        ["Type", COURSE_TYPE_LABELS[course.courseType] ?? course.courseType],
        ["Faculty", course.faculty],
        ["Major", MAJOR_SCOPE_LABELS[course.majorScope] ?? course.majorScope],
        ["Recommended semester", course.recommendedSemester],
        ["CS semester", majorSemester(course, "CS")],
        ["DMET semester", majorSemester(course, "DMET")],
        ["Offering season", course.offeringSeason === "Any" ? "Any season" : course.offeringSeason],
        ["Credit hours", course.creditHours],
        ["Weekly hours", `${course.lectureHours} lecture · ${course.tutorialHours} tutorial · ${course.labHours} lab`],
    ];

    return (
        <div className="admin-reading">
            <PageHeader
                title={course.canonicalCode}
                description={course.title}
                back={back}
                actions={<>
                    <span className={`badge ${course.isActive ? "badge-success" : "badge-warning"}`}>{course.isActive ? "Active" : "Inactive"}</span>
                    <Link className="btn btn-outline-primary" to={`/admin/courses/${course._id}/edit${search}`}><Pencil size={15} aria-hidden="true" /> Edit</Link>
                    <Button className="btn-outline-danger" icon={Trash2} loading={deleting} onClick={deleteCourse}>Delete</Button>
                </>}
            />
            {notice && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>}
            {actionError && <Alert tone="error" onDismiss={() => setActionError("")}>{actionError}</Alert>}

            <div className="admin-sections">
                <section className="card admin-card" aria-labelledby="course-details-heading">
                    <h2 id="course-details-heading">Details</h2>
                    <dl className="admin-facts">
                        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                    </dl>
                </section>
                <section className="card admin-card" aria-labelledby="course-prerequisites-heading">
                    <h2 id="course-prerequisites-heading">Prerequisites</h2>
                    <p className="admin-card-note">{course.prerequisites?.length ? course.prerequisites.join(", ") : "None"}</p>
                </section>
            </div>
        </div>
    );
}
