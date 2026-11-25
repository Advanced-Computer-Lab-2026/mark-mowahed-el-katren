import axiosClient from "../../api/axiosClient.js";
import { formatDateTime } from "../students/studentsShared.js";

export const EXTRA_HOURS_LABELS = {
    pending: "Pending coordinator decision", awaiting_payment_choice: "Awaiting payment choice",
    awaiting_payment: "Awaiting payment", awaiting_deferred_confirmation: "Awaiting installment confirmation",
    rejected: "Rejected", paid: "Paid", deferred: "Deferred to next installment", withdrawn: "Withdrawn",
    cancelled: "Cancelled", refunded: "Refunded",
};
// Req 86's settlement statuses. "Payment failed" is an awaiting-payment request whose last gateway try failed.
export const SETTLEMENT_STATUS_LABELS = {
    awaiting_payment_choice: EXTRA_HOURS_LABELS.awaiting_payment_choice, awaiting_payment: EXTRA_HOURS_LABELS.awaiting_payment,
    payment_failed: "Payment failed", awaiting_deferred_confirmation: EXTRA_HOURS_LABELS.awaiting_deferred_confirmation,
    paid: EXTRA_HOURS_LABELS.paid, deferred: EXTRA_HOURS_LABELS.deferred, cancelled: EXTRA_HOURS_LABELS.cancelled, refunded: EXTRA_HOURS_LABELS.refunded,
};
export const OPTION_LABELS = { pay_now: "Pay Now", deferred_installment: "Next Installment" };
export const METHOD_LABELS = { wallet: "Wallet", gateway: "Payment gateway", installment_ledger: "University installment" };
export const displayStatus = (request) => request.settlementStatus ?? request.status;
export const money = (amount) => new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP" }).format(amount);
// The app's one date format (studentsShared.js), so dates read the same on every page.
export const dateTime = (value) => value ? formatDateTime(value) : "—";

export function RequestStatus({ status }) {
    const tone = ["paid", "deferred"].includes(status) ? "success" : ["rejected", "cancelled", "refunded", "payment_failed"].includes(status) ? "danger"
        : status === "pending" ? "warning" : status.startsWith("awaiting") ? "accent" : "";
    return <span className={`badge${tone ? ` badge-${tone}` : ""}`}>{EXTRA_HOURS_LABELS[status] || SETTLEMENT_STATUS_LABELS[status] || (status === "payment_cancelled" ? "Payment cancelled" : status)}</span>;
}

/** Saves a file from the API. A refusal arrives as a file too, so its message is read back out. */
export async function downloadFile(path, filename, params = {}) {
    let response;
    try {
        response = await axiosClient.get(path, { params, responseType: "blob" });
    } catch (failure) {
        let message = "";
        try { message = JSON.parse(await failure.response.data.text()).message; } catch { /* Not a message from the API. */ }
        throw new Error(message || (failure.response ? "We could not download this file." : "We could not reach the server."));
    }
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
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
