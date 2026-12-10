import AcademicTerm from "../models/AcademicTerm.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { buildSessions } from "../utils/schedule.js";
import { pickupLabel, weekdayOf } from "./carpool.js";

/**
 * Carpooling (Sprint 3, Member 8): matches a ride against a student's processed timetable.
 *
 * A morning (to_campus) ride fits when it gets the student to campus before their first class;
 * a return (from_campus) ride fits when it leaves after their last class ends. Rides only store a
 * departure time, so a morning arrival is estimated as departure + a per-area travel time (below).
 *
 * All dates are Cairo calendar days (YYYY-MM-DD) and all times are Cairo wall-clock times (HH:MM),
 * the same as Member 2's backend. Contract: docs/carpool-contract.md.
 */

// Rough one-way driving time, in minutes, from each pickup area to the GUC campus (New Cairo).
// These are estimates for showing "arrives about HH:MM"; they are not a routing service, so the
// student still judges the margin. Keep a key here for every PICKUP_POINTS key in RideOffer.js.
export const TRAVEL_MINUTES = {
    fifth_settlement: 15,
    new_cairo: 15,
    rehab: 20,
    madinaty: 25,
    shorouk: 25,
    mokattam: 35,
    obour: 35,
    nasr_city: 35,
    heliopolis: 40,
    maadi: 45,
    dokki_mohandessin: 55,
    zamalek: 55,
    sheikh_zayed: 60,
    october: 60,
};
const DEFAULT_TRAVEL_MINUTES = 45;

export function travelMinutes(pickupPoint) {
    return TRAVEL_MINUTES[pickupPoint] ?? DEFAULT_TRAVEL_MINUTES;
}

const DAY_INDEX = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
const CAIRO_DATE = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
});

/** A stored term Date (midnight UTC) as the Cairo calendar day it falls on. */
function cairoDay(value) {
    const parts = Object.fromEntries(
        CAIRO_DATE.formatToParts(new Date(value)).filter((part) => part.type !== "literal")
            .map((part) => [part.type, part.value])
    );
    return `${parts.year}-${parts.month}-${parts.day}`;
}

function toMinutes(time) {
    const [hours, mins] = time.split(":").map(Number);
    return hours * 60 + mins;
}

