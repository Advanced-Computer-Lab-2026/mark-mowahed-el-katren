import MandatoryCourseRemovalRequest from "../models/MandatoryCourseRemovalRequest.js";
import Transcript from "../models/Transcript.js";
import { latestOutcomeByCourse } from "./academicOutcomes.js";

/**
 * Single authority for mandatory-course status as of an academic term.
 * Later passes clear an earlier failure; future-term outcomes do not affect an
 * older draft. An approved MandatoryCourseRemovalRequest (Reqs 64, 69) clears
 * `isMandatory` for that term while preserving the transcript `basis` so
 * passed-course prerequisite checks never treat a deferred/removed course as passed.
 */
export async function getMandatoryCourseDecisions(studentId, academicTerm) {
    const termId = academicTerm?._id ?? null;
    const [transcripts, approvedRemovals] = await Promise.all([
        Transcript.find({ student: studentId })
            .select("entries academicTerm")
            .populate("academicTerm", "academicYear season")
            .populate("entries.course", "canonicalCode title creditHours"),
        termId
            ? MandatoryCourseRemovalRequest.find({
                student: studentId,
                academicTerm: termId,
                status: "approved",
            })
                .select("course _id")
                .sort({ createdAt: -1 })
            : [],
    ]);

    const approvedByCourseId = new Map();
    for (const removal of approvedRemovals) {
        const courseId = removal.course?.toString?.();
        if (courseId && !approvedByCourseId.has(courseId)) {
            approvedByCourseId.set(courseId, removal._id);
        }
    }

    const decisions = new Map();
    for (const [courseId, { entry, term }] of latestOutcomeByCourse(transcripts, academicTerm)) {
        const transcriptMandatory = entry.outcome === "failed" || entry.outcome === "unattended";
        const approvedRemovalId = transcriptMandatory ? (approvedByCourseId.get(courseId) ?? null) : null;
        decisions.set(courseId, {
            isMandatory: transcriptMandatory && !approvedRemovalId,
            basis: entry.outcome,
            canonicalCode: entry.course?.canonicalCode ?? null,
            title: entry.course?.title ?? null,
            creditHours: entry.course?.creditHours ?? 0,
            grade: entry.grade ?? null,
            sourceTerm: term
                ? { _id: term._id, academicYear: term.academicYear, season: term.season }
                : null,
            approvedRemovalId,
        });
    }
    return decisions;
}

/**
 * Summarizes completed credit hours and current failed/unattended counts from
 * a `getMandatoryCourseDecisions` map as of a term.
 */
export function summarizeMandatoryContext(decisions) {
    let completedCreditHours = 0;
    let failedCoursesCount = 0;
    let unattendedCoursesCount = 0;

    for (const decision of decisions.values()) {
        if (decision.basis === "passed") {
            completedCreditHours += decision.creditHours ?? 0;
        } else if (decision.basis === "failed") {
            failedCoursesCount += 1;
        } else if (decision.basis === "unattended") {
            unattendedCoursesCount += 1;
        }
    }

    return {
        completedCreditHours,
        failedCoursesCount,
        unattendedCoursesCount,
    };
}
