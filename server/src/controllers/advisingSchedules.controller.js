import mongoose from "mongoose";
import AcademicTerm from "../models/AcademicTerm.js";
import CourseOffering from "../models/CourseOffering.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { Student } from "../models/User.js";
import {
    courseIneligibilityReason,
    eligibleOtherOfferings,
    isMandatoryCandidate,
    loadEligibilityContext,
} from "../services/courseEligibility.js";
import { validateAdvisingSchedule } from "../services/draftValidation.js";
import { getAdvisingCreditHours } from "../services/advisingCreditHours.js";
import {
    BACHELOR_PROJECT_SEASONS,
    checkBachelorCourseLimits,
    classifyBachelorAccompanyingCourse,
    evaluateBachelorProjectEligibility,
} from "../services/bachelorProject.js";
import { getMandatoryCourseDecisions } from "../services/mandatoryCourses.js";
import { getStudentSchedulingPreferenceSummary } from "../services/schedulingPreferenceLookup.js";
import { buildSessions, draftOfferingIds, groupMeetings, groupRepresentatives, groupSessions, requiredSessions } from "../utils/schedule.js";

/**
 * Advising draft schedules (Member 1): create a draft (Req 62), list the other eligible
 * courses (Req 70), show a course's sessions (Req 75) and save the draft (Req 74).
 * Any advisor in the advising system, or a coordinator, may work on any advising
 * student's draft (Reqs 50, 53, 62). Seats are never touched here (Reqs 76, 77).
 */

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

const STUDENT_NOT_FOUND = "Advising student not found.";
const DRAFT_NOT_FOUND = "Draft schedule not found.";
const NOT_IN_TERM = "This course isn't offered in this draft's term.";

const STATUS_PHRASES = {
    ready_for_student_review: "ready for student review",
    processed: "processed",
};

const OFFERING_POPULATE = [
    { path: "course" },
    { path: "instructors", select: "fullName email" },
];

function idKey(id) {
    return id?.toString?.() ?? "";
}

function termLabel(term) {
    return `${term.season} ${term.academicYear}`;
}

function advisingDeadlinePassed(term) {
    return Date.now() > new Date(term.advisingDeadline).getTime();
}

function deadlineMessage(term) {
    return `The advising deadline for ${termLabel(term)} has passed, so drafts can't be created or changed.`;
}

// Why the draft can't be edited right now, or null when it can.
export function editBlockedReason(schedule) {
    if (schedule.student.studentType !== "advising") {
        return "Only an advising student's draft can be edited.";
    }
    if (!schedule.student.isActive) {
        return "This student's account is deactivated, so the draft can't be changed.";
    }
    if (schedule.status !== "draft") {
        return `Only a draft can be edited. This schedule is ${STATUS_PHRASES[schedule.status] ?? schedule.status}.`;
    }
    if (advisingDeadlinePassed(schedule.academicTerm)) {
        return deadlineMessage(schedule.academicTerm);
    }
    return null;
}

async function findAdvisingStudent(req, studentId) {
    if (!mongoose.isValidObjectId(studentId)) {
        throw httpError(404, STUDENT_NOT_FOUND);
    }

    const student = await Student.findById(studentId);
    if (!student) {
        throw httpError(404, STUDENT_NOT_FOUND);
    }
    if (student.studentType !== "advising") {
        // Advisors only ever see advising students, so for them this student doesn't exist.
        if (req.user.permissionRole === "advisor") {
            throw httpError(404, STUDENT_NOT_FOUND);
        }
        throw httpError(400, "Draft schedules are only for advising students.");
    }

    return student;
}

export async function findDraft(scheduleId) {
    if (!mongoose.isValidObjectId(scheduleId)) {
        throw httpError(404, DRAFT_NOT_FOUND);
    }

    const schedule = await StudentSchedule.findOne({ _id: scheduleId, scheduleType: "advising" })
        .populate("student")
        .populate("academicTerm")
        .populate("updatedBy", "fullName")
        .populate("readyForReviewBy", "fullName")
        .populate("reopenedBy", "fullName")
        .populate("bachelorProject.addedBy", "fullName")
        .populate({ path: "entries.offering", populate: { path: "course" } });
    if (!schedule || !schedule.student || !schedule.academicTerm) {
        throw httpError(404, DRAFT_NOT_FOUND);
    }

    return schedule;
}

