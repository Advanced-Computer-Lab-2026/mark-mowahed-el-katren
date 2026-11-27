import CourseOffering from "../models/CourseOffering.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { findAllScheduleClashes } from "../utils/scheduleConflicts.js";
import { buildSessions, groupMeetings, groupRepresentative } from "../utils/schedule.js";

/**
 * Assigning (Req 76) and changing (Req 77) one course's lecture, tutorial and lab sessions in a
 * student schedule, with seats moved atomically. Member 7's Req 48 (approving a slot change on a
 * ready-for-review schedule) needs the same seat move and should call this rather than repeat it.
 *
 * The caller runs this inside `session.withTransaction(...)`, having read `schedule` and
 * `offering` (with `course` populated) in that transaction and checked who may change the
 * schedule and in which status. This function checks the sessions, overlaps and seats, then
 * writes. A new seat is taken only by a conditional increment that matches while the session
 * still has room, and the schedule is written only if its `status` and `updatedAt` are unchanged.
 * Two people taking the last seat at once cause a write conflict; the transaction retries, and
 * the retry finds the session full. Every refusal throws before anything is committed.
 */

export const SESSION_FIELDS = [
    { type: "lecture", field: "lectureSlot" },
    { type: "tutorial", field: "tutorialSlot" },
    { type: "lab", field: "labSlot" },
];

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

export const STALE_SCHEDULE_MESSAGE = "Someone else saved this draft since you opened it. Reload it to see their changes.";

function idKey(id) {
    return (id?._id ?? id)?.toString?.() ?? "";
}

function toEntry(entry) {
    const plain = {
        offering: entry.offering?._id ?? entry.offering,
        lectureSlot: entry.lectureSlot ?? null,
        tutorialSlot: entry.tutorialSlot ?? null,
        labSlot: entry.labSlot ?? null,
    };
    if (entry.extraHoursRequest) {
        plain.extraHoursRequest = entry.extraHoursRequest;
    }
    return plain;
}

// A course added by settled extra hours (Reqs 91, 92) keeps the request that paid for it, so a
// refund can remove exactly that course (Req 102).
async function settledExtraHoursOwner(schedule, offering, dbSession) {
    const request = await ExtraHoursRequest.findOne({
        student: schedule.student?._id ?? schedule.student,
        academicTerm: schedule.academicTerm?._id ?? schedule.academicTerm,
        status: { $in: ["paid", "deferred"] },
        "requestedCourses.offering": offering._id,
    }).select("_id").session(dbSession);
    return request?._id ?? null;
}

function sessionLabel(session) {
    return `${session.courseCode} ${session.type}`;
}

function slotSummary(slot, slotId) {
    // A session deleted since it was assigned has no group number left to show.
    return slot ? { slotId: slot._id, groupNumber: slot.groupNumber } : { slotId, groupNumber: null };
}

/**
 * `choice` is `{ lectureSlot, tutorialSlot, labSlot }`, each a slot ID string or null: the
 * course's whole session choice after the change.
 *
 * Returns `{ changed, changes }`, where `changes` lists each session type that differs as
 * `{ type, from, to }` (`from`/`to` are `{ slotId, groupNumber }` or null).
 */
