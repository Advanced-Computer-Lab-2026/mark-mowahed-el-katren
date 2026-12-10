import CourseOffering from "../models/CourseOffering.js";
import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import { getAdvisingAllowance } from "./advisingAllowance.js";
import { checkBachelorCourseLimits, evaluateBachelorProjectEligibility } from "./bachelorProject.js";
import { getMandatoryCourseDecisions } from "./mandatoryCourses.js";
import { findAllScheduleClashes } from "../utils/scheduleConflicts.js";
import { draftOfferingIds, groupMeetings, groupSessions, requiredSessions } from "../utils/schedule.js";
import { ACTIVE_EXTRA_HOURS_STATUSES } from "./advisingCreditHours.js";

/**
 * Req 79: every validation issue in an advising schedule, read from what is saved.
 * Member 3's Req 80 (mark ready for student review) and Member 8's Req 81 (process)
 * call validateAdvisingSchedule and refuse while hasBlockingIssues is true.
 *
 * `schedule` needs `student` and `academicTerm` populated; `entries` and
 * `selectedCourses` may be IDs or populated. The rule is recorded in
 * docs/architecture.md under "Advising draft validation".
 */

// Extra hours count once the request is settled (paid or deferred), as in extraHoursOptions.js.
/** How often a type meets: "two lectures a week", "one lecture a week and one every other week". */
function describeSessions(count, type) {
    const words = ["no", "one", "two", "three", "four", "five", "six"];
    const whole = Math.floor(count);
    const half = count > whole;
    const weekly = whole > 0 ? `${words[whole] ?? whole} ${type}${whole === 1 ? "" : "s"} a week` : "";
    if (!half) return weekly || `no ${type}s`;
    return weekly ? `${weekly} and one every other week` : `one ${type} every other week`;
}

const SESSION_TYPES = [
    { type: "lecture", field: "lectureSlot", hours: "lectureHours" },
    { type: "tutorial", field: "tutorialSlot", hours: "tutorialHours" },
    { type: "lab", field: "labSlot", hours: "labHours" },
];

// Blocking issues first, in the order a person would fix them.
const CODE_ORDER = [
    "unpublished", "missing_mandatory", "bachelor_project", "prerequisite", "credit_hours", "missing_session",
    "session_missing", "clash", "capacity", "mandatory_not_offered",
];

function idKey(id) {
    return (id?._id ?? id)?.toString?.() ?? "";
}

function issue(code, message, { blocking = true, offering = null, courseCode = null } = {}) {
    return { code, blocking, message, offeringId: offering ? offering._id : null, courseCode };
}

function termLabel(term) {
    return `${term.season} ${term.academicYear}`;
}

function sessionLabel(session) {
    return `${session.courseCode} ${session.type}`;
}

