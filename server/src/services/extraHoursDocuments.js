import PDFDocument from "pdfkit";
import { requestReference } from "../utils/extraHoursStatus.js";

/**
 * Req 94: the student's payment receipt or deferred-payment confirmation for one financial record.
 * A record is a receipt only once it has been paid. An unpaid deferred charge is never called one.
 * `record` needs `student`, `academicTerm` and `request` populated.
 */

const METHOD_LABELS = { wallet: "Student wallet", gateway: "Payment gateway", installment_ledger: "University installment" };

const cairoTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "long", timeStyle: "short" });
const cairoDay = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", dateStyle: "long" });

export function buildFinancialDocument(record) {
    const paid = Boolean(record.paidAt);
    const { request, student, academicTerm: term } = record;
    return {
        recordId: record._id,
        kind: paid ? "paid_receipt" : "deferred_confirmation",
        title: paid ? "Payment receipt" : "Deferred-payment confirmation",
        number: `${paid ? "RCT" : "DEF"}-${String(record._id).slice(-8).toUpperCase()}`,
        status: record.status,
        student: { fullName: student.fullName, studentId: student.studentId, email: student.email },
        academicTerm: term ? { academicYear: term.academicYear, season: term.season } : null,
        requestId: request._id,
        requestReference: requestReference(request._id),
        courses: request.requestedCourses.map((item) => ({
            canonicalCode: item.canonicalCode, title: item.title, isRepeated: item.isRepeated,
            requestedExtraHours: item.requestedExtraHours, ratePerHour: item.ratePerHour, costSubtotal: item.costSubtotal,
        })),
        totalExtraHours: request.totalExtraHours,
        amount: record.amount,
        currency: record.currency,
        ...(paid
            ? { paymentMethod: METHOD_LABELS[record.paymentMethod], transactionReference: record.transactionReference, paidAt: record.paidAt }
            : {
                amountDue: record.status === "cancelled" ? 0 : record.amount,
                deferredChargeReference: record.deferredChargeReference,
                installment: { reference: record.installmentReference, dueDate: record.installmentDueDate },
                confirmedAt: record.deferredAt,
            }),
        reversal: record.reversedAt ? { at: record.reversedAt, reason: record.reversalReason } : null,
    };
}

function money(amount) {
    return `EGP ${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function streamFinancialDocumentPdf(res, data) {
    const paid = data.kind === "paid_receipt";
    const doc = new PDFDocument({ margin: 50, size: "A4", info: { Title: `${data.title} ${data.number}` } });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${paid ? "payment-receipt" : "deferred-payment-confirmation"}-${data.number}.pdf"`);
    doc.pipe(res);

    doc.fontSize(18).text("German University in Cairo");
    doc.moveDown(0.2);
    doc.fontSize(13).text(`Extra credit hours - ${data.title}`);
    doc.moveDown();

    const line = (label, value) => doc.fontSize(11).text(`${label}: ${value}`);
    line("Document number", data.number);
    line("Name", data.student.fullName);
    line("Student ID", data.student.studentId || "Not recorded");
    line("Email", data.student.email);
    if (data.academicTerm) line("Academic term", `${data.academicTerm.season} ${data.academicTerm.academicYear}`);
    line("Request ID", data.requestReference);
    doc.moveDown();

    doc.fontSize(12).text("Courses");
    doc.moveDown(0.3);
    for (const course of data.courses) {
        doc.fontSize(10).text(`${course.canonicalCode}  ${course.title}${course.isRepeated ? " (repeated)" : ""}`);
        doc.text(`${course.requestedExtraHours} extra ${course.requestedExtraHours === 1 ? "hour" : "hours"} x ${money(course.ratePerHour)} = ${money(course.costSubtotal)}`, { indent: 15 });
    }
    doc.moveDown();

    if (paid) {
        line("Amount paid", money(data.amount));
        line("Payment method", data.paymentMethod);
        line("Transaction reference", data.transactionReference);
        line("Payment date", cairoTime.format(data.paidAt));
    } else {
        line("Amount due", money(data.amountDue));
        line("Related installment", data.installment.reference);
        line("Installment due date", cairoDay.format(data.installment.dueDate));
        line("Deferred-charge reference", data.deferredChargeReference);
        line("Confirmation date", cairoTime.format(data.confirmedAt));
        doc.moveDown(0.5);
        doc.fontSize(10).text("This confirms an amount added to a university installment. It has not been paid.");
    }
    if (data.reversal) {
        doc.moveDown();
        doc.fontSize(11).text(`${data.status === "refunded" ? "Refunded to the student's wallet" : "Charge cancelled"} on ${cairoTime.format(data.reversal.at)}.`);
        doc.text(`Reason: ${data.reversal.reason}`);
    }

    doc.moveDown(2);
    doc.fontSize(9).fillColor("#555555").text(`Times are in Africa/Cairo. Generated ${cairoTime.format(new Date())}.`);
    doc.end();
}
