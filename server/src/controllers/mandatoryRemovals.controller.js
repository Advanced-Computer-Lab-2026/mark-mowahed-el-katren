import {
    decideMandatoryRemovalRequest,
    findMandatoryRemovalRequest,
    getStudentMandatoryContext,
    httpError,
    listMandatoryRemovalRequests,
    notifyRemovalDecided,
    notifyRemovalSubmitted,
    serializeMandatoryRemovalRequest,
    submitMandatoryRemovalRequest,
} from "../services/mandatoryRemovals.js";

function handle(fn) {
    return async (req, res, next) => {
        try {
            await fn(req, res);
        } catch (error) {
            if (error.code === 11000) {
                return next(httpError(409, "A removal request for this course and term is already pending coordinator review."));
            }
            if (error.name === "ValidationError") {
                console.error("[mandatory-removals validation]", error.message);
                return next(httpError(400, "Some of the request details are not valid. Check your entries and try again."));
            }
            return next(error);
        }
    };
}

export const getStudentContext = handle(async (req, res) => {
    const context = await getStudentMandatoryContext(req.user, req.params.studentId, req.query.academicTermId);
    res.json(context);
});

export const createRemovalRequest = handle(async (req, res) => {
    const request = await submitMandatoryRemovalRequest(req.user, req.body);
    const notificationWarning = await notifyRemovalSubmitted(request, req.user);
    res.status(201).json({
        message: "Mandatory-course removal request submitted.",
        notificationWarning,
        request: await serializeMandatoryRemovalRequest(request, req.user),
    });
});

export const listRemovalRequests = handle(async (req, res) => {
    res.json(await listMandatoryRemovalRequests(req.query, req.user));
});

export const getRemovalRequest = handle(async (req, res) => {
    const request = await findMandatoryRemovalRequest(req.params.id);
    res.json({ request: await serializeMandatoryRemovalRequest(request, req.user) });
});

export const decideRemovalRequest = handle(async (req, res) => {
    const { request, removedFromDraft, releasedSeatsCount } = await decideMandatoryRemovalRequest(
        req.user,
        req.params.id,
        req.body
    );
    const notificationWarning = await notifyRemovalDecided(request, req.user, { removedFromDraft });
    const message = request.status === "approved"
        ? removedFromDraft
            ? `Approved. ${request.courseCode} was removed from the mandatory list and the student's unprocessed draft schedule.`
            : `Approved. ${request.courseCode} was removed from the mandatory list.`
        : `Rejected. ${request.courseCode} remains mandatory for this student.`;

    res.json({
        message,
        notificationWarning,
        removedFromDraft,
        releasedSeatsCount,
        request: await serializeMandatoryRemovalRequest(request, req.user),
    });
});
