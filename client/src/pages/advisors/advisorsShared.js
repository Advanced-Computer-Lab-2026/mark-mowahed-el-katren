export const ADVISOR_TABS = [
    { to: "/coordinator/advisors", label: "Manage advisors" },
    { to: "/coordinator/advisor-assignments", label: "Assign to students" },
];

// Same rule as the server: an exact @guc.edu.eg staff address.
export const STAFF_EMAIL_PATTERN = /^[^\s@]+@guc\.edu\.eg$/i;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

export function formatDate(value) {
    return value ? dateFormat.format(new Date(value)) : "";
}

export function formatDateTime(value) {
    return value ? dateTimeFormat.format(new Date(value)) : "";
}

export function studentCount(count) {
    return `${count} ${count === 1 ? "student" : "students"}`;
}

/** What to show after a change the server emails someone about. */
export function emailResult(data, links) {
    const previews = links.map(([label, key]) => ({ label, url: data[key] })).filter((link) => link.url);
    const emailFailed = data.emailSent === false || data.studentEmailSent === false;
    return { tone: emailFailed ? "warning" : "success", text: data.message, previews };
}