export async function validateAdvisingSchedule(schedule, { session } = {}) {
    const { student, academicTerm: term } = schedule;
    const ids = draftOfferingIds(schedule);

    let offeringsQuery = CourseOffering.find({ _id: { $in: ids } }).populate("course");
    let activeRequestsQuery = ExtraHoursRequest.find({ student: student._id, academicTerm: term._id, status: { $in: ACTIVE_EXTRA_HOURS_STATUSES } })
        .select("totalExtraHours");
    let termOfferingsQuery = CourseOffering.find({ academicTerm: term._id, isPublished: true }).select("course");
    if (session) {
        offeringsQuery = offeringsQuery.session(session);
        activeRequestsQuery = activeRequestsQuery.session(session);
        termOfferingsQuery = termOfferingsQuery.session(session);
    }
    let offerings;
    let decisions;
    let activeRequests;
    let termOfferings;
    let bachelorEligibility;
    if (session) {
        // MongoDB does not support parallel operations within one transaction.
        offerings = await offeringsQuery;
        decisions = await getMandatoryCourseDecisions(student._id, term, { session });
        activeRequests = await activeRequestsQuery;
        termOfferings = await termOfferingsQuery;
        bachelorEligibility = schedule.bachelorProject
            ? await evaluateBachelorProjectEligibility(student, term, { session })
            : null;
    } else {
        [offerings, decisions, activeRequests, termOfferings, bachelorEligibility] = await Promise.all([
            offeringsQuery,
            getMandatoryCourseDecisions(student._id, term),
            activeRequestsQuery,
            termOfferingsQuery,
            schedule.bachelorProject ? evaluateBachelorProjectEligibility(student, term) : null,
        ]);
    }
    const offeringsById = new Map(offerings.map((offering) => [idKey(offering._id), offering]));
    const issues = [];

    // Unpublished or deleted offerings. Courses that still exist in this term are checked further.
    const courses = [];
    for (const id of ids) {
        const offering = offeringsById.get(id);
        if (!offering?.course) {
            issues.push(issue("unpublished", "A chosen course is no longer offered. Remove it from the draft."));
            continue;
        }
        const code = offering.course.canonicalCode;
        if (!offering.academicTerm.equals(term._id)) {
            issues.push(issue("unpublished", `${code} isn't offered in ${termLabel(term)}.`, { offering, courseCode: code }));
            continue;
        }
        if (!offering.isPublished) {
            issues.push(issue("unpublished", `${code} isn't published for ${termLabel(term)}.`, { offering, courseCode: code }));
        }
        courses.push(offering);
    }

    // Mandatory courses: failed or unattended, and never passed since.
    const passedCodes = new Set();
    const draftCourseIds = new Set(courses.map((offering) => idKey(offering.course._id)));
    const offeredCourseIds = new Set(termOfferings.map((offering) => idKey(offering.course)));
    for (const [courseId, decision] of decisions) {
        if (decision.basis === "passed" && decision.canonicalCode) {
            passedCodes.add(decision.canonicalCode);
        }
        if (!decision.isMandatory || draftCourseIds.has(courseId)) {
            continue;
        }
        const code = decision.canonicalCode ?? "A mandatory course";
        if (offeredCourseIds.has(courseId)) {
            issues.push(issue("missing_mandatory", `${code} is mandatory and isn't in the draft.`, { courseCode: code }));
        } else {
            issues.push(issue("mandatory_not_offered", `${code} is mandatory but isn't offered in ${termLabel(term)}.`, {
                blocking: false, courseCode: code,
            }));
        }
    }

    // Req 60: bachelor-project eligibility and accompanying-course limits (<=2 core, <=2 humanities, <=4 total).
    if (schedule.bachelorProject) {
        if (bachelorEligibility && !bachelorEligibility.eligible) {
            issues.push(issue("bachelor_project", `${student.fullName} is not eligible for the bachelor project: ${bachelorEligibility.summary}`));
        }
        const bachelorLimits = checkBachelorCourseLimits(courses.map((offering) => offering.course));
        for (const message of bachelorLimits.errors) {
            issues.push(issue("bachelor_project", message));
        }
    }

    // Prerequisites, for every course including mandatory ones: passed on a transcript.
    for (const offering of courses) {
        const missing = offering.course.prerequisites.filter((code) => !passedCodes.has(code));
        if (missing.length > 0) {
            const code = offering.course.canonicalCode;
            issues.push(issue("prerequisite", `${code} needs ${missing.join(", ")} passed first.`, { offering, courseCode: code }));
        }
    }

    // Credit hours: Req 60 treats courses alongside the bachelor project as extra hours;
    // otherwise use the Req 59 allowance plus settled extra hours.
    const total = courses.reduce((sum, offering) => sum + offering.course.creditHours, 0);
    const activeExtra = activeRequests.reduce((sum, request) => sum + request.totalExtraHours, 0);
    let allowed = null;
    if (schedule.bachelorProject) {
        allowed = 0;
        if (total > activeExtra) {
            issues.push(issue("credit_hours", `Courses taken with the bachelor project are treated as extra hours. The draft has ${total} credit hours, and ${activeExtra} approved extra ${activeExtra === 1 ? "hour is" : "hours are"} settled.`));
        }
    } else {
        try {
            allowed = getAdvisingAllowance(student).standardAllowance;
        } catch (error) {
            issues.push(issue("credit_hours", `The credit-hour allowance can't be calculated: ${error.message}`));
        }
        if (allowed !== null && total > allowed + activeExtra) {
            issues.push(issue("credit_hours", `The draft has ${total} credit hours; the allowance is ${allowed} plus ${activeExtra} approved extra ${activeExtra === 1 ? "hour" : "hours"}.`));
        }
    }

    // Sessions: each course needs a session of every type its hours call for (Reqs 76, 77).
    const entriesByOffering = new Map((schedule.entries ?? []).map((entry) => [idKey(entry.offering), entry]));
    const assigned = [];
    for (const offering of courses) {
        const code = offering.course.canonicalCode;
        const entry = entriesByOffering.get(idKey(offering._id));
        for (const { type, field, hours } of SESSION_TYPES) {
            const slotId = entry?.[field];
            if (!slotId) {
                if (offering.course[hours] > 0) {
                    const offered = offering.slots.some((slot) => slot.type === type);
                    issues.push(issue("missing_session", `${code} needs a ${type} session.${offered ? "" : ` Its offering has no ${type} sessions. An administrator needs to add one.`}`, { offering, courseCode: code }));
                }
                continue;
            }
            const meetings = groupMeetings(offering, slotId);
            const slot = meetings[0];
            if (!slot || slot.type !== type) {
                issues.push(issue("session_missing", `${code}'s assigned ${type} session no longer exists.`, { offering, courseCode: code }));
                continue;
            }
            // D02: the group must meet as often as the hours need (4 lecture hours: two lectures a week).
            const needed = requiredSessions(offering.course[hours]);
            const provided = groupSessions(offering, slot);
            if (provided < needed) {
                issues.push(issue("missing_session", `${code} needs ${describeSessions(needed, type)}, but ${type} group ${slot.groupNumber} has ${describeSessions(provided, type)}. An administrator needs to add the missing meeting to the group.`, { offering, courseCode: code }));
            }
            for (const meeting of meetings) {
                assigned.push({ offering, courseCode: code, type, slot, day: meeting.day, startTime: meeting.startTime, endTime: meeting.endTime });
            }
        }
    }

    // Timetable clashes: every overlapping pair, so all of them can be fixed at once.
    for (const { first, second } of findAllScheduleClashes(assigned)) {
        issues.push(issue("clash", `${sessionLabel(first)} and ${sessionLabel(second)} overlap on ${first.day} (${first.startTime}–${first.endTime} and ${second.startTime}–${second.endTime}).`, {
            offering: first.offering, courseCode: first.courseCode,
        }));
    }

    // Capacity: an assigned session reserves the student's seat (Req 76), so only more than full is a problem.
    // A group's meetings share one seat count, so each group is checked once.
    for (const session of assigned.filter((item, index) => assigned.findIndex((other) => other.slot === item.slot) === index)) {
        if (session.slot.assignedCount > session.slot.maxCapacity) {
            issues.push(issue("capacity", `${sessionLabel(session)} group ${session.slot.groupNumber} has more students than seats (${session.slot.assignedCount} of ${session.slot.maxCapacity}).`, {
                offering: session.offering, courseCode: session.courseCode,
            }));
        }
    }

    issues.sort((left, right) =>
        Number(right.blocking) - Number(left.blocking)
        || CODE_ORDER.indexOf(left.code) - CODE_ORDER.indexOf(right.code)
        || (left.courseCode ?? "").localeCompare(right.courseCode ?? "")
    );

    return {
        issues,
        blockingCount: issues.filter((item) => item.blocking).length,
        checkedAt: new Date(),
        creditHours: { total, allowed, activeExtra },
    };
}

export function hasBlockingIssues(result) {
    return result.blockingCount > 0;
}