// Selected offerings keyed by ID. A deleted offering is simply absent (Req 26).
async function loadSelectedOfferings(ids) {
    if (ids.length === 0) {
        return new Map();
    }
    const offerings = await CourseOffering.find({ _id: { $in: ids } }).populate("course");
    return new Map(offerings.map((offering) => [idKey(offering._id), offering]));
}

function selectedCourseView(offeringId, offering, academicTermId, context) {
    if (!offering?.course || !offering.academicTerm.equals(academicTermId)) {
        return { offeringId, available: false, isMandatory: false };
    }
    const { course } = offering;
    return {
        offeringId,
        courseId: course._id,
        canonicalCode: course.canonicalCode,
        title: course.title,
        creditHours: course.creditHours,
        // Same fields as the eligible list, so a course removed in the editor reads the same when offered back.
        recommendedSemester: context.major ? course.recommendedSemesterFor(context.major) : course.recommendedSemester,
        prerequisites: course.prerequisites,
        isPublished: offering.isPublished,
        isMandatory: isMandatoryCandidate(course, context),
        bachelorCategory: classifyBachelorAccompanyingCourse(course),
        available: true,
    };
}

async function loadOfferedMandatoryByCourseId(termId, decisions) {
    const mandatoryCourseIds = [];
    for (const [courseId, decision] of decisions) {
        if (decision.isMandatory) {
            mandatoryCourseIds.push(courseId);
        }
    }
    if (mandatoryCourseIds.length === 0) {
        return new Map();
    }
    const offerings = await CourseOffering.find({
        academicTerm: termId,
        isPublished: true,
        course: { $in: mandatoryCourseIds },
    }).populate("course");
    const byCourseId = new Map();
    for (const offering of offerings) {
        if (!offering.course) continue;
        const key = idKey(offering.course._id);
        if (!byCourseId.has(key)) {
            byCourseId.set(key, offering);
        }
    }
    return byCourseId;
}

export async function serializeDraft(schedule) {
    const term = schedule.academicTerm;
    const [offerings, context, decisions, bachelorProjectEligibility] = await Promise.all([
        loadSelectedOfferings(draftOfferingIds(schedule)),
        loadEligibilityContext(schedule.student, term),
        getMandatoryCourseDecisions(schedule.student._id, term),
        evaluateBachelorProjectEligibility(schedule.student, term),
    ]);
    const [schedulingPreferences, creditHours, mandatoryOfferingsByCourse] = await Promise.all([
        getStudentSchedulingPreferenceSummary(schedule.student._id, term._id),
        getAdvisingCreditHours(schedule, { offerings: [...offerings.values()] }),
        loadOfferedMandatoryByCourseId(term._id, decisions),
    ]);
    const blockedReason = editBlockedReason(schedule);

    const selectedCourseIds = new Set(
        [...offerings.values()]
            .filter((offering) => offering?.course && offering.academicTerm.equals(term._id))
            .map((offering) => idKey(offering.course._id))
    );

    const mandatoryCourses = [];
    for (const [courseId, decision] of decisions) {
        if (!decision.isMandatory) continue;
        const offering = mandatoryOfferingsByCourse.get(courseId) ?? null;
        const courseObj = offering?.course;
        mandatoryCourses.push({
            courseId,
            offeringId: offering ? idKey(offering._id) : null,
            canonicalCode: decision.canonicalCode ?? courseObj?.canonicalCode ?? null,
            title: decision.title ?? courseObj?.title ?? null,
            creditHours: decision.creditHours ?? courseObj?.creditHours ?? 0,
            basis: decision.basis,
            sourceTerm: decision.sourceTerm ?? null,
            prerequisites: courseObj?.prerequisites ?? [],
            recommendedSemester: courseObj
                ? (context.major ? courseObj.recommendedSemesterFor(context.major) : courseObj.recommendedSemester)
                : null,
            isOfferedInTerm: Boolean(offering),
            inDraft: selectedCourseIds.has(courseId),
            bachelorCategory: courseObj ? classifyBachelorAccompanyingCourse(courseObj) : null,
        });
    }
    mandatoryCourses.sort((left, right) => (left.canonicalCode ?? "").localeCompare(right.canonicalCode ?? ""));

    const bachelorProject = schedule.bachelorProject
        ? {
            season: schedule.bachelorProject.season,
            addedAt: schedule.bachelorProject.addedAt ?? null,
            addedBy: schedule.bachelorProject.addedBy
                ? { _id: schedule.bachelorProject.addedBy._id, fullName: schedule.bachelorProject.addedBy.fullName }
                : null,
        }
        : null;
    const activeDraftCourses = [...offerings.values()]
        .filter((offering) => offering?.course && offering.academicTerm.equals(term._id))
        .map((offering) => offering.course);
    const bachelorCourseSummary = bachelorProject ? checkBachelorCourseLimits(activeDraftCourses) : null;

    return {
        _id: schedule._id,
        status: schedule.status,
        updatedAt: schedule.updatedAt,
        updatedBy: schedule.updatedBy ? { _id: schedule.updatedBy._id, fullName: schedule.updatedBy.fullName } : null,
        // Req 80 (Member 3): when and by whom the schedule was marked ready for student review.
        readyForReviewAt: schedule.readyForReviewAt ?? null,
        readyForReviewBy: schedule.readyForReviewBy ? { _id: schedule.readyForReviewBy._id, fullName: schedule.readyForReviewBy.fullName } : null,
        // Req 82 (Member 3): the latest reopening, or null if never reopened.
        reopened: schedule.reopenedAt
            ? { at: schedule.reopenedAt, by: schedule.reopenedBy ? { _id: schedule.reopenedBy._id, fullName: schedule.reopenedBy.fullName } : null, reason: schedule.reopenReason }
            : null,
        student: {
            _id: schedule.student._id,
            fullName: schedule.student.fullName,
            studentId: schedule.student.studentId ?? null,
            major: schedule.student.major ?? null,
            currentSemester: schedule.student.currentSemester,
        },
        academicTerm: {
            _id: term._id,
            academicYear: term.academicYear,
            season: term.season,
            advisingDeadline: term.advisingDeadline,
        },
        schedulingPreferences,
        creditHours,
        bachelorProject,
        bachelorProjectEligibility,
        bachelorCourseSummary,
        mandatoryCourses,
        selectedCourses: schedule.selectedCourses.map((id) =>
            selectedCourseView(id, offerings.get(idKey(id)), term._id, context)
        ),
        sessions: buildSessions(schedule.entries),
        canEdit: blockedReason === null,
        editBlockedReason: blockedReason,
    };
}

