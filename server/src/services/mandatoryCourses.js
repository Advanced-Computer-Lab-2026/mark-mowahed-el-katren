import Transcript from "../models/Transcript.js";
import { latestOutcomeByCourse } from "./academicOutcomes.js";

/**
 * Single authority for Req 72's current transcript-based mandatory protection.
 * Later passes clear an earlier failure; future-term outcomes do not affect an
 * older draft. Member 2/8 must extend this service with approved removal decisions
 * when that model is implemented (OverrideRequest is not a mandatory removal).
 */
export async function getMandatoryCourseDecisions(studentId, academicTerm) {
    const transcripts = await Transcript.find({ student: studentId })
        .select("entries academicTerm")
        .populate("academicTerm", "academicYear season");
    const decisions = new Map();
    for (const [courseId, { entry }] of latestOutcomeByCourse(transcripts, academicTerm)) {
        decisions.set(courseId, {
            isMandatory: entry.outcome === "failed" || entry.outcome === "unattended",
            basis: entry.outcome,
            approvedRemovalId: null,
        });
    }
    return decisions;
}
