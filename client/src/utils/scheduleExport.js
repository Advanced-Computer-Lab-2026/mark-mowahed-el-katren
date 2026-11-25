import { showFeedback } from "../api/actionFeedback.js";

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function sortSessions(sessions) {
    return [...sessions].sort(
        (a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || String(a.start).localeCompare(String(b.start))
    );
}

function termLabel(term) {
    if (!term || typeof term !== "object") return "";
    return [term.season, term.academicYear].filter(Boolean).join(" ");
}

/** Opens a print-friendly timetable (the browser dialog also allows "Save as PDF"). */
export function printSchedule({ sessions, student, term }) {
    const sorted = sortSessions(sessions);
    const rows = DAYS.map((day) => {
        const items = sorted.filter((s) => s.day === day);
        if (!items.length) return "";
        return items
            .map(
                (s, i) => `<tr>
                    ${i === 0 ? `<td rowspan="${items.length}" class="day">${day}</td>` : ""}
                    <td>${escapeHtml(s.start)} - ${escapeHtml(s.end)}</td>
                    <td><strong>${escapeHtml(s.course)}</strong><br/>${escapeHtml(s.title)}</td>
                    <td>${escapeHtml(s.type)}</td>
                    <td>${escapeHtml(s.location)}</td>
                </tr>`
            )
            .join("");
    }).join("");

    const win = window.open("", "_blank", "width=900,height=700");
    if (!win) {
        showFeedback({ tone: "error", title: "Opening the print view failed", detail: "Your browser blocked the print window." });
        return false;
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>My Schedule</title>
        <style>
            body { font-family: Arial, sans-serif; margin: 32px; color: #111; }
            h1 { margin: 0 0 4px; font-size: 22px; }
            p { margin: 0 0 16px; color: #555; font-size: 13px; }
            table { width: 100%; border-collapse: collapse; font-size: 13px; }
            th, td { border: 1px solid #bbb; padding: 8px 10px; text-align: left; vertical-align: top; }
            th { background: #f0f0f0; }
            td.day { font-weight: 700; background: #fafafa; width: 110px; }
            @media print { body { margin: 12mm; } }
        </style></head><body>
        <h1>Weekly Schedule</h1>
        <p>${escapeHtml(student?.fullName || "")}${student?.studentId ? ` (${escapeHtml(student.studentId)})` : ""}${
            termLabel(term) ? ` &middot; ${escapeHtml(termLabel(term))}` : ""
        }</p>
        <table><thead><tr><th>Day</th><th>Time</th><th>Course</th><th>Type</th><th>Location</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5">No sessions.</td></tr>'}</tbody></table>
        <script>window.onload = function () { window.focus(); window.print(); };<\/script>
        </body></html>`);
    win.document.close();
    return true;
}

/** Downloads the schedule as a CSV file. */
export function downloadScheduleCsv({ sessions, term }) {
    const quote = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Day", "Start", "End", "Course Code", "Course Name", "Type", "Location"];
    const lines = sortSessions(sessions).map((s) =>
        [s.day, s.start, s.end, s.course, s.title, s.type, s.location].map(quote).join(",")
    );
    const csv = "\uFEFF" + [header.map(quote).join(","), ...lines].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `my-schedule${termLabel(term) ? "-" + termLabel(term).replace(/\s+/g, "-") : ""}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showFeedback({ title: "File downloaded" });
}
