export const WEEK_DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const SLOT_FIELDS = [
    ["lecture", "lectureSlot"],
    ["tutorial", "tutorialSlot"],
    ["lab", "labSlot"],
];

/**
 * Session groups (D02). A course needing two lectures a week has a lecture group (for example
 * group 1) with two meetings: two embedded slots sharing `type` and `groupNumber`. A student is
 * assigned the whole group. The entry stores the group's representative slot, the meeting with
 * the lowest `_id` (the first one created, so reordering slots never moves it), and that slot
 * alone holds the group's seat count (`assignedCount`) and capacity.
 */
export function groupMeetings(offering, slotOrId) {
    const slot = slotOrId?.type ? slotOrId : findSlot(offering, slotOrId);
    if (!slot) {
        return [];
    }
    return (offering.slots ?? [])
        .filter((item) => item.type === slot.type && item.groupNumber === slot.groupNumber)
        .sort((a, b) => a._id.toString().localeCompare(b._id.toString()));
}

/** The slot holding a group's seats, from any of its meetings (or null if the slot is gone). */
export function groupRepresentative(offering, slotOrId) {
    return groupMeetings(offering, slotOrId)[0] ?? null;
}

/** One representative per group of `type` (all types when omitted), in slot order. */
export function groupRepresentatives(offering, type) {
    const seen = new Set();
    const reps = [];
    for (const slot of offering.slots ?? []) {
        if (type && slot.type !== type) continue;
        const rep = groupRepresentative(offering, slot);
        const key = rep._id.toString();
        if (!seen.has(key)) {
            seen.add(key);
            reps.push(rep);
        }
    }
    return reps;
}

function findSlot(offering, slotId) {
    if (!slotId) return null;
    return offering?.slots?.id?.(slotId) ?? offering?.slots?.find((s) => s._id.toString() === slotId.toString()) ?? null;
}

function minutes(time) {
    const [hours, mins] = time.split(":").map(Number);
    return hours * 60 + mins;
}

/**
 * Weekly sessions one meeting provides: a 90-minute period counts 1, a double period
 * (two periods and the 15-minute break) counts 2, and a meeting held every other week counts half.
 */
export function meetingSessions(slot) {
    const periods = Math.max(1, Math.round((minutes(slot.endTime) - minutes(slot.startTime) + 15) / 105));
    return slot.isBiweekly ? periods / 2 : periods;
}

/**
 * Weekly sessions a type's hours need: 2 hours are one session, so 4 hours are two. Odd hours
 * round up through a biweekly meeting: 3 hours are one weekly and one biweekly meeting (1.5).
 */
export function requiredSessions(hours) {
    return (Number(hours) || 0) / 2;
}

/** Sessions a group provides in a week, summed over its meetings. */
export function groupSessions(offering, slotOrId) {
    return groupMeetings(offering, slotOrId).reduce((sum, slot) => sum + meetingSessions(slot), 0);
}

/** Every slot id referenced by an entry, as [type, slotId] pairs (skips empty fields). */
export function entrySlotRefs(entry) {
    return SLOT_FIELDS.filter(([, field]) => entry[field]).map(([type, field]) => [type, entry[field]]);
}

/** Stable "offeringId:slotId" keys for every slot referenced by a list of entries. */
export function slotKeys(entries) {
    const keys = new Set();
    for (const entry of entries) {
        const offeringId = (entry.offering?._id ?? entry.offering).toString();
        for (const [, slotId] of entrySlotRefs(entry)) {
            keys.add(`${offeringId}:${slotId.toString()}`);
        }
    }
    return keys;
}

/**
 * Expands entries (with `offering` populated, and `offering.course` populated) into
 * flat session objects, one per meeting of each assigned group. Slots that no longer
 * exist on the offering are skipped.
 */
export function buildSessions(entries) {
    const sessions = [];
    for (const entry of entries) {
        const offering = entry.offering;
        const course = offering?.course;
        if (!offering || !course) {
            continue;
        }
        for (const [, slotId] of entrySlotRefs(entry)) {
            const meetings = groupMeetings(offering, slotId);
            for (const slot of meetings) {
                sessions.push({
                    offeringId: offering._id,
                    courseCode: course.canonicalCode,
                    courseName: course.title,
                    slotId: slot._id,
                    // The group's representative, the id an entry stores and a picker offers (D02).
                    groupSlotId: meetings[0]._id,
                    type: slot.type,
                    groupNumber: slot.groupNumber,
                    day: slot.day,
                    startTime: slot.startTime,
                    endTime: slot.endTime,
                    room: slot.room,
                    isBiweekly: slot.isBiweekly,
                });
            }
        }
    }
    return sessions;
}

/** Weekly calendar: one bucket per day (sorted by start time) plus the list of days off. */
export function buildWeeklyCalendar(sessions) {
    const days = WEEK_DAYS.map((day) => ({
        day,
        sessions: sessions.filter((s) => s.day === day).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    }));
    return { days, daysOff: days.filter((d) => d.sessions.length === 0).map((d) => d.day) };
}

/** Sorted, de-duplicated canonical course codes of a list of populated entries. */
export function courseCodeSet(entries) {
    const codes = new Set();
    for (const entry of entries) {
        const code = entry.offering?.course?.canonicalCode;
        if (code) {
            codes.add(code);
        }
    }
    return [...codes].sort();
}

export function sameCourseSet(a, b) {
    return a.length === b.length && a.every((code, i) => code === b[i]);
}

/**
 * Offering IDs of every course in an advising draft, as strings: the chosen courses
 * (`selectedCourses`) plus any course with assigned sessions in `entries`. Read this
 * rather than `entries` alone, which only holds courses whose sessions are assigned.
 */
export function draftOfferingIds(schedule) {
    const ids = new Set((schedule.selectedCourses ?? []).map((id) => (id?._id ?? id).toString()));
    for (const entry of schedule.entries ?? []) {
        const id = entry.offering?._id ?? entry.offering;
        if (id) {
            ids.add(id.toString());
        }
    }
    return [...ids];
}
