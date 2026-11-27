import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Copy, Layers, Plus } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import { Alert, Button, EmptyState, ErrorState, LoadingState } from "../../components/ui";
import useListQuery from "../../hooks/useListQuery.js";
import useLocationNotice from "../../hooks/useLocationNotice.js";
import { SEMESTERS, defaultTerm, formatEligibleGroup, formatTerm, sortTerms } from "./adminShared.js";
import CopyOfferingsDialog from "./CopyOfferingsDialog.jsx";
import "./Admin.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

const FILTER_KEYS = ["academicTermId", "status", "major", "semester"];
const SLOT_LABELS = { lecture: "lecture", tutorial: "tutorial", lab: "lab" };

function sessionSummary(slots) {
    return Object.entries(SLOT_LABELS).flatMap(([type, label]) => {
        const count = slots.filter((slot) => slot.type === type).length;
        return count ? [`${count} ${label}${count === 1 ? "" : "s"}`] : [];
    }).join(", ") || "None";
}

// The API filters by term only. An offering with no listed groups is open to everyone.
function matches(offering, { q, status, major, semester }) {
    const text = q?.toLowerCase();
    if (text && ![offering.course?.canonicalCode, offering.course?.title].some((value) => value?.toLowerCase().includes(text))) return false;
    if (status && offering.isPublished !== (status === "published")) return false;
    if ((major || semester) && offering.eligibleGroups.length > 0) {
        const open = offering.eligibleGroups.some((group) => (!major || (group.major ?? "none") === major) && (!semester || group.semester === Number(semester)));
        if (!open) return false;
    }
    return true;
}

