import { formatDateTime } from "../students/studentsShared.js";

export const EXTRA_HOURS_LABELS = {
    pending: "Pending coordinator decision", awaiting_payment_choice: "Awaiting payment choice",
    awaiting_payment: "Awaiting payment", awaiting_deferred_confirmation: "Awaiting installment confirmation",
    rejected: "Rejected", paid: "Paid", deferred: "Deferred to next installment", withdrawn: "Withdrawn",
    cancelled: "Cancelled", refunded: "Refunded",
};
export const money = (amount) => new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP" }).format(amount);
// The app's one date format (studentsShared.js), so dates read the same on every page.
export const dateTime = (value) => value ? formatDateTime(value) : "—";

export function RequestStatus({ status }) {
    const tone = ["paid", "deferred"].includes(status) ? "success" : ["rejected", "cancelled", "refunded"].includes(status) ? "danger"
        : status === "pending" ? "warning" : status.startsWith("awaiting") ? "accent" : "";
    return <span className={`badge${tone ? ` badge-${tone}` : ""}`}>{EXTRA_HOURS_LABELS[status] || status}</span>;
}

export function ExtraHoursQuote({ quote, compact = false }) {
    return <>
        <div className="extra-hours-table-wrap"><table className="table">
            <thead><tr><th scope="col">Course</th><th scope="col">Full hours</th><th scope="col">Extra hours</th><th scope="col">Rate</th><th scope="col">Subtotal</th></tr></thead>
            <tbody>{quote.requestedCourses.map((item) => <tr key={item.offering}>
                <td><strong>{item.canonicalCode}</strong><br />{item.title}<span className="eh-cell-meta">{item.isRepeated ? "Repeated course" : "New course"}</span></td>
                <td>{item.courseCreditHours}</td><td>{item.requestedExtraHours}</td>
                <td>{money(item.ratePerHour)} / hour</td><td>{money(item.costSubtotal)}</td>
            </tr>)}</tbody>
        </table></div>
        <p className="extra-hours-total"><strong>{quote.totalExtraHours} extra hours · {money(quote.totalCost)}</strong></p>
        <details className="eh-eligibility" open={!compact}><summary>Eligibility and hour calculation</summary><dl className="extra-hours-facts">
            <div><dt>Standard allowance</dt><dd>{quote.eligibility.standardAllowance} hours</dd></div>
            <div><dt>Already active extra hours</dt><dd>{quote.eligibility.existingActiveExtraHours}</dd></div>
            <div><dt>Current draft</dt><dd>{quote.eligibility.currentSelectedHours} hours</dd></div>
            <div><dt>Projected schedule</dt><dd>{quote.eligibility.projectedTotalHours} / 34 hours</dd></div>
            <div><dt>GPA at submission / preview</dt><dd>{quote.eligibility.gpa.toFixed(2)}</dd></div>
            <div><dt>Graduation within one year</dt><dd>{quote.eligibility.graduation.verified
                ? (quote.eligibility.graduation.withinOneYear ? "Verified" : "No") : "Not verified; normal +3 limit applies"}</dd></div>
        </dl></details>
    </>;
}
