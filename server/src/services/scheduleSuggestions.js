import CourseOffering from "../models/CourseOffering.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { ACTIVE_EXTRA_HOURS_STATUSES } from "./advisingCreditHours.js";
import { checkBachelorCourseLimits, classifyBachelorAccompanyingCourse } from "./bachelorProject.js";
import { eligibleOtherOfferings, isMandatoryCandidate, loadEligibilityContext } from "./courseEligibility.js";
import { hasBlockingIssues, validateAdvisingSchedule } from "./draftValidation.js";
import { getStudentSchedulingPreferenceSummary } from "./schedulingPreferenceLookup.js";
import {
    buildSessions,
    buildWeeklyCalendar,
    draftOfferingIds,
    groupMeetings,
    groupRepresentatives,
    groupSessions,
    requiredSessions,
    WEEK_DAYS,
} from "../utils/schedule.js";

/**
 * Advisor AI schedule examples (extra feature 5, Member 1): feasible timetables for an advising
 * draft, built and checked here so the language model (Member 10) only explains and ranks them and
 * never invents a slot. Nothing is saved and no seat is reserved: applying an example goes through
 * the usual save and session-assignment endpoints, which take the seats and check them again.
 *
 * The course set is the offered mandatory courses and the draft's courses, plus (unless addCourses
 * is false) eligible courses that fit the credit-hour allowance and the timetable. Every example
 * passes the Req 79 validator (validateAdvisingSchedule) on an unsaved copy of the draft. The
 * contract is recorded in docs/architecture.md under "Advisor schedule examples".
 */

const SESSION_TYPES = [
    { type: "lecture", field: "lectureSlot", hours: "lectureHours" },
    { type: "tutorial", field: "tutorialSlot", hours: "tutorialHours" },
    { type: "lab", field: "labSlot", hours: "labHours" },
];

export const MAX_SUGGESTIONS = 5;
const DEFAULT_SUGGESTIONS = 3;
// Each search stops after this many steps, so a large term can't keep the request running.
const SEARCH_STEPS = 1500;
const SOLUTIONS_PER_SEARCH = 25;
const FIT_CHECK_STEPS = 3000;
const MAX_ADDED_COURSE_TRIES = 12;

function idKey(id) {
    return (id?._id ?? id)?.toString?.() ?? "";
}

function termLabel(term) {
    return `${term.season} ${term.academicYear}`;
}

function hoursPhrase(count) {
    return `${count} credit ${count === 1 ? "hour" : "hours"}`;
}

