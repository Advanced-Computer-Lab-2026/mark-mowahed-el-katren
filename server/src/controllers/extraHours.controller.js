import ExtraHoursRequest from "../models/ExtraHoursRequest.js";
import { Student } from "../models/User.js";
import { getExtraHoursOptions } from "../services/extraHoursOptions.js";
import {
    extraHoursError, previewExtraHoursRequest, submitExtraHoursRequest, findVisibleExtraHoursRequest,
    decideExtraHoursRequest, withdrawExtraHoursRequest, serializeExtraHoursRequest,
    notifyExtraHoursChange, readExtraHoursListQuery,
} from "../services/extraHoursWorkflow.js";

function respond(handler) {
    return async (req, res, next) => {
        try { await handler(req, res); }
        catch (error) {
            if (error.code === 11000) return next(extraHoursError(409, "An unresolved request already exists for this student and term."));
            if (error.name === "VersionError" || error.name === "DocumentNotFoundError") return next(extraHoursError(409, "This request changed while saving. Reload it and try again."));
            if (error.name === "ValidationError") return next(extraHoursError(400, error.message));
            return next(error);
        }
    };
}

export const extraHoursOptions = respond(async (req, res) => res.json(await getExtraHoursOptions(req.user, req.query)));
export const previewExtraHours = respond(async (req, res) => res.json(await previewExtraHoursRequest(req.user, req.body)));

export const createExtraHours = respond(async (req, res) => {
    const request = await submitExtraHoursRequest(req.user, req.body);
    const notificationWarning = await notifyExtraHoursChange(request, req.user, "submitted");
    res.status(201).json({ message: "Extra-hours request submitted.", notificationWarning,
        request: await serializeExtraHoursRequest(request, req.user) });
});

export const listExtraHours = respond(async (req, res) => {
    const { page, limit, status, term, student, studentId } = readExtraHoursListQuery(req.query);
    const filter = {};
    if (status) filter.status = status;
    if (term) filter.academicTerm = term;
    const studentFilter = {};
    if (req.user.permissionRole === "advisor") studentFilter.advisor = req.user._id;
    if (student) studentFilter._id = student;
    if (studentId) studentFilter.studentId = new RegExp(studentId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    if (Object.keys(studentFilter).length) {
        const students = await Student.find(studentFilter).select("_id");
        filter.student = { $in: students.map((item) => item._id) };
    }
    const [records, total] = await Promise.all([
        ExtraHoursRequest.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
        ExtraHoursRequest.countDocuments(filter),
    ]);
    res.json({ records: await Promise.all(records.map((request) => serializeExtraHoursRequest(request, req.user))),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } });
});

export const getExtraHours = respond(async (req, res) => {
    const request = await findVisibleExtraHoursRequest(req.user, req.params.id);
    res.json({ request: await serializeExtraHoursRequest(request, req.user) });
});

export const decideExtraHours = respond(async (req, res) => {
    const request = await decideExtraHoursRequest(req.user, req.params.id, req.body);
    const action = request.status === "rejected" ? "rejected" : "approved";
    const notificationWarning = await notifyExtraHoursChange(request, req.user, action);
    res.json({ message: action === "approved" ? "Request approved. Hours remain inactive until settlement is confirmed." : "Request rejected.",
        notificationWarning, request: await serializeExtraHoursRequest(request, req.user) });
});

export const withdrawExtraHours = respond(async (req, res) => {
    const request = await withdrawExtraHoursRequest(req.user, req.params.id, req.body);
    const notificationWarning = await notifyExtraHoursChange(request, req.user, "withdrawn");
    res.json({ message: "Request withdrawn.", notificationWarning, request: await serializeExtraHoursRequest(request, req.user) });
});
