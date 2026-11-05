export const WEEK_DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const SLOT_FIELDS = [
    ["lecture", "lectureSlot"],
    ["tutorial", "tutorialSlot"],
    ["lab", "labSlot"],
];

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
 * flat session objects. Slots that no longer exist on the offering are skipped.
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
            const slot = offering.slots?.id(slotId) ?? offering.slots?.find((s) => s._id.equals(slotId));
            if (!slot) {
                continue;
            }
            sessions.push({
                offeringId: offering._id,
                courseCode: course.canonicalCode,
                courseName: course.title,
                slotId: slot._id,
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
