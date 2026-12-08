import { useCallback, useEffect, useState } from "react";
import { Link, Outlet, useLocation, useParams } from "react-router-dom";
import { ClipboardList } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { useAuth } from "../../auth/AuthContext.jsx";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import { ErrorState, LoadingState, PageHeader } from "../../components/ui";
import { getStudentArea, workflowBadgeClass, workflowLabel } from "./studentsShared.js";
import "./Students.css";

// One page per student: Overview, Schedule, and for advising students their history and preferences.
export default function StudentWorkspace() {
    const { studentId } = useParams();
    const { pathname, search } = useLocation();
    const { user } = useAuth();
    const { basePath, endpoint } = getStudentArea(user.permissionRole);
    const [student, setStudent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const reload = useCallback(() => setReloadKey((key) => key + 1), []);
    const back = { to: `${basePath}${search}`, label: "Back to students" };

    useEffect(() => {
        const controller = new AbortController();

        async function load() {
            setLoading(true);
            setError(null);
            try {
                const { data } = await axiosClient.get(`${endpoint}/${studentId}`, { signal: controller.signal });
                // The advising API only returns advising students, so it doesn't send the type.
                setStudent(user.permissionRole === "advisor" ? { ...data.student, studentType: "advising" } : data.student);
            } catch (requestError) {
                if (controller.signal.aborted) return;
                setStudent(null);
                setError(requestError.response
                    ? { message: requestError.response.data?.message || "We could not load this student.", canRetry: requestError.response.status !== 404 }
                    : { message: "We could not reach the server.", canRetry: true });
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }

        load();
        return () => controller.abort();
    }, [endpoint, reloadKey, studentId, user.permissionRole]);

    if (!student) {
        return (
            <div>
                <PageHeader
                    title={loading ? "Student" : error?.canRetry ? "This student could not be loaded" : "Student not found"}
                    description={!loading && !error?.canRetry ? "The link may be out of date, or the record is not one you can open. Find the student from the list instead." : undefined}
                    back={back}
                />
                {loading ? <LoadingState label="Loading student..." /> : <ErrorState message={error?.message} onRetry={error?.canRetry ? reload : undefined} />}
            </div>
        );
    }

    const root = `${basePath}/${student._id}`;
    const tabs = [
        { to: `${root}${search}`, label: "Overview", end: true },
        { to: `${root}/schedule${search}`, label: "Schedule" },
        ...(student.studentType === "advising" ? [
            { to: `${root}/history${search}`, label: "Academic history" },
            { to: `${root}/preferences${search}`, label: "Preferences" },
            { to: `${root}/mandatory-courses${search}`, label: "Mandatory courses" },
        ] : []),
        ...(student.studentType === "advising" && ["coordinator", "administrator"].includes(user.permissionRole)
            ? [{ to: `${root}/activity${search}`, label: "Schedule activity" }]
            : []),
        ...(student.studentType === "advising" ? [{ to: `${root}/extra-hours${search}`, label: "Extra hours" }] : []),
        ...(student.studentType === "advising" && user.permissionRole === "advisor"
            ? [{ to: `${root}/graduation-plan${search}`, label: "Graduation plan" }]
            : []),
    ];
    // Only the current advisor can open a handover.
    const hasHandover = user.permissionRole === "advisor" && user.inAdvisingSystem && student.advisor?._id === user._id;

    return (
        <div>
            <PageHeader
                title={student.fullName}
                description={[student.studentId, student.email, student.major || "Major undeclared", `Semester ${student.currentSemester}`, student.studentType === "advising" ? "Advising student" : "Normal student"].filter(Boolean).join(" · ")}
                back={back}
                actions={<>
                    {!student.isActive && <span className="badge badge-danger">Inactive account</span>}
                    <span className={workflowBadgeClass(student.workflowStatus)}>{workflowLabel(student.workflowStatus)}</span>
                    {hasHandover && <Link className="btn" to={`${root}/handover`} state={{ from: `${pathname}${search}` }}><ClipboardList size={16} aria-hidden="true" /> Handover</Link>}
                </>}
            />
            <SectionTabs label={`${student.fullName}'s record`} items={tabs} />
            <Outlet context={{ student, reload, root, search }} />
        </div>
    );
}
