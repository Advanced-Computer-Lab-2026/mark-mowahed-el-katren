import OverrideRequest from "../models/OverrideRequest.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { Student } from "../models/User.js";
import { getExtraHoursByStudent } from "../services/extraHoursWorkflowLookup.js";
import { getSwapRequestsByStudent } from "../services/swapRequestWorkflowLookup.js";
import {
    PENDING_WORK_GROUP_BY,
    groupPendingWork,
    isAwaitingStaffAction,
    requestTypesFor,
} from "../services/pendingWork.js";
import { deriveWorkflowStatus, extraHoursForSchedule, swapsForSchedule } from "../utils/workflowStatus.js";
import { effectiveSwapStatus } from "../utils/swapRequests.js";

/**
 * Req 122: the coordinator's pending-work dashboard.
 *
 * Read-only. Every status is derived at request time from completed actions, so there is no
 * stored status for an advisor to overwrite.
 */

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

const idKey = (id) => id.toString();

/** The most recent change behind this student's status, for ordering the groups. */
function latestUpdate(schedule, pendingOverrides, extraHoursRequests, swapRequests) {
    const dates = [
        schedule?.updatedAt,
        ...pendingOverrides.map((request) => request.updatedAt),
        ...extraHoursForSchedule(schedule, extraHoursRequests).map((request) => request.updatedAt),
        ...swapsForSchedule(schedule, swapRequests).map((request) => request.updatedAt ?? request.createdAt),
    ].filter(Boolean).map((date) => new Date(date));

    return dates.length ? new Date(Math.max(...dates.map((date) => date.getTime()))) : null;
}

export async function getPendingWork(req, res, next) {
    try {
        const requested = req.query.groupBy;
        if (requested !== undefined && (typeof requested !== "string" || !PENDING_WORK_GROUP_BY.includes(requested))) {
            throw httpError(400, `groupBy must be one of: ${PENDING_WORK_GROUP_BY.join(", ")}.`);
        }
        const groupBy = requested ?? "studentType";

        // Only active students: a deactivated account is not pending work.
        const students = await Student.find({ isActive: true })
            .populate("advisor", "fullName email")
            .sort({ studentId: 1, fullName: 1 });
        const studentIds = students.map((student) => student._id);

        const [schedules, pendingOverrides, extraHours, swaps] = studentIds.length
            ? await Promise.all([
                StudentSchedule.find({ student: { $in: studentIds } }).sort({ updatedAt: -1 }),
                OverrideRequest.find({ student: { $in: studentIds }, status: "pending" }).sort({ updatedAt: -1 }),
                getExtraHoursByStudent(studentIds),
                getSwapRequestsByStudent(studentIds),
            ])
            : [[], [], new Map(), new Map()];

        const latestScheduleByStudent = new Map();
        for (const schedule of schedules) {
            const key = idKey(schedule.student);
            if (!latestScheduleByStudent.has(key)) latestScheduleByStudent.set(key, schedule);
        }

        const overridesByStudent = new Map();
        for (const request of pendingOverrides) {
            const key = idKey(request.student);
            if (!overridesByStudent.has(key)) overridesByStudent.set(key, []);
            overridesByStudent.get(key).push(request);
        }

        let openSwaps = 0;
        let completedSwaps = 0;

        const rows = students.map((student) => {
            const key = idKey(student._id);
            const schedule = latestScheduleByStudent.get(key) ?? null;
            const studentOverrides = overridesByStudent.get(key) ?? [];
            const studentExtraHours = extraHours.get(key) ?? [];
            const studentSwaps = swaps.get(key) ?? [];

            const { workflowStatus, blockingStep } = deriveWorkflowStatus({
                schedule,
                pendingOverrides: studentOverrides,
                studentType: student.studentType,
                extraHoursRequests: studentExtraHours,
                swapRequests: studentSwaps,
            });

            const termSwaps = swapsForSchedule(schedule, studentSwaps);
            const swapStatuses = termSwaps.map((request) => effectiveSwapStatus(request, request.academicTerm));
            const openSwapRequests = termSwaps.filter((_, index) => swapStatuses[index] === "open");
            openSwaps += openSwapRequests.length;
            completedSwaps += swapStatuses.filter((status) => status === "completed").length;

            return {
                _id: student._id,
                fullName: student.fullName,
                studentId: student.studentId ?? null,
                studentType: student.studentType,
                workflowStatus,
                blockingStep,
                awaitingAction: isAwaitingStaffAction(workflowStatus),
                advisor: student.advisor
                    ? { _id: student.advisor._id, fullName: student.advisor.fullName }
                    : null,
                requestTypes: requestTypesFor({
                    pendingOverrides: studentOverrides,
                    extraHoursRequests: extraHoursForSchedule(schedule, studentExtraHours),
                    openSwapRequests,
                }),
                lastUpdatedAt: latestUpdate(schedule, studentOverrides, studentExtraHours, studentSwaps),
            };
        });

        return res.json({
            groupBy,
            generatedAt: new Date(),
            totals: {
                students: rows.length,
                awaitingAction: rows.filter((row) => row.awaitingAction).length,
                openSwaps,
                completedSwaps,
            },
            groups: groupPendingWork(rows, groupBy),
        });
    } catch (error) {
        return next(error);
    }
}