/* ------------------------------------------------------------------ */
/* Req 62: create a draft                                              */
/* ------------------------------------------------------------------ */

// Terms to offer when creating a draft, with why each one can or can't be chosen.
export async function listDraftTerms(req, res, next) {
    try {
        const student = await findAdvisingStudent(req, req.params.studentId);

        const [terms, schedules] = await Promise.all([
            AcademicTerm.find({}, "academicYear season advisingDeadline termStartDate").sort({ termStartDate: -1 }),
            StudentSchedule.find({ student: student._id }, "academicTerm status"),
        ]);
        const scheduleByTerm = new Map(schedules.map((schedule) => [idKey(schedule.academicTerm), schedule]));

        return res.status(200).json({
            terms: terms.map((term) => {
                const schedule = scheduleByTerm.get(idKey(term._id));
                return {
                    _id: term._id,
                    academicYear: term.academicYear,
                    season: term.season,
                    advisingDeadline: term.advisingDeadline,
                    isOpen: !advisingDeadlinePassed(term),
                    schedule: schedule ? { _id: schedule._id, status: schedule.status } : null,
                };
            }),
        });
    } catch (error) {
        return next(error);
    }
}

export async function createDraft(req, res, next) {
    try {
        const student = await findAdvisingStudent(req, req.params.studentId);

        const academicTermId = req.body?.academicTermId;
        if (academicTermId === undefined || academicTermId === null || academicTermId === "") {
            throw httpError(400, "Choose an academic term.");
        }
        if (typeof academicTermId !== "string" || !mongoose.isValidObjectId(academicTermId)) {
            throw httpError(400, "The selected term is not valid.");
        }

        const term = await AcademicTerm.findById(academicTermId);
        if (!term) {
            throw httpError(404, "Academic term not found.");
        }
        if (!student.isActive) {
            throw httpError(409, "This student's account is deactivated, so a schedule can't be created.");
        }
        if (advisingDeadlinePassed(term)) {
            throw httpError(409, deadlineMessage(term));
        }

        const existingMessage = `This student already has a schedule for ${termLabel(term)}.`;
        const existing = await StudentSchedule.findOne({ student: student._id, academicTerm: term._id }, "_id");
        if (existing) {
            return res.status(409).json({ status: "error", message: existingMessage, scheduleId: existing._id });
        }

        let created;
        try {
            created = await StudentSchedule.create({
                student: student._id,
                academicTerm: term._id,
                scheduleType: "advising",
                status: "draft",
                createdBy: req.user._id,
                updatedBy: req.user._id,
            });
        } catch (error) {
            // Two requests at once: the unique { student, academicTerm } index stops the second.
            if (error.code === 11000) {
                const winner = await StudentSchedule.findOne({ student: student._id, academicTerm: term._id }, "_id");
                return res.status(409).json({ status: "error", message: existingMessage, scheduleId: winner?._id ?? null });
            }
            throw error;
        }

        const schedule = await findDraft(created._id);
        return res.status(201).json({ message: "Draft schedule created.", schedule: await serializeDraft(schedule) });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Reqs 62, 74: open a draft                                           */
/* ------------------------------------------------------------------ */

export async function getDraft(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);
        return res.status(200).json({ schedule: await serializeDraft(schedule) });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 79: validation issues                                           */
/* ------------------------------------------------------------------ */

// Any advising schedule can be checked, so a review-ready one can be checked before processing (Req 81).
export async function getDraftValidation(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);
        return res.status(200).json(await validateAdvisingSchedule(schedule));
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 70: other eligible courses                                      */
/* ------------------------------------------------------------------ */

export async function listEligibleCourses(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);

        const [context, offerings] = await Promise.all([
            loadEligibilityContext(schedule.student, schedule.academicTerm),
            CourseOffering.find({ academicTerm: schedule.academicTerm._id, isPublished: true }).populate("course"),
        ]);
        const selected = new Set(schedule.selectedCourses.map(idKey));

        const courses = eligibleOtherOfferings(offerings, context, selected)
            .filter((offering) => !schedule.bachelorProject || classifyBachelorAccompanyingCourse(offering.course) !== "other")
            .map((offering) => {
                const { course } = offering;
                // Groups offered of each type; a group meeting twice a week is one choice (D02).
                const count = (type) => groupRepresentatives(offering, type).length;
                return {
                    offeringId: offering._id,
                    courseId: course._id,
                    canonicalCode: course.canonicalCode,
                    title: course.title,
                    creditHours: course.creditHours,
                    courseType: course.courseType,
                    bachelorCategory: classifyBachelorAccompanyingCourse(course),
                    recommendedSemester: context.major ? course.recommendedSemesterFor(context.major) : course.recommendedSemester,
                    prerequisites: course.prerequisites,
                    sessionCounts: { lecture: count("lecture"), tutorial: count("tutorial"), lab: count("lab") },
                };
            });

        return res.status(200).json({ courses });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 75: one course's sessions with remaining capacity               */
/* ------------------------------------------------------------------ */

const SESSION_ORDER = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const meetingOrder = (left, right) =>
    SESSION_ORDER.indexOf(left.day) - SESSION_ORDER.indexOf(right.day) || left.startTime.localeCompare(right.startTime);

// One option per group (D02): the representative's id, seats and room, plus every meeting.
function sessionView(slot, offering, neededHours) {
    const remainingCapacity = Math.max(0, slot.maxCapacity - slot.assignedCount);
    const meetings = groupMeetings(offering, slot).sort(meetingOrder);
    const first = meetings[0] ?? slot;
    return {
        slotId: slot._id,
        groupNumber: slot.groupNumber,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        maxCapacity: slot.maxCapacity,
        remainingCapacity,
        isFull: remainingCapacity === 0,
        isBiweekly: slot.isBiweekly,
        // The calendar time of the group's first meeting in the week, then every meeting.
        ...(first !== slot && { day: first.day, startTime: first.startTime, endTime: first.endTime, room: first.room }),
        meetings: meetings.map((meeting) => ({
            slotId: meeting._id,
            day: meeting.day,
            startTime: meeting.startTime,
            endTime: meeting.endTime,
            room: meeting.room,
            isBiweekly: meeting.isBiweekly,
        })),
        // Fewer meetings than the course's hours need: assigning it leaves the draft blocked.
        isShort: groupSessions(offering, slot) < requiredSessions(neededHours),
    };
}

export async function getOfferingSessions(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);

        const { offeringId } = req.params;
        const offering = mongoose.isValidObjectId(offeringId)
            ? await CourseOffering.findById(offeringId).populate(OFFERING_POPULATE)
            : null;
        if (!offering?.course || !offering.academicTerm.equals(schedule.academicTerm._id)) {
            throw httpError(404, NOT_IN_TERM);
        }
        if (!offering.isPublished) {
            throw httpError(409, "This offering isn't published, so it can't be scheduled.");
        }

        const ofType = (type) => groupRepresentatives(offering, type)
            .map((slot) => sessionView(slot, offering, offering.course[`${type}Hours`]))
            .sort((left, right) => left.groupNumber.localeCompare(right.groupNumber, undefined, { numeric: true }) || meetingOrder(left, right));

        return res.status(200).json({
            offering: {
                offeringId: offering._id,
                canonicalCode: offering.course.canonicalCode,
                title: offering.course.title,
                creditHours: offering.course.creditHours,
                instructors: offering.instructors.map((instructor) => ({ _id: instructor._id, fullName: instructor.fullName })),
            },
            lectures: ofType("lecture"),
            tutorials: ofType("tutorial"),
            labs: ofType("lab"),
        });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 74: save an incomplete draft                                    */
/* ------------------------------------------------------------------ */

function readSelectedCourses(body) {
    const value = body?.selectedCourses;
    if (!Array.isArray(value)) {
        throw httpError(400, "selectedCourses must be a list of courses.");
    }
    if (value.some((id) => typeof id !== "string" || !mongoose.isValidObjectId(id))) {
        throw httpError(400, "One of the selected courses is not valid.");
    }
    if (new Set(value).size !== value.length) {
        throw httpError(400, "A course is listed twice.");
    }
    return value;
}

function readExpectedUpdatedAt(body) {
    const value = body?.expectedUpdatedAt;
    const time = typeof value === "string" ? new Date(value).getTime() : Number.NaN;
    if (Number.isNaN(time)) {
        throw httpError(400, "The draft's last saved time is missing. Reload the draft and try again.");
    }
    return new Date(time);
}

export async function saveDraft(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);
        const requested = readSelectedCourses(req.body);
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body);

        const blockedReason = editBlockedReason(schedule);
        if (blockedReason) {
            throw httpError(409, blockedReason);
        }
        if (expectedUpdatedAt.getTime() !== schedule.updatedAt.getTime()) {
            throw httpError(409, "Someone else saved this draft since you opened it. Reload it to see their changes.");
        }

        const term = schedule.academicTerm;
        const previous = new Set(schedule.selectedCourses.map(idKey));
        const offerings = await loadSelectedOfferings(requested);
        const kept = [];
        let droppedCount = 0;
        let context = null;

        for (const id of requested) {
            const offering = offerings.get(id);

            // Req 26: an offering deleted since it was chosen is dropped, not an error.
            if (!offering?.course) {
                if (previous.has(id)) {
                    droppedCount += 1;
                    continue;
                }
                throw httpError(400, "One of the selected courses no longer exists. Reload the draft and try again.");
            }

            // A course saved earlier stays even if it has since become invalid; Req 79 reports it.
            if (!previous.has(id)) {
                const code = offering.course.canonicalCode;
                if (!offering.academicTerm.equals(term._id)) {
                    throw httpError(400, `${code} isn't offered in this term.`);
                }
                if (!offering.isPublished) {
                    throw httpError(400, `${code} isn't published, so it can't be added.`);
                }
                context ??= await loadEligibilityContext(schedule.student, term);
                if (!isMandatoryCandidate(offering.course, context)) {
                    const reason = courseIneligibilityReason(offering.course, context);
                    if (reason) {
                        throw httpError(400, reason);
                    }
                }
            }

            kept.push(offering._id);
        }

        // Removing a course whose sessions are assigned would strand reserved seats.
        const keptKeys = new Set(kept.map(idKey));
        const stranded = schedule.entries.find(
            (entry) => entry.offering && !keptKeys.has(idKey(entry.offering._id))
                && previous.has(idKey(entry.offering._id))
        );
        if (stranded) {
            const code = stranded.offering.course?.canonicalCode ?? "This course";
            throw httpError(409, `${code} has assigned sessions. Remove them before removing the course.`);
        }

        // Req 72: only non-mandatory courses may be removed. A mandatory course leaves the
        // draft only through an approved mandatory-course removal (Reqs 64, 69).
        const removedIds = [...previous].filter((id) => !keptKeys.has(id));
        if (removedIds.length > 0) {
            const removedOfferings = await loadSelectedOfferings(removedIds);
            context ??= await loadEligibilityContext(schedule.student, term);
            const mandatory = [...removedOfferings.values()]
                .filter((offering) => offering.course && isMandatoryCandidate(offering.course, context));
            if (mandatory.length > 0) {
                const codes = mandatory.map((offering) => offering.course.canonicalCode).join(", ");
                throw httpError(
                    409,
                    `${codes} ${mandatory.length === 1 ? "is a mandatory course" : "are mandatory courses"}, so ${
                        mandatory.length === 1 ? "it stays" : "they stay"
                    } in the draft unless a mandatory-course removal request is approved.`
                );
            }
        }

        // Req 60 & Req 63: enforce mandatory-course priority and bachelor-project limits on newly added courses.
        const newlyAddedOfferings = kept
            .filter((id) => !previous.has(idKey(id)))
            .map((id) => offerings.get(idKey(id)))
            .filter((offering) => offering?.course);

        if (newlyAddedOfferings.length > 0) {
            const keptIds = [...new Set([
                ...kept.map(idKey),
                ...schedule.entries.map((entry) => idKey(entry.offering)).filter(Boolean),
            ])];
            const allKeptMap = await loadSelectedOfferings(keptIds);
            const allKeptOfferings = [...allKeptMap.values()].filter((offering) => offering?.course);
            const creditHours = await getAdvisingCreditHours(schedule, { offerings: allKeptOfferings });

            if (schedule.bachelorProject) {
                const limits = checkBachelorCourseLimits(allKeptOfferings.map((offering) => offering.course));
                if (!limits.valid) {
                    throw httpError(409, limits.errors[0]);
                }
                const keptTotalHours = allKeptOfferings.reduce((sum, offering) => sum + offering.course.creditHours, 0);
                if (keptTotalHours > creditHours.extra) {
                    throw httpError(
                        409,
                        `Courses taken with the bachelor project are treated as extra hours. This draft would use ${keptTotalHours} credit hours, while only ${creditHours.extra} approved extra ${creditHours.extra === 1 ? "hour is" : "hours are"} settled.`
                    );
                }
            } else {
                context ??= await loadEligibilityContext(schedule.student, term);
                const newlyAddedNonMandatory = newlyAddedOfferings.filter(
                    (offering) => !isMandatoryCandidate(offering.course, context)
                );
                if (newlyAddedNonMandatory.length > 0) {
                    const decisions = await getMandatoryCourseDecisions(schedule.student._id, term);
                    const offeredMandatory = await loadOfferedMandatoryByCourseId(term._id, decisions);
                    const keptCourseIds = new Set(allKeptOfferings.map((offering) => idKey(offering.course._id)));
                    const missingOffered = [...offeredMandatory.entries()]
                        .filter(([courseId]) => !keptCourseIds.has(courseId))
                        .map(([, offering]) => offering.course.canonicalCode)
                        .sort();
                    if (missingOffered.length > 0) {
                        throw httpError(
                            409,
                            `Select all offered mandatory courses (${missingOffered.join(", ")}) before adding other courses.`
                        );
                    }
                    const selectedMandatoryHours = allKeptOfferings
                        .filter((offering) => isMandatoryCandidate(offering.course, context))
                        .reduce((sum, offering) => sum + offering.course.creditHours, 0);
                    const usableAllowed = creditHours.allowed === null ? null : creditHours.allowed + creditHours.extra;
                    if (usableAllowed !== null && selectedMandatoryHours >= usableAllowed) {
                        throw httpError(
                            409,
                            `Mandatory courses already use ${selectedMandatoryHours} of ${usableAllowed} available credit hours. No other course may be added without approved and settled extra hours.`
                        );
                    }
                }
            }
        }

        // The updatedAt filter makes the check and the write one step, so two saves can't both win.
        // __v changes with every draft write, so an extra-hours request can tell the draft changed (Req 87).
        const updated = await StudentSchedule.findOneAndUpdate(
            { _id: schedule._id, status: "draft", updatedAt: schedule.updatedAt },
            { $set: { selectedCourses: kept, updatedBy: req.user._id }, $inc: { __v: 1 } },
            { new: true, runValidators: true }
        );
        if (!updated) {
            throw httpError(409, "Someone else saved this draft since you opened it. Reload it to see their changes.");
        }

        const message = droppedCount > 0
            ? `Draft saved. ${droppedCount === 1 ? "1 course that is" : `${droppedCount} courses that are`} no longer offered ${droppedCount === 1 ? "was" : "were"} removed.`
            : "Draft saved.";
        const saved = await findDraft(updated._id);
        return res.status(200).json({ message, schedule: await serializeDraft(saved) });
    } catch (error) {
        return next(error);
    }
}

