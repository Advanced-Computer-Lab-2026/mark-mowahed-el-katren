import Transcript from "../models/Transcript.js";
import { latestOutcomeByCourse } from "./academicOutcomes.js";

/**
 * Single authority for Req 72's current transcript-based mandatory protection.
 * Later passes clear an earlier failure; future-term outcomes do not affect an
 * older draft. Member 2/8 must extend this service with approved removal decisions
 * when that model is implemented (OverrideRequest is not a mandatory removal).
 * Advising drafts (Reqs 70, 72, 74, 79) read passed courses from the same decisions,
 * so mandatory status and prerequisites always agree.
 */
export async function getMandatoryCourseDecisions(studentId, academicTerm) {
    const transcripts = await Transcript.find({ student: studentId })
        .select("entries academicTerm")
        .populate("academicTerm", "academicYear season")
        .populate("entries.course", "canonicalCode");
    const decisions = new Map();
    for (const [courseId, { entry }] of latestOutcomeByCourse(transcripts, academicTerm)) {
        decisions.set(courseId, {
            isMandatory: entry.outcome === "failed" || entry.outcome === "unattended",
            basis: entry.outcome,
            canonicalCode: entry.course?.canonicalCode ?? null,
            approvedRemovalId: null,
        });
    }
    return decisions;
}
