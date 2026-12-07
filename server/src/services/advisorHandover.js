import mongoose from "mongoose";
import { academicHandoverCases } from "./academicHandoverCases.js";
import { Student } from "../models/User.js";
import ExtraHoursRequest, { UNRESOLVED_EXTRA_HOURS_STATUSES } from "../models/ExtraHoursRequest.js";

function person(user) {
    return user ? { id: user._id, fullName: user.fullName } : null;
}

function nextActions(request) {
    if (request.status === "pending") {
        return [
            { action: "approve_or_reject", role: "coordinator" },
            { action: "withdraw", role: "advisor", actor: person(request.advisor) },
        ];
    }
    const action = {
        awaiting_payment_choice: "choose_settlement",
        awaiting_payment: "pay",
        awaiting_deferred_confirmation: "confirm_installment",
    }[request.status];
    return [{ action, role: "advising_student", actorId: request.student }];
}

// The REST controller and the MCP tool must pass the authenticated viewer.
export async function getAdvisorHandover({ studentId, viewer }) {
    if (viewer?.role !== "advisor" || !viewer.isActive || !viewer.inAdvisingSystem) {
        throw Object.assign(new Error("An active advising-system advisor is required."), { statusCode: 403 });
    }
    if (!mongoose.isObjectIdOrHexString(studentId)) {
        throw Object.assign(new Error("Invalid student ID."), { statusCode: 400 });
    }
    const student = await Student.findOne({ _id: studentId, advisor: viewer._id, studentType: "advising" })
        .select("fullName studentId advisorHistory")
        .populate("advisorHistory.advisor", "fullName").lean();
    if (!student) {
        throw Object.assign(new Error("No handover available for this student."), { statusCode: 404 });
    }
    const [academicCases, requests] = await Promise.all([
        academicHandoverCases(student._id, viewer._id),
        ExtraHoursRequest.find({ student: student._id, status: { $in: UNRESOLVED_EXTRA_HOURS_STATUSES } })
        .select("student academicTerm advisor status requestedCourses.canonicalCode requestedCourses.requestedExtraHours totalCost currency")
        .populate("advisor", "fullName").sort({ createdAt: -1, _id: -1 }).lean(),
    ]);
    const history = student.advisorHistory ?? [];
    const assignment = history.at(-1);
    return {
        student: { ...person(student), studentId: student.studentId },
        currentAdvisor: person(viewer),
        previousAdvisor: person(history.at(-2)?.advisor),
        assignedAt: assignment?.assignedAt ?? null,
        items: [...academicCases, ...requests.map(request => ({
            kind: "extra_hours",
            recordId: request._id,
            termId: request.academicTerm,
            status: request.status,
            summary: request.requestedCourses.map(course => `${course.canonicalCode} (${course.requestedExtraHours} extra hours)`).join(", "),
            totalCost: request.totalCost,
            currency: request.currency,
            submittedBy: person(request.advisor),
            nextActions: nextActions(request),
            deadline: null,
            deadlineLabel: null,
            source: `/advisor/students/${student._id}/extra-hours/${request._id}`,
        }))],
    };
}
