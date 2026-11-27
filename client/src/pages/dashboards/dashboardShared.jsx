import { History } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import { Panel, PanelContent, SHOWN, ViewAllLink, WorkList } from "../../components/patterns/Dashboard.jsx";
import { EmptyState } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { ACTION_LABELS } from "../scheduleActivity/scheduleActivityExport.js";
import { formatDateTime, formatTerm } from "../students/studentsShared.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
// Further away than this, the date says more than a count of days.
const COUNTDOWN_DAYS = 60;

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function formatDay(value) {
    return dateFormat.format(new Date(value));
}

/** "6 days", "3 hours", or null when the deadline has passed or is far away. */
function timeLeft(deadline) {
    const left = new Date(deadline).getTime() - Date.now();
    if (!(left > 0) || left > COUNTDOWN_DAYS * DAY_MS) return null;
    const [count, unit] = left < DAY_MS ? [Math.max(1, Math.floor(left / HOUR_MS)), "hour"] : [Math.floor(left / DAY_MS), "day"];
    return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** A deadline as one of the key numbers. */
export function deadlineStat(label, term, field) {
    const deadline = term?.[field];
    if (!deadline) return { label, value: "Not set", detail: "No term is open" };
    if (new Date(deadline).getTime() <= Date.now()) return { label, value: "Closed", detail: formatDateTime(deadline) };
    const left = timeLeft(deadline);
    return left
        ? { label, value: left, detail: `Until ${formatDateTime(deadline)}`, attention: new Date(deadline).getTime() - Date.now() < 7 * DAY_MS }
        : { label, value: formatDay(deadline), detail: formatTerm(term) };
}

export function useCurrentTerms() {
    return useLoad(async (signal) => (await axiosClient.get("/terms/current", { signal })).data, { fallback: "We could not load the term dates." });
}

/** The line under a staff dashboard's title. */
export function termSummary({ data, error }) {
    if (!data) return error ? "Term dates are unavailable right now." : undefined;
    const term = data.advisingTerm;
    if (!term) return "No academic term is open for advising.";
    const left = timeLeft(term.advisingDeadline);
    return `${formatTerm(term)} · Advising closes ${formatDateTime(term.advisingDeadline)}${left ? ` (${left} left)` : ""}`;
}

export function ScheduleActivityPanel() {
    const activity = useLoad(async (signal) => (await axiosClient.get("/schedule-activity", { params: { limit: SHOWN }, signal })).data, { fallback: "We could not load schedule activity." });
    return (
        <Panel title="Recent schedule activity" action={activity.data && <ViewAllLink count={activity.data.pagination.total} label="schedule actions" to="/staff/schedule-activity" />}>
            <PanelContent state={activity} loadingLabel="Loading schedule activity...">
                {({ activities: rows }) => rows.length === 0
                    ? <EmptyState icon={History} title="No activity yet" description="Processed and reopened schedules appear here." />
                    : <WorkList items={rows.map((row) => ({
                        key: row.id,
                        title: ACTION_LABELS[row.action] ?? row.action,
                        meta: `Student ${row.studentId ?? "not recorded"} · ${row.actorName} · ${formatDateTime(row.occurredAt)}`,
                        to: `/staff/students/${row.studentRecordId}`,
                    }))} />}
            </PanelContent>
        </Panel>
    );
}
