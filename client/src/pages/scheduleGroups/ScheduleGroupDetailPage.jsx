import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Pencil, Trash2 } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { Alert, Button, ErrorState, LoadingState, PageHeader, useConfirm, recordTitle } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import StatusBadge from "./StatusBadge.jsx";
import { BASE_PATH, SLOT_TYPES, buildSessions, courseCode, courseName, formatMajor, formatSeats, formatSession, formatTerm, groupName, idOf, markClashes, requestError } from "./scheduleGroupsShared.js";
import "./ScheduleGroups.css";

function findSlot(entry, field) {
    return entry.offering?.slots?.find((slot) => slot._id === idOf(entry[field]));
}

function CoursesTable({ entries }) {
    return (
        <div className="group-table-wrap">
            <table className="table group-table group-courses-table">
                <thead>
                    <tr>
                        <th scope="col">Course</th>
                        {SLOT_TYPES.map(({ label }) => <th scope="col" key={label}>{label}</th>)}
                    </tr>
                </thead>
                <tbody>
                    {entries.map((entry) => (
                        <tr key={idOf(entry.offering)}>
                            <td>{courseName(entry.offering)}</td>
                            {SLOT_TYPES.map(({ field }) => {
                                const slot = findSlot(entry, field);
                                return (
                                    <td key={field}>
                                        {slot ? <>
                                            {formatSession(slot)}
                                            <small>Group {slot.groupNumber} · {formatSeats(slot)}</small>
                                        </> : <span className="muted">None</span>}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function StudentsCard({ group }) {
    const findStudents = `/staff/students?studentType=normal&major=${group.major ?? "none"}&currentSemester=${group.semester}`;

    return (
        <section className="card group-card" aria-labelledby="group-students-heading">
            <h2 id="group-students-heading">Students ({group.assignedCount})</h2>
            {group.assignedStudents.length > 0 && (
                <ul className="group-students">
                    {group.assignedStudents.map((student) => (
                        <li key={student._id}>
                            <Link to={`/staff/students/${student._id}`}>{student.fullName}</Link>
                            {student.studentId && <span className="muted"> · {student.studentId}</span>}
                            {!student.isActive && <span className="badge badge-danger">Inactive</span>}
                        </li>
                    ))}
                </ul>
            )}
            {group.status === "published" ? (
                <p className="group-note">
                    Assign students from their own record. <Link to={findStudents}>Find {formatMajor(group.major)} semester {group.semester} students</Link>
                </p>
            ) : (
                <p className="group-note">Students can be assigned once this group is published.</p>
            )}
        </section>
    );
}

export default function ScheduleGroupDetailPage() {
    const { groupId } = useParams();
    const { search } = useLocation();
    const navigate = useNavigate();
    const confirm = useConfirm();
    const [notice, clearNotice] = useLocationNotice();
    const [group, setGroup] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [saving, setSaving] = useState(false);
    const [result, setResult] = useState(null);
    const back = { to: `${BASE_PATH}${search}`, label: "Back to schedule groups" };

    const reload = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        setLoadError(null);
        axiosClient.get(`/schedule-groups/${groupId}`, { signal: controller.signal })
            .then(({ data }) => setGroup(data.group))
            .catch((error) => {
                if (controller.signal.aborted) return;
                setGroup(null);
                setLoadError({ message: requestError(error, "We could not load this schedule group."), canRetry: error.response?.status !== 404 });
            });
        return () => controller.abort();
    }, [groupId, reloadKey]);

    async function deleteGroup() {
        const confirmed = await confirm({
            title: `Delete ${groupName(group)}?`,
            message: "This draft will be removed. This cannot be undone.",
            confirmLabel: "Delete group",
            danger: true,
        });
        if (!confirmed) return;
        setSaving(true);
        setResult(null);
        try {
            await axiosClient.delete(`/schedule-groups/${groupId}`);
            navigate(`${BASE_PATH}${search}`, { state: { notice: `${groupName(group)} was deleted.` } });
        } catch (error) {
            setResult({ tone: "error", text: requestError(error, "We could not delete this group.") });
            setSaving(false);
        }
    }

    async function changeStatus(status) {
        setSaving(true);
        clearNotice();
        setResult(null);
        try {
            const { data } = await axiosClient.put(`/schedule-groups/${groupId}`, { status });
            setGroup((current) => ({ ...current, status: data.group.status, updatedAt: data.group.updatedAt }));
            setResult({ tone: "success", text: status === "published" ? "Group published. Students can now be assigned to it." : "Group moved back to draft." });
        } catch (error) {
            setResult({ tone: "error", text: requestError(error, "We could not change this group's status.") });
        } finally {
            setSaving(false);
        }
    }

    if (!group) {
        return (
            <div>
                <PageHeader title={recordTitle("Schedule group", loadError?.message)} back={back} />
                {loadError
                    ? <ErrorState message={loadError.message} onRetry={loadError.canRetry ? reload : undefined} />
                    : <LoadingState label="Loading schedule group..." />}
            </div>
        );
    }

    const locked = group.assignedCount > 0;
    const hasCourses = group.entries.length > 0;
    const { sessions, clashes } = markClashes(buildSessions(group.entries));
    const entries = [...group.entries].sort((a, b) => courseCode(a.offering).localeCompare(courseCode(b.offering)));
    const selectedSlots = group.entries.flatMap((entry) => SLOT_TYPES.map(({ field }) => findSlot(entry, field)).filter(Boolean));
    const seatsLeft = selectedSlots.length > 0 ? Math.max(0, Math.min(...selectedSlots.map((slot) => slot.remainingCapacity))) : null;
    const unpublished = group.entries.filter((entry) => entry.offering && !entry.offering.isPublished);
    const fullSlots = group.entries.flatMap((entry) => SLOT_TYPES
        .filter(({ field }) => findSlot(entry, field)?.remainingCapacity <= 0)
        .map(({ label }) => `${courseCode(entry.offering)} ${label.toLowerCase()}`));

    const description = [
        formatTerm(group.academicTerm),
        `${group.entries.length} ${group.entries.length === 1 ? "course" : "courses"}`,
        `${group.assignedCount} ${group.assignedCount === 1 ? "student" : "students"}`,
        seatsLeft !== null && `Seats left: ${seatsLeft}`,
    ].filter(Boolean).join(" · ");

    return (
        <div>
            <PageHeader
                title={groupName(group)}
                description={description}
                back={back}
                actions={<>
                    <StatusBadge status={group.status} />
                    {!locked && <>
                        <Link className="btn btn-outline-primary" to={`${BASE_PATH}/${group._id}/edit${search}`}><Pencil size={15} aria-hidden="true" /> Edit</Link>
                        {group.status === "draft"
                            ? <Button variant="primary" loading={saving} disabled={!hasCourses} onClick={() => changeStatus("published")}>Publish</Button>
                            : <Button loading={saving} onClick={() => changeStatus("draft")}>Move to draft</Button>}
                        {group.status === "draft" && <Button className="btn-outline-danger" icon={Trash2} disabled={saving} onClick={deleteGroup}>Delete</Button>}
                    </>}
                </>}
            />

            {notice && !result && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>}
            {result && <Alert tone={result.tone} onDismiss={() => setResult(null)}>{result.text}</Alert>}
            {locked && (
                <Alert tone="info">
                    This group can't be changed while it has students. To change it, first move them to another group from their records.
                </Alert>
            )}
            {!locked && group.status === "draft" && !hasCourses && (
                <Alert tone="info">This draft has no courses. Add at least one before publishing it.</Alert>
            )}
            {unpublished.length > 0 && (
                <Alert tone="warning">
                    {unpublished.map((entry) => courseCode(entry.offering)).join(", ")} {unpublished.length === 1 ? "is" : "are"} no longer published, so students can't be assigned to this group.
                </Alert>
            )}
            {fullSlots.length > 0 && (
                <Alert tone="warning">No more students can join: {fullSlots.join(", ")} {fullSlots.length === 1 ? "is" : "are"} full.</Alert>
            )}
            {clashes.map((clash) => <Alert tone="warning" key={clash}>{clash}</Alert>)}

            <div className="group-sections">
                <section className="card group-card" aria-labelledby="group-week-heading">
                    <h2 id="group-week-heading">Weekly schedule</h2>
                    <GucCalendar sessions={sessions} />
                </section>
                {hasCourses && (
                    <section className="card group-card" aria-labelledby="group-courses-heading">
                        <h2 id="group-courses-heading">Courses</h2>
                        <CoursesTable entries={entries} />
                    </section>
                )}
                <StudentsCard group={group} />
            </div>
        </div>
    );
}