/* ------------------------------------------------------------------ */
/* Req 60: bachelor project on an advising draft                       */
/* ------------------------------------------------------------------ */

export async function setBachelorProject(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);
        const season = req.body?.season;
        if (typeof season !== "string" || !BACHELOR_PROJECT_SEASONS.includes(season)) {
            throw httpError(400, "Choose Winter or Spring for the bachelor project.");
        }
        const expectedUpdatedAt = readExpectedUpdatedAt(req.body);

        const blockedReason = editBlockedReason(schedule);
        if (blockedReason) {
            throw httpError(409, blockedReason);
        }
        if (expectedUpdatedAt.getTime() !== schedule.updatedAt.getTime()) {
            throw httpError(409, "Someone else saved this draft since you opened it. Reload it to see their changes.");
        }

        const eligibility = await evaluateBachelorProjectEligibility(schedule.student, schedule.academicTerm);
        if (!eligibility.eligible) {
            throw httpError(409, `${schedule.student.fullName} is not eligible for the bachelor project: ${eligibility.summary}`);
        }

        const existingOfferings = await loadSelectedOfferings(draftOfferingIds(schedule));
        const existingCourses = [...existingOfferings.values()]
            .filter((offering) => offering?.course && offering.academicTerm.equals(schedule.academicTerm._id))
            .map((offering) => offering.course);
        const limits = checkBachelorCourseLimits(existingCourses);
        if (!limits.valid) {
            throw httpError(409, limits.errors[0]);
        }

        const hadProject = Boolean(schedule.bachelorProject);
        const updated = await StudentSchedule.findOneAndUpdate(
            { _id: schedule._id, status: "draft", updatedAt: schedule.updatedAt },
            {
                $set: {
                    bachelorProject: {
                        season,
                        addedAt: schedule.bachelorProject?.addedAt ?? new Date(),
                        addedBy: req.user._id,
                    },
                    updatedBy: req.user._id,
                },
                $inc: { __v: 1 },
            },
            { new: true, runValidators: true }
        );
        if (!updated) {
            throw httpError(409, "Someone else saved this draft since you opened it. Reload it to see their changes.");
        }

        const saved = await findDraft(updated._id);
        const message = hadProject
            ? `Bachelor project season updated to ${season}.`
            : `Bachelor project (${season}) added to the draft.`;
        return res.status(200).json({ message, schedule: await serializeDraft(saved) });
    } catch (error) {
        return next(error);
    }
}

