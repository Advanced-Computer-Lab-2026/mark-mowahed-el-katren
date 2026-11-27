export const BASE_PATH = "/coordinator/schedule-groups";

export const SLOT_TYPES = [
    { type: "lecture", field: "lectureSlot", label: "Lecture" },
    { type: "tutorial", field: "tutorialSlot", label: "Tutorial" },
    { type: "lab", field: "labSlot", label: "Lab" },
];

export const SEMESTERS = Array.from({ length: 10 }, (_, index) => index + 1);

const SEASON_ORDER = ["Winter", "Spring", "Summer"];
const groupNumberOrder = new Intl.Collator(undefined, { numeric: true });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function idOf(value) {
    return typeof value === "string" ? value : value?._id ?? "";
}

export function requestError(error, fallback) {
    return error.response?.data?.message || (error.response ? fallback : "We could not reach the server.");
}

export function formatTerm(term) {
    return term?.season ? `${term.season} ${term.academicYear}` : "Term unavailable";
}

export function formatMajor(major) {
    return major || "No major";
}

export function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

export function groupName(group) {
    return `${formatMajor(group.major)} · Semester ${group.semester} · Group ${group.groupNumber}`;
}

export function courseCode(offering) {
    return offering?.course?.canonicalCode ?? "Unknown course";
}

export function courseName(offering) {
    return offering?.course ? `${offering.course.canonicalCode} — ${offering.course.title}` : "Unknown course";
}

export function sortByCourse(offerings) {
    return [...offerings].sort((a, b) => courseCode(a).localeCompare(courseCode(b)));
}

/**
 * D02: slots sharing a type and group number are one group meeting several times a week. The
 * meeting with the lowest id stands for the group and holds its seats, as on the server.
 */
export function groupMeetings(offering, slotOrId) {
    const id = idOf(slotOrId);
    const slot = offering?.slots?.find((item) => item._id === id);
    if (!slot) return [];
    return offering.slots
        .filter((item) => item.type === slot.type && item.groupNumber === slot.groupNumber)
        .sort((a, b) => a._id.localeCompare(b._id));
}

/** One slot per group of `type`, the group's representative. */
export function groupOptions(offering, type) {
    const reps = new Map();
    for (const slot of offering?.slots ?? []) {
        if (slot.type !== type) continue;
        const rep = groupMeetings(offering, slot)[0];
        reps.set(rep._id, rep);
    }
    return [...reps.values()];
}

/** Every meeting of the group: "Sun 08:15–09:45 · C7.02 and Tue 10:00–11:30 · C7.02". */
export function formatGroupSessions(offering, slot) {
    const meetings = groupMeetings(offering, slot);
    return (meetings.length ? meetings : [slot]).map((meeting) => formatSession(meeting) + (meeting.isBiweekly ? " (every other week)" : "")).join(" and ");
}

export function formatSession(slot) {
    return `${slot.day.slice(0, 3)} ${slot.startTime}–${slot.endTime} · ${slot.room}`;
}

export function formatSeats(slot) {
    if (slot.remainingCapacity <= 0) return "Full";
    return `${slot.remainingCapacity} ${slot.remainingCapacity === 1 ? "seat" : "seats"} left`;
}

export function sortGroups(groups) {
    return [...groups].sort((a, b) =>
        (b.academicTerm?.academicYear ?? "").localeCompare(a.academicTerm?.academicYear ?? "")
        || SEASON_ORDER.indexOf(b.academicTerm?.season) - SEASON_ORDER.indexOf(a.academicTerm?.season)
        || a.semester - b.semester
        || (a.major ?? "").localeCompare(b.major ?? "")
        || groupNumberOrder.compare(a.groupNumber, b.groupNumber));
}

/** The sessions an entry list puts on the week, in the shape GucCalendar reads. */
export function buildSessions(entries, getOffering = (entry) => entry.offering) {
    const sessions = [];
    for (const entry of entries) {
        const offering = getOffering(entry);
        if (!offering) continue;
        for (const { field, label } of SLOT_TYPES) {
            for (const slot of groupMeetings(offering, entry[field])) {
                sessions.push({ ...slot, course: courseCode(offering), type: label, offeringId: offering._id });
            }
        }
    }
    return sessions;
}

/**
 * Marks overlapping sessions and lists each overlap, so a clash shows while the group is
 * being built. This is only a preview: the API runs its own check when the group is saved.
 */
export function markClashes(sessions) {
    const marked = sessions.map((session) => ({ ...session, conflict: false }));
    const clashes = [];
    for (let first = 0; first < marked.length; first += 1) {
        for (let second = first + 1; second < marked.length; second += 1) {
            const a = marked[first];
            const b = marked[second];
            if (a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime) {
                a.conflict = true;
                b.conflict = true;
                clashes.push(`${a.course} ${a.type.toLowerCase()} and ${b.course} ${b.type.toLowerCase()} overlap on ${a.day} (${a.startTime}–${a.endTime} and ${b.startTime}–${b.endTime}).`);
            }
        }
    }
    return { sessions: marked, clashes };
}