export default function CourseOfferingsPage() {
    const navigate = useNavigate();
    const [notice, clearNotice] = useLocationNotice();
    const [terms, setTerms] = useState(null);
    const [copying, setCopying] = useState(false);
    const termsRequest = useRef(null);

    function loadTerms() {
        termsRequest.current ??= axiosClient.get("/terms").then(({ data }) => {
            const sorted = sortTerms(data.terms);
            setTerms(sorted);
            return sorted;
        }).catch((error) => {
            termsRequest.current = null;
            throw error;
        });
        return termsRequest.current;
    }

    const query = useListQuery({
        filterKeys: FILTER_KEYS,
        load: async ({ academicTermId, ...filters }, signal) => {
            // The API needs a term, so with none in the address the list uses the running one.
            const termId = academicTermId || defaultTerm(await loadTerms())?._id;
            if (!termId) return [];
            const { data } = await axiosClient.get("/offerings", { params: { academicTermId: termId }, signal });
            return data.offerings
                .filter((offering) => matches(offering, filters))
                .sort((a, b) => (a.course?.canonicalCode ?? "").localeCompare(b.course?.canonicalCode ?? ""));
        },
    });
    const { filters, rows } = query;
    const setter = (key) => (value) => query.setFilter(key, value);

    useEffect(() => {
        loadTerms().catch(() => {
            // The list reports the failure with a retry.
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const selectedTermId = filters.academicTermId || (terms ? defaultTerm(terms)?._id : "") || "";
    const newLink = `/admin/offerings/new${selectedTermId ? `?academicTermId=${selectedTermId}` : ""}`;
    const addOffering = <Link className="btn btn-primary" to={newLink}><Plus size={16} aria-hidden="true" /> Add offering</Link>;
    // Copying needs an earlier term to copy from, so it appears once there are two.
    const copyOfferings = terms?.length > 1 && <Button icon={Copy} onClick={() => setCopying(true)}>Copy from another term</Button>;
    const count = rows?.length ?? 0;
    // The term chooses which list to show, so it alone doesn't count as narrowing it.
    const hasNarrowing = Object.entries(filters).some(([key, value]) => key !== "academicTermId" && value) || Boolean(query.searchText.trim());
    const resultLabel = query.initialLoading ? "Loading..." : query.refreshing ? "Updating..." : rows ? `${count} ${count === 1 ? "offering" : "offerings"}${hasNarrowing ? " match" : ""}` : "";

    return (
        <div>
            <WorkspaceHeader workspace="academicSetup" title="Course offerings" actions={terms?.length > 0 && <>{copyOfferings}{addOffering}</>} />
            {notice && <Alert tone="success" onDismiss={clearNotice}>{notice}</Alert>}

            <ListToolbar query={query} searchLabel="Search by course code or name" resultLabel={resultLabel}>
                <FilterSelect label="Term" value={selectedTermId} onChange={setter("academicTermId")}>
                    {!terms && <option value="">{query.error ? "Not available" : "Loading..."}</option>}
                    {terms?.map((term) => <option key={term._id} value={term._id}>{formatTerm(term)}</option>)}
                </FilterSelect>
                <FilterSelect label="Status" value={filters.status} onChange={setter("status")}>
                    <option value="">All statuses</option>
                    <option value="published">Published</option>
                    <option value="unpublished">Unpublished</option>
                </FilterSelect>
                <FilterSelect label="Open to major" value={filters.major} onChange={setter("major")}>
                    <option value="">All majors</option>
                    <option value="CS">CS</option>
                    <option value="DMET">DMET</option>
                    <option value="none">No major</option>
                </FilterSelect>
                <FilterSelect label="Open to semester" value={filters.semester} onChange={setter("semester")}>
                    <option value="">All semesters</option>
                    {SEMESTERS.map((semester) => <option key={semester} value={semester}>Semester {semester}</option>)}
                </FilterSelect>
            </ListToolbar>

            {query.error && rows && (
                <Alert tone="error" action={<Button className="btn-sm" onClick={query.retry}>Try again</Button>}>
                    {query.error} The results below may be out of date.
                </Alert>
            )}

            {query.initialLoading ? (
                <LoadingState label="Loading course offerings..." />
            ) : !rows ? (
                <ErrorState message={query.error} onRetry={query.retry} />
            ) : terms?.length === 0 ? (
                <div className="card"><EmptyState icon={Layers} title="There are no academic terms yet" description="Offerings belong to a term, so create one first." action={<Link className="btn btn-primary" to="/admin/terms/new">New term</Link>} /></div>
            ) : rows.length === 0 ? (
                <div className="card">
                    {hasNarrowing
                        ? <EmptyState icon={Layers} title="No offerings match these filters" description="Change your search, or use Clear filters above the list." />
                        : <EmptyState icon={Layers} title="This term has no offerings yet" description={copyOfferings ? "Add the courses this term will run, or copy them from an earlier term." : "Add the courses this term will run."} action={addOffering} />}
                </div>
            ) : (
                <div className={`card admin-list-wrap ${query.refreshing ? "is-refreshing" : ""}`} aria-busy={query.refreshing}>
                    <table className="table admin-list">
                        <thead>
                            <tr>
                                <th scope="col">Course</th>
                                <th scope="col">Open to</th>
                                <th scope="col">Sessions</th>
                                <th scope="col">Instructors</th>
                                <th scope="col">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((offering) => {
                                const to = `/admin/offerings/${offering._id}${query.search}`;
                                return (
                                    <tr className="admin-row" key={offering._id} onClick={(event) => { if (!event.target.closest("a")) navigate(to); }}>
                                        <td>
                                            <Link className="admin-row-link" to={to}>{offering.course?.canonicalCode ?? "Unknown course"}</Link>
                                            <small>{offering.course?.title ?? "No longer in the catalogue"}</small>
                                        </td>
                                        <td>{offering.eligibleGroups.length > 0 ? offering.eligibleGroups.map(formatEligibleGroup).join(", ") : "Everyone"}</td>
                                        <td>{sessionSummary(offering.slots)}</td>
                                        <td>{offering.instructors?.length > 0 ? offering.instructors.map((person) => person.fullName).join(", ") : <span className="muted">None</span>}</td>
                                        <td><span className={`badge ${offering.isPublished ? "badge-success" : "badge-warning"}`}>{offering.isPublished ? "Published" : "Unpublished"}</span></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {copying && (
                <CopyOfferingsDialog
                    terms={terms}
                    initialTargetId={selectedTermId}
                    onClose={() => setCopying(false)}
                    onCopied={query.retry}
                    onViewCopies={(termId) => {
                        setCopying(false);
                        navigate(`/admin/offerings?academicTermId=${termId}&status=unpublished`, { replace: true });
                    }}
                />
            )}
        </div>
    );
}
