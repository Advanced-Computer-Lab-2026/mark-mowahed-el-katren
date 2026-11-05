import { useState } from "react";
import { Link } from "react-router-dom";
import { UserCog, UserPlus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader, useConfirm } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import AdvisorEmailDialog from "./AdvisorEmailDialog.jsx";
import EmailResultAlert from "./EmailResultAlert.jsx";
import { ADVISOR_TABS, emailResult, formatDate, requestError, studentCount } from "./advisorsShared.js";
import "./Advisors.css";

const FILTER_KEYS = ["status"];
const EMAIL_LINK = [["View the email", "emailPreviewUrl"]];

// The API returns every advisor, so search and the filter run on them here.
function matches(advisor, { q, status }) {
    const text = q?.toLowerCase();
    if (text && ![advisor.fullName, advisor.email].some((value) => value?.toLowerCase().includes(text))) return false;
    if (status === "in" && !advisor.inAdvisingSystem) return false;
    if (status === "out" && advisor.inAdvisingSystem) return false;
    if (status === "deactivated" && advisor.isActive) return false;
    return true;
}

export default function ManageAdvisorsPage() {
    const confirm = useConfirm();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [busyId, setBusyId] = useState("");
    const [result, setResult] = useState(null);

    const query = useListQuery({
        filterKeys: FILTER_KEYS,
        load: async (params, signal) => (await axiosClient.get("/advisors", { signal })).data.advisors.filter((advisor) => matches(advisor, params)),
    });
    const { rows } = query;
    const hasFilters = query.activeCount > 0;
    const count = rows?.length ?? 0;
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : rows ? `${count} ${count === 1 ? "advisor" : "advisors"}${hasFilters ? " match" : ""}` : "";

    async function change(advisor, path, fallback) {
        setBusyId(advisor._id);
        setResult(null);
        try {
            const { data } = await axiosClient.post(path, { email: advisor.email });
            setResult(emailResult(data, EMAIL_LINK));
            query.retry();
        } catch (error) {
            setResult({ tone: "error", text: requestError(error, fallback) });
        } finally {
            setBusyId("");
        }
    }

    async function removeAdvisor(advisor) {
        const confirmed = await confirm({
            title: `Remove ${advisor.fullName}?`,
            message: "They leave the advising system and get an email. Their past actions stay in the history.",
            confirmLabel: "Remove advisor",
            danger: true,
        });
        if (confirmed) change(advisor, "/advisors/remove", "We could not remove this advisor.");
    }

    return (
        <div>
            <PageHeader title="Advisors" actions={<Button variant="primary" icon={UserPlus} onClick={() => setDialogOpen(true)}>Add or remove by email</Button>} />
            <SectionTabs label="Advisors" items={ADVISOR_TABS} />
            {result && <EmailResultAlert result={result} onDismiss={() => setResult(null)} />}

            <ListToolbar query={query} searchLabel="Search by name or email" resultLabel={resultLabel}>
                <FilterSelect label="Status" value={query.filters.status} onChange={(value) => query.setFilter("status", value)}>
                    <option value="">All advisors</option>
                    <option value="in">In the advising system</option>
                    <option value="out">Not in the advising system</option>
                    <option value="deactivated">Account deactivated</option>
                </FilterSelect>
            </ListToolbar>

            {query.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The results below may be out of date.
                </Alert>
            )}

            {query.initialLoading ? (
                <LoadingState label="Loading advisors..." />
            ) : !rows ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : rows.length === 0 ? (
                <div className="card">
                    {hasFilters
                        ? <EmptyState icon={UserCog} title="No advisors match these filters" description="Clear a filter or change your search." action={<Button onClick={query.clear}>Clear all</Button>} />
                        : <EmptyState icon={UserCog} title="There are no advisor accounts" description="Accounts are created by the system, then added to the advising system here." />}
                </div>
            ) : (
                <div className={`card advisor-table-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <table className="table advisor-table">
                        <thead>
                            <tr>
                                <th scope="col">Advisor</th>
                                <th scope="col">Status</th>
                                <th scope="col">Students</th>
                                <th scope="col">Added</th>
                                <th scope="col"><span className="sr-only">Actions</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((advisor) => (
                                <tr key={advisor._id}>
                                    <td>
                                        <strong>{advisor.fullName}</strong>
                                        <small>{advisor.email}</small>
                                    </td>
                                    <td>
                                        <span className="advisor-badges">
                                            {advisor.inAdvisingSystem ? <span className="badge badge-success">In the system</span> : <span className="badge">Not in the system</span>}
                                            {!advisor.isActive && <span className="badge badge-danger">Deactivated</span>}
                                        </span>
                                    </td>
                                    <td>
                                        {advisor.assignedStudentCount > 0
                                            ? <Link to={`/coordinator/advisor-assignments?advisor=${advisor._id}`}>{studentCount(advisor.assignedStudentCount)}</Link>
                                            : <span className="muted">None</span>}
                                    </td>
                                    <td className="advisor-nowrap">{advisor.inAdvisingSystem ? formatDate(advisor.addedAt) : <span className="muted">—</span>}</td>
                                    <td className="advisor-action">
                                        {advisor.inAdvisingSystem ? (
                                            advisor.assignedStudentCount > 0
                                                ? <small>Reassign their students to remove</small>
                                                : <Button className="btn-sm btn-outline-danger" loading={busyId === advisor._id} disabled={Boolean(busyId)} onClick={() => removeAdvisor(advisor)} aria-label={`Remove ${advisor.fullName}`}>Remove</Button>
                                        ) : advisor.isActive ? (
                                            <Button className="btn-sm" loading={busyId === advisor._id} disabled={Boolean(busyId)} onClick={() => change(advisor, "/advisors", "We could not add this advisor.")} aria-label={`Add ${advisor.fullName}`}>Add</Button>
                                        ) : (
                                            <small>Deactivated accounts can't be added</small>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {dialogOpen && (
                <AdvisorEmailDialog
                    onClose={() => setDialogOpen(false)}
                    onChanged={(next) => {
                        setDialogOpen(false);
                        setResult(next);
                        query.retry();
                    }}
                />
            )}
        </div>
    );
}
