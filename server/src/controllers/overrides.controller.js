import mongoose from "mongoose";
import OverrideRequest from "../models/OverrideRequest.js";
import { Student } from "../models/User.js";

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}
const validationError = (message) => httpError(400, message);
const notFoundError = (message) => httpError(404, message);

// Student requests an override (Task 33)
export async function submitOverrideRequest(req, res, next) {
    try {
        const { courseId, academicTermId, type, reason } = req.body;
        
        if (!courseId || !academicTermId || !type || !reason) {
            throw validationError("courseId, academicTermId, type, and reason are required.");
        }

        const student = await Student.findById(req.user._id);
        if (!student) {
            throw notFoundError("Student not found.");
        }

        if (!student.advisor) {
            throw validationError("You do not have an assigned advisor to review this request.");
        }

        const override = await OverrideRequest.create({
            student: student._id,
            course: courseId,
            academicTerm: academicTermId,
            type,
            reason,
            advisor: student.advisor || null
        });

        // "Notify advisor" part of Task 33 - normally this would trigger an email
        // We'll log it as a simulation of notification for this MVP
        if (student.advisor) {
            console.log(`[Notification] Advisor ${student.advisor} has a new override request from student ${student._id}`);
        }

        res.status(201).json({ message: "Override request submitted successfully", override });
    } catch (error) {
        next(error);
    }
}

// Advisor views pending/all overrides (Task 34)
export async function getAdvisorOverrides(req, res, next) {
    try {
        const overrides = await OverrideRequest.find({ advisor: req.user._id })
            .populate("student", "fullName studentId email")
            .populate("course", "canonicalCode title")
            .sort({ createdAt: -1 });
            
        res.status(200).json({ overrides });
    } catch (error) {
        next(error);
    }
}

export async function getMyOverrides(req, res, next) {
    try {
        const overrides = await OverrideRequest.find({ student: req.user._id })
            .populate("course", "canonicalCode title")
            .sort({ createdAt: -1 });

        return res.json({ overrides });
    } catch (error) {
        return next(error);
    }
}

// Advisor approves or rejects override (Task 34)
export async function resolveOverrideRequest(req, res, next) {
    try {
        const { overrideId } = req.params;
        const { action } = req.body; // 'approve' or 'reject'

        if (!mongoose.isValidObjectId(overrideId)) {
            throw validationError("Invalid overrideId.");
        }

        if (action !== "approve" && action !== "reject") {
            throw validationError("Action must be 'approve' or 'reject'.");
        }

        const override = await OverrideRequest.findById(overrideId);
        
        if (!override) {
            throw notFoundError("Override request not found.");
        }

        if (override.advisor && !override.advisor.equals(req.user._id)) {
            throw httpError(403, "You do not have permission to resolve this override.");
        }

        // A decision is final, so a second tab or a stale page can't reverse it.
        if (override.status !== "pending") {
            throw httpError(409, `This request was already ${override.status}.`);
        }

        override.status = action === "approve" ? "approved" : "rejected";
        await override.save();

        res.status(200).json({ message: `Override ${action}d successfully.`, override });
    } catch (error) {
        next(error);
    }
}
