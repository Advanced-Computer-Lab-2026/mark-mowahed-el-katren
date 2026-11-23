export const PLAN_STATUS_LABELS = {
    draft: "Private draft",
    submitted: "Awaiting Coordinator",
    accepted: "Accepted",
};

export const EXIT_EXAM_STATUS_LABELS = {
    pending: "Awaiting Coordinator",
    approved: "Approved",
    rejected: "Rejected",
};

export function statusBadge(status) {
    if (["accepted", "approved"].includes(status)) return "badge badge-success";
    if (["submitted", "pending"].includes(status)) return "badge badge-warning";
    if (status === "rejected") return "badge badge-danger";
    return "badge";
}

export function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "—"
        : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function formatTerm(item) {
    return `${item.season} ${item.academicYear}`;
}

export function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

export function planBasePath(role) {
    return role === "advisor" ? "/advisor/graduation-plans" : "/coordinator/graduation-plans";
}

export function groupPlanEntries(entries) {
    const groups = new Map();
    for (const entry of entries) {
        const key = String(entry.academicTerm);
        if (!groups.has(key)) {
            groups.set(key, {
                academicTerm: entry.academicTerm,
                academicYear: entry.academicYear,
                season: entry.season,
                termStartDate: entry.termStartDate,
                entries: [],
            });
        }
        groups.get(key).entries.push(entry);
    }
    return [...groups.values()].sort((left, right) => new Date(left.termStartDate) - new Date(right.termStartDate));
}
