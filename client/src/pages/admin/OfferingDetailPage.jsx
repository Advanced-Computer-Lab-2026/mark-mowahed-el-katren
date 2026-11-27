import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import GucCalendar from "../../components/GucCalendar.jsx";
import { Alert, Button, ErrorState, IconButton, LoadingState, PageHeader, useConfirm, recordTitle } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import { courseName, formatEligibleGroup, formatTerm, requestError } from "./adminShared.js";
import "./Admin.css";

const TYPE_LABELS = { lecture: "Lecture", tutorial: "Tutorial", lab: "Lab" };
const TYPE_ORDER = Object.keys(TYPE_LABELS);

function sortSlots(slots) {
    return [...slots].sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.groupNumber.localeCompare(b.groupNumber, undefined, { numeric: true }));
}

export default function OfferingDetailPage() {
    const { offeringId } = useParams();
    const { search } = useLocation();
    const navigate = useNavigate();
    const confirm = useConfirm();
    const [notice, clearNotice] = useLocationNotice();
    const [offering, setOffering] = useState(null);
    const [loadError, setLoadError] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);
    const [busy, setBusy] = useState("");
    const [result, setResult] = useState(null);
    const reload = useCallback(() => setReloadKey((key) => key + 1), []);
    const back = { to: `/admin/offerings${search}`, label: "Back to course offerings" };

    useEffect(() => {
        const controller = new AbortController();
        setLoadError(null);
        axiosClient.get(`/offerings/${offeringId}`, { signal: controller.signal })
            .then(({ data }) => setOffering(data.offering))
            .catch((error) => {
                if (controller.signal.aborted) return;
                setOffering(null);
                setLoadError({ message: requestError(error, "We could not load this offering."), canRetry: error.response?.status !== 404 });
            });
        return () => controller.abort();
    }, [offeringId, reloadKey]);

    if (!offering) {
        return (
            <div>
                <PageHeader title={recordTitle("Course offering", loadError?.message)} back={back} />
                {loadError
                    ? <ErrorState message={loadError.message} onRetry={loadError.canRetry ? reload : undefined} />
                    : <LoadingState label="Loading offering..." />}
            </div>
        );
    }

    const code = offering.course?.canonicalCode ?? "this course";
    const slots = sortSlots(offering.slots);
    const assigned = slots.reduce((total, slot) => total + slot.assignedCount, 0);
    const sessions = slots.map((slot) => ({ ...slot, course: offering.course?.canonicalCode, type: TYPE_LABELS[slot.type] }));

    function startAction(name) {
        setBusy(name);
        setResult(null);
        clearNotice();
    }

    async function togglePublished() {
        const action = offering.isPublished ? "unpublish" : "publish";
        startAction("publish");
        try {
            await axiosClient.put(`/offerings/${offering._id}/${action}`);
            setOffering((current) => ({ ...current, isPublished: !current.isPublished }));
            setResult({ tone: "success", text: offering.isPublished ? `${code} is unpublished. It can't be added to schedule groups.` : `${code} is published. It can now be added to schedule groups.` });
        } catch (error) {
            setResult({ tone: "error", text: requestError(error, `We could not ${action} this offering.`) });
        } finally {
            setBusy("");
        }
    }

    async function deleteOffering() {
        const confirmed = await confirm({
            title: `Delete the ${code} offering?`,
            message: `It will be removed from ${formatTerm(offering.academicTerm)}. This cannot be undone.`,
            confirmLabel: "Delete offering",
            danger: true,
        });
        if (!confirmed) return;
        startAction("delete");
        try {
            await axiosClient.delete(`/offerings/${offering._id}`);
            navigate(`/admin/offerings${search}`, { state: { notice: `The ${code} offering was deleted.` } });
        } catch (error) {
            setResult({ tone: "error", text: requestError(error, "We could not delete this offering.") });
            setBusy("");
        }
    }

    async function deleteSession(slot) {
        const label = `${TYPE_LABELS[slot.type]} group ${slot.groupNumber}`;
        const confirmed = await confirm({
            title: `Delete ${label}?`,
            message: `${slot.day} ${slot.startTime}–${slot.endTime} in ${slot.room} will be removed from this offering.`,
            confirmLabel: "Delete session",
            danger: true,
        });
        if (!confirmed) return;
        startAction(slot._id);
        try {
            await axiosClient.delete(`/offerings/${offering._id}/slots/${slot._id}`);
            setOffering((current) => ({ ...current, slots: current.slots.filter((item) => item._id !== slot._id) }));
            setResult({ tone: "success", text: `${label} was deleted.` });
        } catch (error) {
            setResult({ tone: "error", text: requestError(error, "We could not delete this session.") });
        } finally {
            setBusy("");
        }
    }

    const instructors = offering.instructors?.map((person) => person.fullName).join(", ");
    const description = [
        formatTerm(offering.academicTerm),
        offering.eligibleGroups.length > 0 ? `Open to ${offering.eligibleGroups.map(formatEligibleGroup).join(", ")}` : "Open to everyone",
        instructors && `Instructors: ${instructors}`,
    ].filter(Boolean).join(" · ");

    return (
        <div>
            <PageHeader
                title={courseName(offering.course)}
                description={description}
                back={back}
                actions={<>
                    <span className={`badge ${offering.isPublished ? "badge-success" : "badge-warning"}`}>{offering.isPublished ? "Published" : "Unpublished"}</span>
                    <Link className="btn btn-outline-primary" to={`/admin/offerings/${offering._id}/edit${search}`}><Pencil size={15} aria-hidden="true" /> Edit</Link>
                    <Button variant={offering.isPublished ? "secondary" : "primary"} icon={offering.isPublished ? EyeOff : Eye} loading={busy === "publish"} disabled={Boolean(busy)} onClick={togglePublished}>
                        {offering.isPublished ? "Unpublish" : "Publish"}
                    </Button>
                    {assigned === 0 && <Button className="btn-outline-danger" icon={Trash2} loading={busy === "delete"} disabled={Boolean(busy)} onClick={deleteOffering}>Delete</Button>}
                </>}
            />
            {notice && !result && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>}
            {result && <Alert tone={result.tone} onDismiss={() => setResult(null)}>{result.text}</Alert>}
            {!offering.isPublished && !result && !notice && <Alert tone="info">This offering is not published, so it can't be added to schedule groups yet.</Alert>}
            {assigned > 0 && <Alert tone="info">This offering can't be deleted while students are assigned to its sessions.</Alert>}

            <div className="admin-sections">
                <section className="card admin-card" aria-labelledby="offering-sessions-heading">
                    <h2 id="offering-sessions-heading">Sessions</h2>
                    <div className="admin-list-wrap">
                        <table className="table admin-list">
                            <thead>
                                <tr>
                                    <th scope="col">Type</th>
                                    <th scope="col">Group</th>
                                    <th scope="col">Day</th>
                                    <th scope="col">Time</th>
                                    <th scope="col">Room</th>
                                    <th scope="col">Assigned</th>
                                    <th scope="col">Seats left</th>
                                    <th scope="col"><span className="sr-only">Delete</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {slots.map((slot) => (
                                    <tr key={slot._id}>
                                        <td>{TYPE_LABELS[slot.type]}</td>
                                        <td>{slot.groupNumber}</td>
                                        <td>{slot.day}</td>
                                        <td className="admin-nowrap">{slot.startTime}–{slot.endTime}</td>
                                        <td>{slot.room}</td>
                                        <td>{slot.assignedCount}</td>
                                        <td>{slot.remainingCapacity} of {slot.maxCapacity}</td>
                                        <td className="admin-row-action">
                                            {slot.assignedCount === 0 && slots.length > 1 && (
                                                <IconButton icon={Trash2} label={`Delete ${TYPE_LABELS[slot.type]} group ${slot.groupNumber}, ${slot.day}`} disabled={Boolean(busy)} onClick={() => deleteSession(slot)} />
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
                <section className="card admin-card" aria-labelledby="offering-week-heading">
                    <h2 id="offering-week-heading">Week</h2>
                    <GucCalendar sessions={sessions} />
                </section>
            </div>
        </div>
    );
}
