import StudentSchedule from "../models/StudentSchedule.js";
import MandatoryCourseRemovalRequest from "../models/MandatoryCourseRemovalRequest.js";
import OverrideRequest from "../models/OverrideRequest.js";
import GraduationPlan from "../models/GraduationPlan.js";
import ExitExamRequest from "../models/ExitExamRequest.js";
import { validateAdvisingSchedule } from "./draftValidation.js";

function caseItem(record, kind, summary, source, nextActions) {
    return {
        kind, recordId: record._id, termId: record.academicTerm?._id ?? record.academicTerm ?? null,
        status: record.status, summary, source, nextActions, deadline: null, deadlineLabel: null,
    };
}

async function scheduleItem(schedule, workspace) {
    const term = schedule.academicTerm;
    const draft = schedule.status === "draft";
    const validation = await validateAdvisingSchedule(schedule);
    const action = draft ? "review_draft" : "review_pending_decisions";
    return {
        ...caseItem(schedule, "schedule", `${term.season} ${term.academicYear} advising schedule`,
            draft ? `${workspace}/schedule/drafts/${schedule._id}` : `${workspace}/schedule?academicTermId=${term._id}`,
            [{ action, role: "advisor" }, { action, role: "coordinator" }]),
        deadline: term.advisingDeadline ?? null,
        deadlineLabel: term.advisingDeadline ? "Advising deadline" : null,
        blockers: validation.issues.filter(issue => issue.blocking).map(({ code, message }) => ({ code, message })),
    };
}

export async function academicHandoverCases(studentId, advisorId) {
    const pending = { student: studentId, status: "pending" };
    const workspace = `/advisor/students/${studentId}`;
    const decision = [{ action: "approve_or_reject", role: "coordinator" }];
    const [schedules, removals, slots, plans, exams] = await Promise.all([
        StudentSchedule.find({ student: studentId, scheduleType: "advising", status: { $in: ["draft", "ready_for_student_review"] } })
            .populate("academicTerm").populate("student").sort({ _id: 1 }),
        MandatoryCourseRemovalRequest.find(pending).select("courseCode academicTerm status").sort({ _id: 1 }).lean(),
        OverrideRequest.find({ ...pending, requestKind: "slot_change" })
            .select("course slotType academicTerm status advisor").populate("course", "canonicalCode")
            .populate("advisor", "fullName").sort({ _id: 1 }).lean(),
        GraduationPlan.find({ student: studentId, $or: [{ status: "submitted" }, { status: "draft", advisor: advisorId }] })
            .select("status advisor").populate("advisor", "fullName").lean(),
        ExitExamRequest.find(pending).select("courseCode status").sort({ _id: 1 }).lean(),
    ]);
    return [
        ...await Promise.all(schedules.filter(s => s.academicTerm).map(s => scheduleItem(s, workspace))),
        ...removals.map(r => caseItem(r, "mandatory_removal", `Mandatory removal for ${r.courseCode}`,
            `${workspace}/mandatory-courses/${r._id}?academicTermId=${r.academicTerm}`, decision)),
        ...slots.map(r => caseItem(r, "slot_change", `${r.course?.canonicalCode ?? "Course"} ${r.slotType} change`,
            r.advisor?._id.equals(advisorId) ? `/staff/slot-changes/${r._id}` : null,
            [...decision, ...(r.advisor ? [{ action: "approve_or_reject", role: "advisor",
                actorId: r.advisor._id, actor: { id: r.advisor._id, fullName: r.advisor.fullName } }] : []),
                { action: "withdraw", role: "advising_student", actorId: studentId }])),
        ...plans.map(r => caseItem(r, "graduation_plan", r.status === "submitted" && r.advisor
            ? `Graduation plan submitted by ${r.advisor.fullName}` : "Graduation plan",
            r.advisor?._id.equals(advisorId) ? `/advisor/graduation-plans/${r._id}` : null,
            r.status === "draft" ? [{ action: "edit_draft", role: "advisor", actorId: advisorId }] : decision)),
        ...exams.map(r => caseItem(r, "exit_exam", `Exit exam for ${r.courseCode}`, `${workspace}/graduation-plan`, decision)),
    ];
}
