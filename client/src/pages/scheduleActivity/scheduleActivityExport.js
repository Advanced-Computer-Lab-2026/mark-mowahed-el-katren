import { showFeedback } from "../../api/actionFeedback.js";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";

export const ACTION_LABELS = { processed: "Schedule processed", reopened: "Schedule reopened" };

const COLUMNS = [
    ["Student ID", (activity) => activity.studentId || "Not recorded"],
    ["Academic term", (activity) => formatTerm(activity.academicTerm)],
    ["Action", (activity) => ACTION_LABELS[activity.action] || activity.action],
    ["Version", (activity) => activity.scheduleVersion],
    ["Staff member", (activity) => activity.actorName],
    ["Staff email", (activity) => activity.actorEmail],
    ["Staff role", (activity) => activity.actorRole],
    ["Date and time", (activity) => formatDateTime(activity.occurredAt)],
    ["Reopening reason", (activity) => (activity.action === "reopened" ? activity.reason || "Not recorded" : "")],
];

/** Downloads schedule-activity entries as a CSV file, with the columns the history table shows. */
export function downloadScheduleActivityCsv(activities, filename) {
    const quote = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const rows = [
        COLUMNS.map(([header]) => header),
        ...activities.map((activity) => COLUMNS.map(([, read]) => read(activity))),
    ];
    const csv = "﻿" + rows.map((row) => row.map(quote).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showFeedback({ title: "File downloaded" });
}
