import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import { formatDate, formatTerm, isCurrentTerm, requestError, sortTerms } from "./adminShared.js";
import "./Admin.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

function DateRange({ start, end }) {
    return <>{formatDate(start)}<small>to {formatDate(end)}</small></>;
}

export default function AcademicTermsPage() {
    const navigate = useNavigate();
    const [notice, clearNotice] = useLocationNotice();
    const [terms, setTerms] = useState(null);
    const [error, setError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);
    const retry = useCallback(() => setReloadKey((key) => key + 1), []);

    useEffect(() => {
        const controller = new AbortController();
        setError("");
        axiosClient.get("/terms", { signal: controller.signal })
            .then(({ data }) => setTerms(sortTerms(data.terms)))
            .catch((requestFailure) => {
                if (!controller.signal.aborted) setError(requestError(requestFailure, "We could not load academic terms."));
            });
        return () => controller.abort();
    }, [reloadKey]);

    const newTerm = <Link className="btn btn-primary" to="/admin/terms/new"><Plus size={16} aria-hidden="true" /> New term</Link>;

    return (
        <div>
            <WorkspaceHeader workspace="academicSetup" title="Academic terms" actions={newTerm} />
            {notice && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>}

            {error ? (
                <ErrorState message={error} onRetry={retry} />
            ) : !terms ? (
                <LoadingState label="Loading academic terms..." />
            ) : terms.length === 0 ? (
                <div className="card"><EmptyState icon={CalendarDays} title="There are no academic terms yet" description="Offerings and schedule groups belong to a term, so create one first." action={newTerm} /></div>
            ) : (
                <div className="card admin-list-wrap">
                    <table className="table admin-list">
                        <thead>
                            <tr>
                                <th scope="col">Term</th>
                                <th scope="col">Registration</th>
                                <th scope="col">Term dates</th>
                                <th scope="col">Teaching</th>
                                <th scope="col">Advising deadline</th>
                                <th scope="col">Swap deadline</th>
                            </tr>
                        </thead>
                        <tbody>
                            {terms.map((term) => (
                                <tr
                                    className="admin-row"
                                    key={term._id}
                                    onClick={(event) => { if (!event.target.closest("a")) navigate(`/admin/terms/${term._id}/edit`); }}
                                >
                                    <td>
                                        <Link className="admin-row-link" to={`/admin/terms/${term._id}/edit`} aria-label={`Edit ${formatTerm(term)}`}>{formatTerm(term)}</Link>
                                        {isCurrentTerm(term) && <small>Current term</small>}
                                    </td>
                                    <td><DateRange start={term.registrationStartDate} end={term.registrationEndDate} /></td>
                                    <td><DateRange start={term.termStartDate} end={term.termEndDate} /></td>
                                    <td><DateRange start={term.teachingStartDate} end={term.teachingEndDate} /></td>
                                    <td>{formatDate(term.advisingDeadline)}</td>
                                    <td>{formatDate(term.swapDeadline)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