export async function applyCourseSessions({ schedule, offering, choice, actorId, dbSession }) {
    const code = offering.course.canonicalCode;

    // Every chosen session must belong to this offering and be of the field's type.
    const chosen = [];
    for (const { type, field } of SESSION_FIELDS) {
        if (!choice[field]) {
            continue;
        }
        // Any meeting of a group stands for the whole group; the entry keeps its representative (D02).
        const slot = groupRepresentative(offering, choice[field]);
        if (!slot || slot.type !== type) {
            throw httpError(400, `The chosen ${code} ${type} session no longer exists. Reload the sessions and choose again.`);
        }
        chosen.push({ type, field, slot });
    }
    choice = { lectureSlot: null, tutorialSlot: null, labSlot: null };
    for (const { field, slot } of chosen) {
        choice[field] = slot._id;
    }

    const existingIndex = schedule.entries.findIndex((entry) => idKey(entry.offering) === idKey(offering._id));
    const existing = existingIndex >= 0 ? schedule.entries[existingIndex] : null;
    if (chosen.length === 0 && !existing) {
        throw httpError(400, `Choose at least one ${code} session.`);
    }

    const changes = [];
    for (const { type, field } of SESSION_FIELDS) {
        const fromId = existing?.[field] ? idKey(groupRepresentative(offering, existing[field])?._id ?? existing[field]) : null;
        const toId = choice[field] ? idKey(choice[field]) : null;
        if (fromId !== toId) {
            changes.push({
                type,
                from: fromId ? slotSummary(offering.slots.id(fromId), fromId) : null,
                to: toId ? slotSummary(offering.slots.id(toId), toId) : null,
            });
        }
    }
    if (changes.length === 0) {
        return { changed: false, changes };
    }

    // Overlaps: the chosen sessions against each other and against the student's other assigned
    // sessions. Clashes already between other courses are left to Req 79.
    if (chosen.length > 0) {
        const otherEntries = schedule.entries.filter((_, index) => index !== existingIndex);
        const otherOfferings = await CourseOffering.find({ _id: { $in: otherEntries.map((entry) => entry.offering) } })
            .populate("course")
            .session(dbSession);
        const offeringsById = new Map(otherOfferings.map((item) => [idKey(item._id), item]));
        const others = buildSessions(otherEntries.map((entry) => ({
            ...toEntry(entry),
            offering: offeringsById.get(idKey(entry.offering)),
        })));
        const mine = chosen.flatMap(({ slot }) => groupMeetings(offering, slot)).map((slot) => ({
            offeringId: offering._id,
            courseCode: code,
            type: slot.type,
            day: slot.day,
            startTime: slot.startTime,
            endTime: slot.endTime,
        }));
        // `mine` comes first, so any clash involving this course has it as `first`.
        const clash = findAllScheduleClashes([...mine, ...others])
            .find(({ first }) => first.offeringId.equals(offering._id));
        if (clash) {
            const { first, second } = clash;
            throw httpError(
                400,
                `${sessionLabel(first)} and ${sessionLabel(second)} overlap on ${first.day} (${first.startTime}–${first.endTime} and ${second.startTime}–${second.endTime}). Choose another session.`
            );
        }
    }

    // Reserve each new seat first, so a full session refuses the change before the old seat goes.
    // The seat is the group's, held on its representative; an older entry may hold it on another meeting.
    const before = new Set(SESSION_FIELDS.map(({ field }) => existing?.[field]).filter(Boolean).map(idKey));
    const beforeGroups = new Set([...before].map((id) => idKey(groupRepresentative(offering, id)?._id ?? id)));
    const after = new Set(chosen.map(({ slot }) => idKey(slot._id)));
    for (const { slot } of chosen.filter((item) => !beforeGroups.has(idKey(item.slot._id)))) {
        const reserved = await CourseOffering.updateOne(
            {
                _id: offering._id,
                slots: {
                    $elemMatch: {
                        _id: slot._id,
                        maxCapacity: slot.maxCapacity,
                        assignedCount: { $lt: slot.maxCapacity },
                    },
                },
            },
            { $inc: { "slots.$.assignedCount": 1 } },
            { session: dbSession }
        );
        if (reserved.modifiedCount !== 1) {
            throw httpError(409, `${code} ${slot.type} group ${slot.groupNumber} has no seats left. Choose another session.`);
        }
    }

    // Release seats no longer chosen. A session deleted since it was assigned has none to release.
    for (const slotId of [...before].filter((id) => !after.has(idKey(groupRepresentative(offering, id)?._id ?? id)))) {
        await CourseOffering.updateOne(
            { _id: offering._id, slots: { $elemMatch: { _id: slotId, assignedCount: { $gt: 0 } } } },
            { $inc: { "slots.$.assignedCount": -1 } },
            { session: dbSession }
        );
    }

    const entries = schedule.entries.map(toEntry);
    const owner = existing ? null : await settledExtraHoursOwner(schedule, offering, dbSession);
    const nextEntry = {
        ...(existing ? toEntry(existing) : { offering: offering._id, ...(owner && { extraHoursRequest: owner }) }),
        lectureSlot: choice.lectureSlot,
        tutorialSlot: choice.tutorialSlot,
        labSlot: choice.labSlot,
    };
    if (chosen.length === 0) {
        entries.splice(existingIndex, 1);
    } else if (existing) {
        entries[existingIndex] = nextEntry;
    } else {
        entries.push(nextEntry);
    }

    // The status and updatedAt filter makes the stale check and the write one step. __v changes
    // with every write, so an extra-hours request can tell the draft changed (Req 87).
    const written = await StudentSchedule.updateOne(
        { _id: schedule._id, status: schedule.status, updatedAt: schedule.updatedAt },
        { $set: { entries, updatedBy: actorId }, $inc: { __v: 1 } },
        { session: dbSession, runValidators: true }
    );
    if (written.modifiedCount !== 1) {
        throw httpError(409, STALE_SCHEDULE_MESSAGE);
    }

    return { changed: true, changes };
}

/** One sentence describing `changes` for the person who made them. */
export function describeSessionChanges(code, changes) {
    if (changes.length === 0) {
        return `${code}'s sessions are already assigned as chosen.`;
    }
    if (changes.every((change) => !change.to)) {
        return `${code}'s ${changes.map((change) => change.type).join(", ")} ${changes.length === 1 ? "session was removed and its seat" : "sessions were removed and their seats"} released.`;
    }
    if (changes.every((change) => !change.from)) {
        return `${code}'s sessions are assigned and the student's seats are reserved.`;
    }
    const group = (summary) => (summary.groupNumber ? `group ${summary.groupNumber}` : "a session that no longer exists");
    const parts = changes.map(({ type, from, to }) => {
        if (from && to) return `${type} moved from ${group(from)} to ${group(to)}`;
        if (to) return `${type} ${group(to)} assigned`;
        return `${type} ${group(from)} removed`;
    });
    return `${code}: ${parts.join("; ")}. Seats were updated.`;
}