function listPhrase(items) {
    if (items.length <= 1) return items.join("");
    return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function reason(code, message, courseCode = null) {
    return { code, courseCode, message };
}

function overlaps(first, second) {
    return first.day === second.day && first.startTime < second.endTime && second.startTime < first.endTime;
}

/* ------------------------------------------------------------------ */
/* Preferences                                                         */
/* ------------------------------------------------------------------ */

export function describePreference(item) {
    const range = item.startTime && item.endTime ? `${item.startTime}–${item.endTime}` : "";
    switch (item.type) {
        case "preferred_day": return `Prefers classes on ${item.day}`;
        case "avoided_day": return `Avoids ${item.day}`;
        case "desired_day_off": return `Wants ${item.day} off`;
        case "preferred_time_range": return `Prefers ${item.day} ${range}`;
        case "avoided_time_range": return `Avoids ${item.day} ${range}`;
        case "preferred_group": return `Prefers group ${item.groupNumber}`;
        default: return item.type;
    }
}

function weight(item) {
    return 1 / item.priority;
}

function sameGroup(left, right) {
    return String(left).trim().toLowerCase() === String(right).trim().toLowerCase();
}

/** How much one group helps or hurts the preferences on its own; used to try good groups first. */
function optionScore(option, preferences) {
    let score = 0;
    for (const item of preferences) {
        const w = weight(item);
        if (item.type === "preferred_group") {
            if (sameGroup(option.groupNumber, item.groupNumber)) score += w;
            continue;
        }
        for (const meeting of option.meetings) {
            if (meeting.day !== item.day) continue;
            if (item.type === "avoided_day" || item.type === "desired_day_off") score -= w;
            if (item.type === "preferred_day") score += w / 4;
            if (item.type === "avoided_time_range" && meeting.startTime < item.endTime && item.startTime < meeting.endTime) score -= w;
            if (item.type === "preferred_time_range") {
                score += meeting.startTime >= item.startTime && meeting.endTime <= item.endTime ? w / 2 : -w / 2;
            }
        }
    }
    return score;
}

/** Which preferences a complete timetable meets, and its overall score. */
function evaluate(chosen, variables, preferences, fewerCampusDays) {
    const meetings = chosen.flatMap((option) => option.meetings);
    const days = new Set(meetings.map((meeting) => meeting.day));
    const met = [];
    const unmet = [];
    let score = 0;

    for (const item of preferences) {
        let isMet;
        let note = null;
        if (item.type === "preferred_day") {
            isMet = days.has(item.day);
        } else if (item.type === "avoided_day" || item.type === "desired_day_off") {
            isMet = !days.has(item.day);
        } else if (item.type === "preferred_time_range") {
            isMet = meetings.filter((meeting) => meeting.day === item.day)
                .every((meeting) => meeting.startTime >= item.startTime && meeting.endTime <= item.endTime);
        } else if (item.type === "avoided_time_range") {
            isMet = !meetings.some((meeting) => overlaps(meeting, { day: item.day, startTime: item.startTime, endTime: item.endTime }));
        } else {
            // Where a course offers the group, it is chosen.
            const offering = variables.map((variable, index) => ({ variable, option: chosen[index] }))
                .filter(({ variable }) => variable.options.some((option) => sameGroup(option.groupNumber, item.groupNumber)));
            isMet = offering.length > 0 && offering.every(({ option }) => sameGroup(option.groupNumber, item.groupNumber));
            if (offering.length === 0) note = `No chosen course has an open group ${item.groupNumber}.`;
        }
        const label = describePreference(item);
        (isMet ? met : unmet).push(note ? `${label} (${note})` : label);
        if (isMet) score += weight(item);
    }

    // Fewer campus days: a strong goal when asked for, otherwise a tie-breaker, as is a shorter day.
    score -= days.size * (fewerCampusDays ? 1 : 0.01);
    return { score, met, unmet, days };
}

/* ------------------------------------------------------------------ */
/* Courses and their session groups                                    */
/* ------------------------------------------------------------------ */

/** Slot IDs the draft already holds for an offering; the student keeps that seat even if the group is full. */
function heldSlotIds(schedule, offering) {
    const entry = (schedule.entries ?? []).find((item) => idKey(item.offering) === idKey(offering._id));
    return new Set(SESSION_TYPES.map(({ field }) => idKey(entry?.[field])).filter(Boolean));
}

/**
 * One variable per session type a course needs, with the groups the student could join: groups that
 * meet often enough for the hours and have a free seat. `problem` explains a type with no such group.
 */
function courseVariables(schedule, offering) {
    const course = offering.course;
    const code = course.canonicalCode;
    const held = heldSlotIds(schedule, offering);
    const variables = [];
    for (const { type, field, hours } of SESSION_TYPES) {
        if (!(course[hours] > 0)) continue;
        const needed = requiredSessions(course[hours]);
        const groups = groupRepresentatives(offering, type);
        const adequate = groups.filter((rep) => groupSessions(offering, rep) >= needed);
        const open = adequate.filter((rep) => rep.assignedCount < rep.maxCapacity || held.has(idKey(rep._id)));
        const fullGroups = adequate.filter((rep) => !open.includes(rep)).map((rep) => rep.groupNumber);

        let problem = null;
        if (groups.length === 0) {
            problem = reason("missing_session", `${code} has no ${type} sessions in this term. An administrator needs to add one.`, code);
        } else if (adequate.length === 0) {
            problem = reason("missing_session", `No ${type} group of ${code} meets often enough for its ${course[hours]} ${type} hours.`, code);
        } else if (open.length === 0) {
            problem = reason("capacity", `Every ${type} group of ${code} is full (${fullGroups.length === 1 ? "group" : "groups"} ${listPhrase(fullGroups)}).`, code);
        }

        variables.push({
            offering,
            code,
            type,
            field,
            fullGroups,
            problem,
            options: open.map((rep) => ({
                slotId: rep._id,
                groupNumber: rep.groupNumber,
                meetings: groupMeetings(offering, rep).map((slot) => ({
                    day: slot.day, startTime: slot.startTime, endTime: slot.endTime,
                })),
            })),
        });
    }
    return variables;
}

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

/**
 * Depth-first search over the variables, most constrained first, trying groups in the order
 * `rank` gives. Returns complete clash-free choices (one option per variable, by index) and
 * whether every possibility was tried.
 */
function search(variables, { rank, steps = SEARCH_STEPS, maxSolutions = SOLUTIONS_PER_SEARCH }) {
    const solutions = [];
    const chosen = new Array(variables.length).fill(null);
    const placed = [];
    let used = 0;
    let complete = true;

    const fits = (option) => option.meetings.every((meeting) => placed.every((other) => !overlaps(meeting, other)));

    function step(remaining) {
        if (used >= steps) {
            complete = false;
            return;
        }
        used += 1;
        if (remaining.length === 0) {
            solutions.push(chosen.slice());
            return;
        }
        let next = -1;
        let nextOptions = null;
        for (const index of remaining) {
            const options = variables[index].options.filter(fits);
            if (nextOptions === null || options.length < nextOptions.length) {
                next = index;
                nextOptions = options;
            }
            if (options.length === 0) break;
        }
        const rest = remaining.filter((index) => index !== next);
        for (const option of rank(nextOptions, placed)) {
            chosen[next] = option;
            placed.push(...option.meetings);
            step(rest);
            placed.length -= option.meetings.length;
            chosen[next] = null;
            if (solutions.length >= maxSolutions) {
                complete = false;
                return;
            }
            if (used >= steps) {
                complete = false;
                return;
            }
        }
    }

    step(variables.map((_, index) => index));
    return { solutions, complete };
}

function newDays(option, placed) {
    const days = new Set(placed.map((meeting) => meeting.day));
    return new Set(option.meetings.map((meeting) => meeting.day).filter((day) => !days.has(day))).size;
}

/** Orders that steer the search towards different kinds of timetable, so the examples differ. */
function strategies(preferences) {
    const byPreference = (options) => [...options].sort((left, right) => optionScore(right, preferences) - optionScore(left, preferences));
    const compact = (options, placed) => [...options].sort((left, right) =>
        newDays(left, placed) - newDays(right, placed) || optionScore(right, preferences) - optionScore(left, preferences));
    const keepFree = (day) => (options, placed) => [...options].sort((left, right) =>
        Number(left.meetings.some((meeting) => meeting.day === day)) - Number(right.meetings.some((meeting) => meeting.day === day))
        || newDays(left, placed) - newDays(right, placed)
        || optionScore(right, preferences) - optionScore(left, preferences));
    return [byPreference, compact, ...WEEK_DAYS.map(keepFree)];
}

function solutionKey(solution) {
    return solution.map((option) => idKey(option.slotId)).join("|");
}

function fitsTimetable(variables) {
    if (variables.some((variable) => variable.problem)) return false;
    return search(variables, { rank: (options) => options, steps: FIT_CHECK_STEPS, maxSolutions: 1 }).solutions.length > 0;
}

/** Why the fixed courses have no clash-free timetable. */
function explainNoTimetable(variables, searchComplete) {
    const fullNote = (variable) => (variable.fullGroups.length
        ? ` Full ${variable.type} ${variable.fullGroups.length === 1 ? "group" : "groups"} ${listPhrase(variable.fullGroups)} of ${variable.code} ${variable.fullGroups.length === 1 ? "was" : "were"} left out.`
        : "");
    const reasons = [];
    for (let i = 0; i < variables.length; i += 1) {
        for (let j = i + 1; j < variables.length; j += 1) {
            const first = variables[i];
            const second = variables[j];
            const alwaysClash = first.options.every((left) => second.options.every((right) =>
                left.meetings.some((meeting) => right.meetings.some((other) => overlaps(meeting, other)))));
            if (alwaysClash) {
                reasons.push(reason("clash", `Every open ${first.type} group of ${first.code} clashes with every open ${second.type} group of ${second.code}.${fullNote(first)}${fullNote(second)}`, first.code));
            }
        }
    }
    if (reasons.length) return reasons;
    if (!searchComplete) {
        return [reason("search_limit", "No timetable was found before the search limit. Try removing a course from the draft.")];
    }
    const codes = [...new Set(variables.map((variable) => variable.code))];
    const full = variables.map(fullNote).join("");
    return [reason("clash", `The open groups of ${listPhrase(codes)} can't be combined without a clash.${full}`)];
}

/* ------------------------------------------------------------------ */
/* Examples                                                            */
/* ------------------------------------------------------------------ */

/** The best examples, preferring ones that leave different days free. */
function pickDistinct(ranked, limit) {
    const picked = [];
    const daysOf = (item) => [...item.evaluation.days].sort().join(",");
    const differentGroups = (left, right) => left.solution.filter((option, index) => idKey(option.slotId) !== idKey(right.solution[index].slotId)).length;
    for (const item of ranked) {
        if (picked.length >= limit) break;
        if (!picked.some((other) => daysOf(other) === daysOf(item))) picked.push(item);
    }
    for (const item of ranked) {
        if (picked.length >= limit) break;
        if (!picked.includes(item) && picked.every((other) => differentGroups(other, item) >= 2)) picked.push(item);
    }
    for (const item of ranked) {
        if (picked.length >= limit) break;
        if (!picked.includes(item)) picked.push(item);
    }
    return picked.sort((left, right) => ranked.indexOf(left) - ranked.indexOf(right));
}

function entriesFor(courses, variables, solution) {
    return courses.map(({ offering }) => {
        const entry = { offering, lectureSlot: null, tutorialSlot: null, labSlot: null };
        variables.forEach((variable, index) => {
            if (variable.offering === offering) entry[variable.field] = solution[index].slotId;
        });
        return entry;
    });
}

function summarize(sessions) {
    const calendar = buildWeeklyCalendar(sessions);
    const campusDays = calendar.days.filter((day) => day.sessions.length > 0).map((day) => day.day);
    const times = sessions.map((session) => [session.startTime, session.endTime]);
    return {
        calendar,
        summary: {
            campusDays,
            campusDayCount: campusDays.length,
            daysOff: calendar.daysOff,
            earliestStart: times.length ? times.map(([start]) => start).sort()[0] : null,
            latestEnd: times.length ? times.map(([, end]) => end).sort().at(-1) : null,
        },
    };
}

function tradeoffs(example, best) {
    const notes = example.preferences.unmet.map((label) => `Misses: ${label}.`);
    if (best && best !== example) {
        const difference = example.summary.campusDayCount - best.summary.campusDayCount;
        if (difference !== 0) {
            notes.push(`${Math.abs(difference)} ${difference > 0 ? "more" : "fewer"} campus ${Math.abs(difference) === 1 ? "day" : "days"} than example 1.`);
        }
        const freed = example.summary.daysOff.filter((day) => !best.summary.daysOff.includes(day));
        if (freed.length) notes.push(`Leaves ${listPhrase(freed)} free, unlike example 1.`);
        if (example.summary.earliestStart && best.summary.earliestStart && example.summary.earliestStart !== best.summary.earliestStart) {
            notes.push(`Earliest class at ${example.summary.earliestStart} (example 1: ${best.summary.earliestStart}).`);
        }
        if (example.summary.latestEnd && best.summary.latestEnd && example.summary.latestEnd !== best.summary.latestEnd) {
            notes.push(`Last class ends at ${example.summary.latestEnd} (example 1: ${best.summary.latestEnd}).`);
        }
    }
    return notes;
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

/**
 * `schedule` is a draft from findDraft (student, academicTerm and entries.offering populated).
 * `preferences` replaces the student's saved preferences for this request (validated by the caller);
 * null uses the saved ones for the draft's term.
 */
export async function suggestSchedules({
    schedule,
    preferences = null,
    fewerCampusDays = false,
    addCourses = true,
    limit = DEFAULT_SUGGESTIONS,
}) {
    const { student, academicTerm: term } = schedule;
    const draftIds = draftOfferingIds(schedule);
    const [context, termOfferings, draftOfferings, activeRequests, saved] = await Promise.all([
        loadEligibilityContext(student, term),
        CourseOffering.find({ academicTerm: term._id, isPublished: true }).populate("course"),
        CourseOffering.find({ _id: { $in: draftIds } }).populate("course"),
        ExtraHoursRequest.find({ student: student._id, academicTerm: term._id, status: { $in: ACTIVE_EXTRA_HOURS_STATUSES } })
            .select("totalExtraHours"),
        preferences ? null : getStudentSchedulingPreferenceSummary(student._id, term._id),
    ]);
    const preferencesUsed = preferences ?? saved?.preferences ?? [];
    const result = (fields) => ({
        candidates: [],
        noFit: null,
        courseSet: null,
        preferencesUsed: { source: preferences ? "request" : saved ? "student" : "none", items: preferencesUsed, fewerCampusDays },
        checkedAt: new Date(),
        ...fields,
    });
    const noFit = (reasons, courseSet = null) => result({ noFit: { reasons }, courseSet });

    // Credit hours: the Req 59 allowance plus settled extra hours; with the bachelor project, only extra hours (Req 60).
    const activeExtra = activeRequests.reduce((sum, request) => sum + request.totalExtraHours, 0);
    let allowed = 0;
    if (!schedule.bachelorProject) {
        try {
            allowed = getAdvisingAllowance(student).standardAllowance;
        } catch (error) {
            return noFit([reason("credit_hours", `The credit-hour allowance can't be calculated: ${error.message}`)]);
        }
    }
    const maxHours = allowed + activeExtra;

    // Courses every example keeps: the draft's courses and the offered mandatory ones.
    const reasons = [];
    const fixed = [];
    const fixedCourseIds = new Set();
    const draftById = new Map(draftOfferings.map((offering) => [idKey(offering._id), offering]));
    for (const id of draftIds) {
        const offering = draftById.get(id);
        if (!offering?.course) {
            reasons.push(reason("unpublished", "A course in the draft is no longer offered. Remove it from the draft first."));
            continue;
        }
        const code = offering.course.canonicalCode;
        if (!offering.academicTerm.equals(term._id) || !offering.isPublished) {
            reasons.push(reason("unpublished", `${code} isn't published for ${termLabel(term)}. Remove it from the draft first.`, code));
            continue;
        }
        fixed.push({ offering, source: isMandatoryCandidate(offering.course, context) ? "mandatory" : "draft" });
        fixedCourseIds.add(idKey(offering.course._id));
    }
    for (const offering of termOfferings) {
        if (!offering.course || fixedCourseIds.has(idKey(offering.course._id))) continue;
        if (isMandatoryCandidate(offering.course, context)) {
            fixed.push({ offering, source: "mandatory" });
            fixedCourseIds.add(idKey(offering.course._id));
        }
    }
    if (reasons.length) return noFit(reasons);

    const fixedHours = fixed.reduce((sum, { offering }) => sum + offering.course.creditHours, 0);
    if (fixedHours > maxHours) {
        return noFit([reason("credit_hours", schedule.bachelorProject
            ? `Courses taken with the bachelor project count as extra hours. The draft and mandatory courses come to ${hoursPhrase(fixedHours)}, and ${hoursPhrase(activeExtra)} of approved extra hours are settled.`
            : `The draft and mandatory courses come to ${hoursPhrase(fixedHours)}; the allowance is ${allowed} plus ${activeExtra} approved extra hours.`)]);
    }
    if (schedule.bachelorProject) {
        const limits = checkBachelorCourseLimits(fixed.map(({ offering }) => offering.course));
        if (!limits.valid) return noFit(limits.errors.map((message) => reason("bachelor_project", message)));
    }

    const fixedVariables = fixed.flatMap(({ offering }) => courseVariables(schedule, offering));
    const problems = fixedVariables.filter((variable) => variable.problem).map((variable) => variable.problem);
    if (problems.length) return noFit(problems);
    if (!fitsTimetable(fixedVariables)) {
        const check = search(fixedVariables, { rank: (options) => options, steps: FIT_CHECK_STEPS, maxSolutions: 1 });
        return noFit(explainNoTimetable(fixedVariables, check.complete));
    }

    // Other eligible courses, earliest recommended semester first, while the hours and the timetable allow.
    const added = [];
    const leftOut = [];
    let variables = fixedVariables;
    let hours = fixedHours;
    if (addCourses) {
        const seenCourses = new Set(fixedCourseIds);
        const others = eligibleOtherOfferings(termOfferings, context, new Set(fixed.map(({ offering }) => idKey(offering._id))))
            .filter((offering) => {
                const key = idKey(offering.course._id);
                if (seenCourses.has(key)) return false;
                seenCourses.add(key);
                return true;
            })
            .filter((offering) => !schedule.bachelorProject || classifyBachelorAccompanyingCourse(offering.course) !== "other");
        let tries = 0;
        for (const offering of others) {
            const code = offering.course.canonicalCode;
            if (hours + offering.course.creditHours > maxHours) continue;
            if (schedule.bachelorProject
                && !checkBachelorCourseLimits([...fixed, ...added].map((item) => item.offering.course).concat(offering.course)).valid) {
                continue;
            }
            if (tries >= MAX_ADDED_COURSE_TRIES) break;
            tries += 1;
            const extra = courseVariables(schedule, offering);
            const problem = extra.find((variable) => variable.problem)?.problem;
            if (problem) {
                leftOut.push({ courseCode: code, reason: problem.message });
                continue;
            }
            // A course added here must not take away a day the student wants free; a chosen one may.
            const freeDays = preferencesUsed.filter((item) => item.type === "desired_day_off" || item.type === "avoided_day")
                .map((item) => item.day);
            const forcedDay = freeDays.find((day) => extra.some((variable) =>
                variable.options.every((option) => option.meetings.some((meeting) => meeting.day === day))));
            if (forcedDay) {
                leftOut.push({ courseCode: code, reason: `Every group of ${code} meets on ${forcedDay}, which the student wants free.` });
                continue;
            }
            if (!fitsTimetable([...variables, ...extra])) {
                leftOut.push({ courseCode: code, reason: `${code} can't be added without a clash.` });
                continue;
            }
            added.push({ offering, source: "added" });
            variables = [...variables, ...extra];
            hours += offering.course.creditHours;
        }
    }

    const courses = [...fixed, ...added];
    const courseSet = {
        kept: fixed.map(({ offering, source }) => ({ courseCode: offering.course.canonicalCode, source })),
        added: added.map(({ offering }) => offering.course.canonicalCode),
        leftOut,
        creditHours: { total: hours, allowed, activeExtra },
    };
    if (courses.length === 0) {
        return noFit([reason("no_courses", `There are no mandatory, chosen or eligible courses to schedule in ${termLabel(term)}.`)], courseSet);
    }

    // Search with several orders, score every timetable found and keep the best distinct ones.
    const found = new Map();
    for (const rank of strategies(preferencesUsed)) {
        for (const solution of search(variables, { rank }).solutions) {
            const key = solutionKey(solution);
            if (!found.has(key)) {
                found.set(key, { key, solution, evaluation: evaluate(solution, variables, preferencesUsed, fewerCampusDays) });
            }
        }
    }
    const ranked = [...found.values()].sort((left, right) =>
        right.evaluation.score - left.evaluation.score
        || left.evaluation.days.size - right.evaluation.days.size
        || left.key.localeCompare(right.key));
    const picked = pickDistinct(ranked, Math.min(Math.max(1, limit), MAX_SUGGESTIONS));

    // The Req 79 validator on an unsaved copy of the draft. It reads saved seat counts, so the
    // free-seat check above is what keeps full groups out of a preview.
    const checked = await Promise.all(picked.map(async (item) => {
        const entries = entriesFor(courses, variables, item.solution);
        const validation = await validateAdvisingSchedule({
            student,
            academicTerm: term,
            selectedCourses: courses.map(({ offering }) => offering._id),
            entries,
            bachelorProject: schedule.bachelorProject,
        });
        return { item, entries, validation };
    }));
    const valid = checked.filter(({ validation }) => !hasBlockingIssues(validation));
    if (valid.length === 0) {
        const blocking = checked[0]?.validation.issues.filter((issue) => issue.blocking) ?? [];
        return noFit(blocking.map((issue) => reason(issue.code, issue.message, issue.courseCode)), courseSet);
    }

    const candidates = valid.map(({ item, entries, validation }, index) => {
        const sessions = buildSessions(entries);
        const { calendar, summary } = summarize(sessions);
        return {
            key: item.key,
            rank: index + 1,
            selectedCourses: courses.map(({ offering }) => idKey(offering._id)),
            courses: courses.map(({ offering, source }) => ({
                offeringId: offering._id,
                courseId: offering.course._id,
                courseCode: offering.course.canonicalCode,
                title: offering.course.title,
                creditHours: offering.course.creditHours,
                source,
            })),
            entries: entries.map((entry) => ({
                offeringId: entry.offering._id,
                lectureSlot: entry.lectureSlot,
                tutorialSlot: entry.tutorialSlot,
                labSlot: entry.labSlot,
            })),
            sessions,
            calendar,
            summary,
            creditHours: validation.creditHours,
            preferences: { met: item.evaluation.met, unmet: item.evaluation.unmet, score: Number(item.evaluation.score.toFixed(3)) },
            notes: validation.issues.filter((issue) => !issue.blocking).map((issue) => issue.message),
        };
    });
    for (const candidate of candidates) {
        candidate.tradeoffs = tradeoffs(candidate, candidates[0]);
    }

    return result({ candidates, courseSet });
}
