import User, { Coordinator } from "../models/User.js";
import { notifyUser } from "../utils/notifyUser.js";

function deliveryWarning(results) {
    if (results.every((result) => result.notificationCreated || result.emailSent)) return null;
    return "The academic change was saved, but one or more notifications could not be delivered.";
}

export async function notifyGraduationPlanSubmitted(plan, actor) {
    const coordinators = await Coordinator.find({ isActive: true });
    if (coordinators.length === 0) {
        return "The plan was submitted, but there is no active Coordinator to notify.";
    }
    const student = await User.findById(plan.student).select("fullName studentId");
    const results = await Promise.all(coordinators.map((coordinator) => notifyUser(coordinator, {
        type: "graduation_plan_submitted",
        title: "Graduation plan awaiting a decision",
        message: `${actor.fullName} submitted a graduation plan for ${student?.fullName ?? "an advising student"}${student?.studentId ? ` (${student.studentId})` : ""}.`,
        sender: actor,
        relatedResource: "graduation_plan",
        relatedResourceId: plan._id,
    })));
    return deliveryWarning(results);
}

export async function notifyGraduationPlanDecision(plan, actor, decision) {
    const [student, advisor] = await Promise.all([
        User.findById(plan.student),
        User.findById(plan.advisor),
    ]);
    const recipients = [student, advisor].filter(Boolean);
    const accepted = decision === "accepted";
    const results = await Promise.all(recipients.map((recipient) => notifyUser(recipient, {
        type: `graduation_plan_${decision}`,
        title: accepted ? "Graduation plan accepted" : "Graduation plan returned for changes",
        message: accepted
            ? "The Coordinator accepted the graduation plan. The student can now view the accepted plan."
            : "The Coordinator returned the graduation plan to its creating Advisor as a private draft for correction.",
        sender: actor,
        relatedResource: "graduation_plan",
        relatedResourceId: plan._id,
    })));
    return deliveryWarning(results);
}

export async function notifyExitExamDecision(request, actor) {
    const [student, advisor] = await Promise.all([
        User.findById(request.student),
        User.findById(request.advisor),
    ]);
    const recipients = [student, advisor].filter(Boolean);
    const approved = request.status === "approved";
    const results = await Promise.all(recipients.map((recipient) => notifyUser(recipient, {
        type: `exit_exam_${request.status}`,
        title: approved ? "Exit exam approved" : "Exit exam rejected",
        message: approved
            ? `${request.courseCode} may be represented by an exit exam in the student's graduation plan.`
            : `${request.courseCode} must be placed in a valid graduation-plan term before the plan can be submitted.`,
        sender: actor,
        relatedResource: "exit_exam_request",
        relatedResourceId: request._id,
    })));
    return deliveryWarning(results);
}

export async function notifyExitExamRequestSubmitted(request, actor) {
    const coordinators = await Coordinator.find({ isActive: true });
    if (coordinators.length === 0) {
        return "The exit-exam request was submitted, but there is no active Coordinator to notify.";
    }
    const student = await User.findById(request.student).select("fullName studentId");
    const results = await Promise.all(coordinators.map((coordinator) => notifyUser(coordinator, {
        type: "exit_exam_request_submitted",
        title: "Exit-exam request awaiting a decision",
        message: `${actor.fullName} submitted an exit-exam request for ${student?.fullName ?? "an advising student"}${student?.studentId ? ` (${student.studentId})` : ""}, for ${request.courseCode}.`,
        sender: actor,
        relatedResource: "exit_exam_request",
        relatedResourceId: request._id,
    })));
    return deliveryWarning(results);
}