export async function removeBachelorProject(req, res, next) {
    try {
        const schedule = await findDraft(req.params.scheduleId);
        const expectedUpdatedAt = readExpectedUpdatedAt({
            expectedUpdatedAt: req.body?.expectedUpdatedAt ?? req.query?.expectedUpdatedAt,
        });

        const blockedReason = editBlockedReason(schedule);
        if (blockedReason) {
            throw httpError(409, blockedReason);
        }
        if (expectedUpdatedAt.getTime() !== schedule.updatedAt.getTime()) {
            throw httpError(409, "Someone else saved this draft since you opened it. Reload it to see their changes.");
        }
        if (!schedule.bachelorProject) {
            throw httpError(409, "This draft does not have a bachelor project to remove.");
        }

        const updated = await StudentSchedule.findOneAndUpdate(
            { _id: schedule._id, status: "draft", updatedAt: schedule.updatedAt },
            { $set: { bachelorProject: null, updatedBy: req.user._id }, $inc: { __v: 1 } },
            { new: true }
        );
        if (!updated) {
            throw httpError(409, "Someone else saved this draft since you opened it. Reload it to see their changes.");
        }

        const saved = await findDraft(updated._id);
        return res.status(200).json({
            message: "Bachelor project removed from the draft.",
            schedule: await serializeDraft(saved),
        });
    } catch (error) {
        return next(error);
    }
}
