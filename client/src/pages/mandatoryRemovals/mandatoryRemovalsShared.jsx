import { formatDateTime as formatSharedDateTime } from "../students/studentsShared.js";

export const STATUS_META = {
    pending: { label: "Waiting for coordinator", badgeClass: "badge badge-warning" },
    approved: { label: "Approved", badgeClass: "badge badge-success" },
    rejected: { label: "Rejected", badgeClass: "badge badge-danger" },
};

export const STATUS_FILTER_OPTIONS = [
    ["pending", "Pending"],
    ["approved", "Approved"],
    ["rejected", "Rejected"],
];

export const REASON_CATEGORY_OPTIONS = [
    {
        value: "first_makeup",
        label: "Incorrect mandatory designation (first makeup eligibility)",
        hint: "Students always receive a first makeup.",
    },
    {
        value: "second_makeup",
        label: "Incorrect mandatory designation (second makeup eligibility)",
        hint: "Available only when the student has 1 or 2 failed courses.",
    },
    {
        value: "deferral_over_157",
        label: "Deferral (completed more than 157 credit hours)",
        hint: "Available only when the student has completed more than 157 credit hours.",
    },
    {
        value: "deferral_restricted_pair",
        label: "Deferral (restricted CS, Math or Physics course pair)",
        hint: "Explain which restricted pair of CS, Math or Physics courses applies.",
    },
];

export function RemovalStatusBadge({ status }) {
    const meta = STATUS_META[status] ?? { label: status, badgeClass: "badge" };
    return <span className={meta.badgeClass}>{meta.label}</span>;
}

export function formatDateTime(value) {
    return value ? formatSharedDateTime(value) : "—";
}

export function formatTerm(term) {
    if (!term || !term.season || !term.academicYear) return "—";
    return `${term.season} ${term.academicYear}`;
}

export function basisLabel(basis) {
    if (basis === "failed") return "Failed course";
    if (basis === "unattended") return "Unattended course";
    return basis || "—";
}

export function apiErrorMessage(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}
