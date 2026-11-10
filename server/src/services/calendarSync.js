import crypto from "node:crypto";
import mongoose from "mongoose";
import CalendarConnection from "../models/CalendarConnection.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { buildSessions } from "../utils/schedule.js";
import { decryptCalendarToken } from "./calendarTokenCrypto.js";
import {
    GOOGLE_CALENDAR_NAME,
    UNIVERSITY_TIME_ZONE,
    createGoogleCalendar,
    deleteGoogleEvent,
    findGoogleCalendar,
    refreshGoogleAccessToken,
    upsertGoogleEvent,
} from "./googleCalendar.js";

const DAY_INDEX = {
    Sunday: 0,
    Monday: 1,
    Tuesday: 2,
    Wednesday: 3,
    Thursday: 4,
    Friday: 5,
    Saturday: 6,
};
const CAIRO_DATE_FORMAT = new Intl.DateTimeFormat("en-CA", {
    timeZone: UNIVERSITY_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

function httpError(statusCode, message, code = null) {
    return Object.assign(new Error(message), { statusCode, ...(code ? { code } : {}) });
}

function dateOnlyInCairo(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw httpError(409, "The academic term has invalid teaching dates.");
    const parts = Object.fromEntries(
        CAIRO_DATE_FORMAT.formatToParts(date)
            .filter((part) => part.type !== "literal")
            .map((part) => [part.type, part.value])
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
}

function utcDate(dateOnly) {
    const [year, month, day] = dateOnly.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day));
}

function formatDateOnly(date) {
    return date.toISOString().slice(0, 10);
}

function firstOccurrence(teachingStart, day) {
    const target = DAY_INDEX[day];
    if (target === undefined) throw httpError(409, "The processed schedule contains an unsupported teaching day.");
    const start = utcDate(teachingStart);
    const offset = (target - start.getUTCDay() + 7) % 7;
    start.setUTCDate(start.getUTCDate() + offset);
    return start;
}

function recurringCount(first, teachingEnd, intervalWeeks) {
    const end = utcDate(teachingEnd);
    const days = Math.floor((end.getTime() - first.getTime()) / 86400000);
    return days < 0 ? 0 : Math.floor(days / (7 * intervalWeeks)) + 1;
}

function eventIdForKey(eventKey) {
    return `guc${crypto.createHash("sha256").update(eventKey).digest("hex")}`;
}

function instructorNamesByOffering(schedule) {
    const names = new Map();
    for (const entry of schedule.entries) {
        const offering = entry.offering;
        if (!offering?._id) continue;
        names.set(
            String(offering._id),
            (offering.instructors ?? []).map((instructor) => instructor.fullName).filter(Boolean)
        );
    }
    return names;
}

export function buildCalendarEventSpecs(schedule) {
    const term = schedule.academicTerm;
    const teachingStart = dateOnlyInCairo(term?.teachingStartDate);
    const teachingEnd = dateOnlyInCairo(term?.teachingEndDate);
    if (utcDate(teachingStart) > utcDate(teachingEnd)) {
        throw httpError(409, "The academic term's teaching period is not valid.");
    }

    const instructors = instructorNamesByOffering(schedule);
    const sessions = buildSessions(schedule.entries);
    return sessions.map((session) => {
        const eventKey = `${schedule._id}:${session.offeringId}:${session.slotId}`;
        const first = firstOccurrence(teachingStart, session.day);
        const intervalWeeks = session.isBiweekly ? 2 : 1;
        const count = recurringCount(first, teachingEnd, intervalWeeks);
        if (count < 1) {
            throw httpError(409, `${session.courseCode} ${session.type} does not occur during the teaching period.`);
        }

        const instructorList = instructors.get(String(session.offeringId)) ?? [];
        const typeLabel = session.type.charAt(0).toUpperCase() + session.type.slice(1);
        const description = [
            `Slot: ${typeLabel}`,
            `Group: ${session.groupNumber}`,
            instructorList.length > 0 ? `Instructor${instructorList.length === 1 ? "" : "s"}: ${instructorList.join(", ")}` : null,
            "Synchronized from GUC Scheduling.",
        ].filter(Boolean).join("\n");
        const date = formatDateOnly(first);

        return {
            eventKey,
            providerEventId: eventIdForKey(eventKey),
            event: {
                summary: `${session.courseCode} — ${session.courseName}`,
                location: session.room,
                description,
                start: { dateTime: `${date}T${session.startTime}:00`, timeZone: UNIVERSITY_TIME_ZONE },
                end: { dateTime: `${date}T${session.endTime}:00`, timeZone: UNIVERSITY_TIME_ZONE },
                recurrence: [`RRULE:FREQ=WEEKLY;INTERVAL=${intervalWeeks};COUNT=${count}`],
                reminders: { useDefault: true },
                extendedProperties: {
                    private: {
                        source: "guc-scheduling",
                        academicTermId: String(term._id),
                        scheduleId: String(schedule._id),
                        eventKey,
                    },
                },
            },
        };
    });
}

async function loadProcessedSchedule(userId, academicTermId) {
    const filter = { student: userId };
    if (academicTermId !== undefined) {
        if (typeof academicTermId !== "string" || !mongoose.isValidObjectId(academicTermId)) {
            throw httpError(400, "The selected academic term is not valid.");
        }
        filter.academicTerm = academicTermId;
    }

    const schedule = await StudentSchedule.findOne(filter)
        .sort({ createdAt: -1 })
        .populate({
            path: "entries.offering",
            populate: [{ path: "course" }, { path: "instructors", select: "fullName email" }],
        })
        .populate("academicTerm");
    if (!schedule) throw httpError(404, "No schedule is available for synchronization.");
    if (schedule.status !== "processed") {
        throw httpError(409, "Your schedule must be processed before it can be synchronized.");
    }
    if (!schedule.academicTerm) throw httpError(409, "The schedule's academic term is no longer available.");
    return schedule;
}

async function acquireSyncLock(connectionId) {
    const now = new Date();
    const connection = await CalendarConnection.findOneAndUpdate(
        {
            _id: connectionId,
            $or: [
                { syncLockUntil: null },
                { syncLockUntil: { $exists: false } },
                { syncLockUntil: { $lte: now } },
            ],
        },
        { $set: { syncLockUntil: new Date(now.getTime() + 5 * 60 * 1000) } },
        { new: true }
    ).select("+refreshToken");
    if (!connection) throw httpError(409, "A calendar synchronization is already in progress.");
    return connection;
}

export async function synchronizeProcessedSchedule(userId, academicTermId) {
    const schedule = await loadProcessedSchedule(userId, academicTermId);
    const existingConnection = await CalendarConnection.findOne({ user: userId });
    if (!existingConnection?.isConnected) throw httpError(409, "Connect Google Calendar before synchronizing your schedule.");
    if (existingConnection.needsReconnect) {
        throw httpError(409, "Google Calendar access has expired. Connect Google Calendar again.", "CALENDAR_RECONNECT_REQUIRED");
    }

    const connection = await acquireSyncLock(existingConnection._id);
    try {
        if (!connection.refreshToken) {
            throw httpError(409, "Connect Google Calendar before synchronizing your schedule.");
        }
        const refreshToken = decryptCalendarToken(connection.refreshToken, userId);
        const token = await refreshGoogleAccessToken(refreshToken);
        let calendarId = connection.calendarId;
        let calendar = await findGoogleCalendar(token.access_token, calendarId);
        if (!calendar) {
            calendar = await createGoogleCalendar(token.access_token);
            calendarId = calendar.id;
        }

        const specs = buildCalendarEventSpecs(schedule);
        if (specs.length === 0) {
            throw httpError(409, "The processed schedule has no sessions to synchronize.");
        }

        const termId = String(schedule.academicTerm._id);
        const oldForTerm = connection.synchronizedEvents.filter(
            (item) => String(item.academicTerm) === termId
        );
        const desiredKeys = new Set(specs.map((item) => item.eventKey));
        const summary = { created: 0, updated: 0, deleted: 0, total: specs.length };
        const synchronizedForTerm = [];

        for (const spec of specs) {
            const result = await upsertGoogleEvent(
                token.access_token,
                calendarId,
                spec.providerEventId,
                spec.event
            );
            summary[result.action] += 1;
            synchronizedForTerm.push({
                academicTerm: schedule.academicTerm._id,
                schedule: schedule._id,
                eventKey: spec.eventKey,
                providerEventId: result.eventId,
            });
        }

        for (const stale of oldForTerm.filter((item) => !desiredKeys.has(item.eventKey))) {
            await deleteGoogleEvent(token.access_token, calendarId, stale.providerEventId);
            summary.deleted += 1;
        }

        const otherTerms = connection.synchronizedEvents
            .filter((item) => String(item.academicTerm) !== termId)
            .map((item) => item.toObject());
        await CalendarConnection.findByIdAndUpdate(connection._id, {
            $set: {
                calendarId,
                calendarName: calendar.summary || GOOGLE_CALENDAR_NAME,
                needsReconnect: false,
                lastSyncedAt: new Date(),
                lastSyncedSchedule: schedule._id,
                lastSyncedTerm: schedule.academicTerm._id,
                lastSyncSummary: summary,
                lastSyncError: null,
                synchronizedEvents: [...otherTerms, ...synchronizedForTerm],
            },
        });

        return {
            message: `${summary.total} schedule ${summary.total === 1 ? "event" : "events"} synchronized with Google Calendar.`,
            summary,
            academicTerm: {
                _id: schedule.academicTerm._id,
                academicYear: schedule.academicTerm.academicYear,
                season: schedule.academicTerm.season,
            },
            calendarName: calendar.summary || GOOGLE_CALENDAR_NAME,
        };
    } catch (error) {
        await CalendarConnection.findByIdAndUpdate(connection._id, {
            $set: {
                lastSyncError: error.message,
                ...(error.code === "CALENDAR_RECONNECT_REQUIRED" ? { needsReconnect: true } : {}),
            },
        }).catch(() => {});
        throw error;
    } finally {
        await CalendarConnection.updateOne(
            { _id: connection._id },
            { $set: { syncLockUntil: null } }
        ).catch(() => {});
    }
}
