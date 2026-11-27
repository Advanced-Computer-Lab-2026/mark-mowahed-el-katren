import { useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, FormField, LoadingState } from "../../components/ui";
import ListToolbar, { FilterSelect } from "../../components/patterns/ListToolbar.jsx";
import useListQuery from "../../hooks/useListQuery.js";
import FinancialReversalDialog, { reversalLabel } from "./FinancialReversalDialog.jsx";
import { ExtraHoursPagination } from "./extraHoursListShared.jsx";
import { EXTRA_HOURS_LABELS, OPTION_LABELS, RequestStatus, dateTime, downloadFile, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";

const toParams = ({ q, ...params }) => ({ ...params, ...(q && { search: q }) });

export default function ExtraHoursFinancialsPage() {
    const [selected, setSelected] = useState(null), [notice, setNotice] = useState("");
    const [exporting, setExporting] = useState(false), [exportError, setExportError] = useState("");
    const query = useListQuery({ filterKeys: ["startDate", "endDate", "settlementOption", "status", "page", "studentId"], pageKey: "page", load: async (params, signal) => (await axiosClient.get("/extra-hours/financial-records", { params: toParams(params), signal })).data });
    const list = query.rows;
    // Req 127: the whole filtered set, not only the page on screen.
    async function exportRecords() {
        setExporting(true); setExportError(""); setNotice("");
        try {
            const { page: _page, ...params } = toParams(Object.fromEntries(new URLSearchParams(query.search)));
            await downloadFile("/extra-hours/financial-records/export", `extra-hours-financial-records-${new Date().toLocaleDateString("sv-SE")}.csv`, params);
        } catch (failure) { setExportError(failure.message); }
        finally { setExporting(false); }
    }
    return <section className="extra-hours-page"><WorkspaceHeader workspace="records" title="Extra-hours financial records" description="Date filters include whole days in Africa/Cairo." />
        {notice && <Alert tone="success">{notice}</Alert>}
        <ListToolbar query={query} searchLabel="Search by student ID, request ID or reference" resultLabel={query.refreshing ? "Updating..." : `${list?.pagination.total || 0} records`}
            actions={<Button icon={Download} loading={exporting} onClick={exportRecords}>Export CSV</Button>}>
            <FormField label="Start date"><input type="date" value={query.filters.startDate} onChange={(event) => query.setFilter("startDate", event.target.value)} /></FormField>
            <FormField label="End date"><input type="date" value={query.filters.endDate} onChange={(event) => query.setFilter("endDate", event.target.value)} /></FormField>
            <FilterSelect label="Settlement option" value={query.filters.settlementOption} onChange={(value) => query.setFilter("settlementOption", value)}><option value="">All options</option>{Object.entries(OPTION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</FilterSelect>
            <FilterSelect label="Status" value={query.filters.status} onChange={(value) => query.setFilter("status", value)}><option value="">All statuses</option>{["paid", "deferred", "cancelled", "refunded"].map((status) => <option key={status} value={status}>{EXTRA_HOURS_LABELS[status]}</option>)}</FilterSelect>
        </ListToolbar>
        {exportError && <Alert tone="error" onDismiss={() => setExportError("")}>{exportError}</Alert>}
        {query.error && (list ? <Alert tone="error" action={<Button onClick={query.retry}>Try again</Button>}>{query.error} Results may be out of date.</Alert> : <ErrorState message={query.error} onRetry={query.retry} />)}
        {query.initialLoading ? <LoadingState label="Loading financial records..." /> : list && <section className="card">{list.records.length ? <div className="extra-hours-table-wrap"><table className="table eh-request-table"><thead><tr><th>Student</th><th>Request</th><th>Amount / option</th><th>Reference</th><th>Original confirmation</th><th>Status</th><th>Action</th></tr></thead><tbody>{list.records.map((record) => <tr key={record.id}>
            <td className="eh-person">{record.student?.fullName}<span className="eh-cell-meta">{record.student?.studentId}</span></td><td><span className="eh-id">{record.requestReference}</span><span className="eh-cell-meta">{record.academicTerm?.season} {record.academicTerm?.academicYear}</span></td><td className="num eh-nowrap">{money(record.amount)}<span className="eh-cell-meta">{OPTION_LABELS[record.settlementOption]}</span></td><td className="eh-reference">{record.transactionReference || record.deferredChargeReference}</td><td>{dateTime(record.recordedAt)}</td><td><RequestStatus status={record.status} /></td>
            <td><div className="extra-hours-actions"><Link className="btn" to={`/staff/extra-hours-financials/${record.id}${query.search}`}>View details</Link>{record.reversalAction && <Button variant="outline-danger" onClick={() => setSelected(record)} aria-label={`${reversalLabel(record)}: ${record.student?.fullName ?? "student"}, ${record.requestReference}`}>{reversalLabel(record)}</Button>}</div></td>
        </tr>)}</tbody></table></div> : <EmptyState title={query.activeCount ? "No records match these filters" : "No financial records yet"} description={query.activeCount ? "Clear the search or a filter to see more." : "Successful payments and confirmed installment charges appear here."} />}<ExtraHoursPagination pagination={list.pagination} query={query} /></section>}
        <FinancialReversalDialog record={selected} onClose={() => setSelected(null)} onReversed={(message) => { setNotice(message); setSelected(null); query.retry(); }} />
    </section>;
}