function toTime(mins) {
    const clamped = Math.max(0, Math.min(24 * 60 - 1, mins));
    return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

function utcOf(day) {
    const [year, month, dayOfMonth] = day.split("-").map(Number);
    return Date.UTC(year, month - 1, dayOfMonth);
}

/** The first date on or after teachingStart that falls on `weekday`, as a Cairo day string. */
function firstOccurrence(teachingStartDay, weekday) {
    const start = new Date(utcOf(teachingStartDay));
    const offset = (DAY_INDEX[weekday] - start.getUTCDay() + 7) % 7;
    start.setUTCDate(start.getUTCDate() + offset);
    return start.toISOString().slice(0, 10);
}

/** Whole weeks from `fromDay` to `toDay` (negative if toDay is earlier). */
function weeksBetween(fromDay, toDay) {
    return Math.round((utcOf(toDay) - utcOf(fromDay)) / (7 * 86400000));
}

/**
 * Does a slot meet on `rideDate`? The weekday already matches; a weekly slot always does, and a
 * biweekly slot meets on its first occurrence and every second week after it. With no usable
 * anchor the slot is treated as meeting (shown as "assuming it meets this week"), never hidden.
 */
function slotMeetsOn(slot, teachingStartDay, rideDate) {
    if (!slot.isBiweekly) return { meets: true, assumed: false };
    const first = firstOccurrence(teachingStartDay, slot.day);
    const weeks = weeksBetween(first, rideDate);
    if (weeks < 0) return { meets: true, assumed: true };
    return { meets: weeks % 2 === 0, assumed: false };
}

/**
 * The student's first and last class on `rideDate`, read from their processed schedule for the term
 * that contains the date. Returns a status the screen can explain:
 *  - "ready": `firstClassStart` and `lastClassEnd` are set.
 *  - "no_class": the student has a processed schedule but no class that day (a free day or weekend).
 *  - "no_schedule": no processed schedule for that term yet.
 *  - "outside_term": the date is in no term's teaching period.
 */
export async function loadScheduleContext(studentId, rideDate) {
    const weekday = weekdayOf(rideDate);
    const terms = await AcademicTerm.find({}).select("academicYear season teachingStartDate teachingEndDate").lean();
    const term = terms.find((item) => {
        const start = cairoDay(item.teachingStartDate);
        const end = cairoDay(item.teachingEndDate);
        return start <= rideDate && rideDate <= end;
    });
    if (!term) return { status: "outside_term", weekday };

    const termName = `${term.season} ${term.academicYear}`;
    const schedule = await StudentSchedule.findOne({ student: studentId, academicTerm: term._id, status: "processed" })
        .populate({ path: "entries.offering", populate: { path: "course", select: "canonicalCode title" } });
    if (!schedule) return { status: "no_schedule", weekday, termName };

    const teachingStartDay = cairoDay(term.teachingStartDate);
    const dayClasses = [];
    let assumed = false;
    for (const session of buildSessions(schedule.entries)) {
        if (session.day !== weekday) continue;
        const occurrence = slotMeetsOn(session, teachingStartDay, rideDate);
        if (!occurrence.meets) continue;
        if (occurrence.assumed) assumed = true;
        dayClasses.push(session);
    }
    if (!dayClasses.length) return { status: "no_class", weekday, termName };

    const starts = dayClasses.map((session) => session.startTime).sort();
    const ends = dayClasses.map((session) => session.endTime).sort();
    return {
        status: "ready",
        weekday,
        termName,
        firstClassStart: starts[0],
        lastClassEnd: ends[ends.length - 1],
        classCount: dayClasses.length,
        biweeklyAssumed: assumed,
    };
}

/**
 * How a ride (its direction, departure time and pickup area) fits `context`. `fits` is null when a
 * fit can't be decided (no class that day, no schedule, outside the term); `reason` always explains.
 */
export function fitForRide(context, { direction, departureTime, pickupPoint }) {
    if (context.status === "outside_term") {
        return { fits: null, status: "outside_term", reason: "This date is outside any teaching term, so there are no classes to match." };
    }
    if (context.status === "no_schedule") {
        return { fits: null, status: "no_schedule", reason: `You have no processed schedule for ${context.termName} yet, so rides can't be matched to your classes.` };
    }
    if (context.status === "no_class") {
        return { fits: null, status: "no_class", reason: `You have no classes on ${context.weekday}, so any ride works — pick what suits you.` };
    }

    const { firstClassStart, lastClassEnd } = context;
    if (direction === "to_campus") {
        const travel = travelMinutes(pickupPoint);
        const arrival = toTime(toMinutes(departureTime) + travel);
        const fits = toMinutes(arrival) <= toMinutes(firstClassStart);
        return {
            fits,
            status: fits ? "fits" : "arrives_late",
            firstClassStart,
            arrivalEstimate: arrival,
            travelMinutes: travel,
            reason: fits
                ? `About ${travel} min from ${pickupLabel(pickupPoint)}: leaving ${departureTime} arrives about ${arrival}, before your first class at ${firstClassStart}.`
                : `Leaving ${departureTime} arrives about ${arrival} (about ${travel} min from ${pickupLabel(pickupPoint)}), after your first class at ${firstClassStart}.`,
        };
    }

    const fits = toMinutes(departureTime) >= toMinutes(lastClassEnd);
    return {
        fits,
        status: fits ? "fits" : "leaves_early",
        lastClassEnd,
        reason: fits
            ? `Leaves ${departureTime}, after your last class ends at ${lastClassEnd}.`
            : `Leaves ${departureTime}, before your last class ends at ${lastClassEnd}.`,
    };
}

/** The parts of a schedule context safe to send to the student and show on the matching screen. */
export function publicContext(context) {
    return {
        status: context.status,
        weekday: context.weekday,
        termName: context.termName ?? null,
        firstClassStart: context.firstClassStart ?? null,
        lastClassEnd: context.lastClassEnd ?? null,
        classCount: context.classCount ?? 0,
        biweeklyAssumed: context.biweeklyAssumed ?? false,
    };
}
