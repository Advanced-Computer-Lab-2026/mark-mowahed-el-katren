import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, EmptyState, ErrorState, LoadingState, PageHeader } from "../../components/ui";
import SectionTabs from "../../components/patterns/SectionTabs.jsx";
import useListQuery from "../../hooks/useListQuery.js";
import ExtraHoursRequestDetail from "./ExtraHoursRequestDetail.jsx";
import { ExtraHoursPagination } from "./extraHoursListShared.jsx";
import { RequestStatus, dateTime, displayStatus, money } from "./extraHoursShared.jsx";
import "./ExtraHours.css";

export default function StudentExtraHoursPage({ history = false }) {
    const { requestId } = useParams();
    const [params] = useSearchParams();
    if (!requestId && params.get("tab") === "history") { const next = new URLSearchParams(params); next.delete("tab"); return <Navigate replace to={`/student/extra-hours/history${next.size ? `?${next}` : ""}`} />; }
    if (requestId) return <ExtraHoursRequestDetail />;
    return <StudentExtraHoursList key={history ? "history" : "requests"} history={history} />;
}
function StudentExtraHoursList({ history }) {
    const query = useListQuery({ filterKeys: ["page"], pageKey: "page", load: async (params, signal) => (await axiosClient.get(history ? "/extra-hours/financial-records/me" : "/extra-hours/requests/me", { params, signal })).data });
    const list = query.rows;
    return <section className="extra-hours-page"><PageHeader title="My extra hours" back={{ to: history ? "/student/wallet" : "/student", label: history ? "Back to my wallet" : "Back to my schedule" }} actions={<Link className="btn" to="/student/wallet">My wallet</Link>} />
        <SectionTabs label="Extra hours" items={[{ to: "/student/extra-hours", label: "My requests", end: true }, { to: "/student/extra-hours/history", label: "Financial history" }]} />
        {query.error && (list ? <Alert tone="error" action={<Button onClick={query.retry}>Try again</Button>}>{query.error} Results may be out of date.</Alert> : <ErrorState message={query.error} onRetry={query.retry} />)}
        {query.initialLoading ? <LoadingState label="Loading your extra-hours records..." /> : list && <section className="card">
            {query.refreshing && <p role="status">Updating...</p>}
            {list.records.length ? <div className="extra-hours-table-wrap"><table className="table eh-request-table"><thead><tr><th>Term</th><th>{history ? "Option / reference" : "Courses / extra hours"}</th><th>Amount</th><th>Status</th><th>{history ? "Confirmed" : "Settlement option"}</th><th>Action</th></tr></thead><tbody>{list.records.map((item) => <tr key={item.id}>
                <td>{item.academicTerm?.season} {item.academicTerm?.academicYear}</td><td>{history ? <>{item.settlementOption === "pay_now" ? "Pay Now" : "Next University Installment"}<span className="eh-cell-meta eh-reference">{item.transactionReference || item.deferredChargeReference}</span></> : <>{item.requestedCourses.map((course) => course.canonicalCode).join(", ")}<span className="eh-cell-meta">+{item.totalExtraHours} hours</span></>}</td>
                <td>{money(history ? item.amount : item.totalCost)}</td><td><RequestStatus status={history ? item.status : displayStatus(item)} /></td><td>{history ? dateTime(item.recordedAt) : item.canChooseSettlement ? "Your choice required" : item.settlementOption ? item.settlementOption === "pay_now" ? "Pay Now" : "Next Installment" : "Not selected"}</td>
                <td>{history ? <Link className="btn" to={`/student/extra-hours/history/${item.id}${query.search}`}>{item.paidAt ? "View receipt" : "View confirmation"}</Link> : <Link className={`btn ${item.canChooseSettlement || item.status === "awaiting_payment" ? "btn-primary" : ""}`} to={`/student/extra-hours/${item.id}${query.search}`}>{item.canChooseSettlement ? "Choose settlement" : item.status === "awaiting_payment" ? "Pay now" : "View request"}</Link>}</td>
            </tr>)}</tbody></table></div> : <EmptyState title={history ? "No financial records yet" : "No extra-hours requests yet"} description={history ? "Successful payments and confirmed installment charges appear here. Choosing an option alone creates no charge." : "Requests submitted for you appear here with their Coordinator decision and status history."} />}
            <ExtraHoursPagination pagination={list.pagination} query={query} />
        </section>}
    </section>;
}
