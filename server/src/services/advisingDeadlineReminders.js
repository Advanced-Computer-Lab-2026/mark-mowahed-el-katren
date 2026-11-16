import AcademicTerm from "../models/AcademicTerm.js";
import Notification from "../models/Notification.js";
import StudentSchedule from "../models/StudentSchedule.js";
import User, { Student } from "../models/User.js";
import { notifyUser } from "../utils/notifyUser.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const SCAN_INTERVAL_MS = 60 * 60 * 1000;
let scanInProgress = null;

function formatTerm(term) {
    return `${term.season} ${term.academicYear}`;
}

function formatCairoDate(date) {
    return new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Cairo",
        dateStyle: "long",
        timeStyle: "short",
    }).format(date);
}

function reminderWindow(deadline, now) {
    const remaining = deadline.getTime() - now.getTime();
    if (remaining <= 0) return null;
    if (remaining <= DAY_MS) return 1;
    if (remaining <= 7 * DAY_MS) return 7;
    return null;
}

async function deliverReminder(schedule, student, term, recipient, daysRemaining) {
    const label = daysRemaining === 1 ? "within 24 hours" : "within seven days";
    const title = daysRemaining === 1
        ? "Advising deadline is tomorrow"
        : "Advising deadline is approaching";
    const message = `The advising schedule for ${student.fullName} (${student.studentId}) in ${formatTerm(term)} is still ${schedule.status.replaceAll("_", " ")} and the advising deadline is ${label}. Deadline: ${formatCairoDate(term.advisingDeadline)}. Please review the schedule and complete the required advising work before the deadline.`;
    const windowKey = `${daysRemaining}d`;

    return notifyUser(recipient, {
        type: `advising_deadline_reminder_${windowKey}`,
        title,
        message,
        dedupeKey: `advising-deadline:${schedule._id}:${recipient._id}:${windowKey}`,
        relatedResource: "student_schedule",
        relatedResourceId: schedule._id,
    });
}

async function scanOpenSchedules(now) {
    await Notification.init();
    const terms = await AcademicTerm.find({
        advisingDeadline: { $gt: now, $lte: new Date(now.getTime() + 7 * DAY_MS) },
    }).select("academicYear season advisingDeadline");
    if (terms.length === 0) return { schedules: 0, reminders: 0 };

    const coordinators = await User.find({ role: "coordinator", isActive: true })
        .select("fullName email role");
    let schedulesFound = 0;
    let remindersAttempted = 0;

    for (const term of terms) {
        const daysRemaining = reminderWindow(term.advisingDeadline, now);
        if (!daysRemaining) continue;

        const schedules = await StudentSchedule.find({
            academicTerm: term._id,
            scheduleType: "advising",
            status: { $in: ["draft", "ready_for_student_review"] },
        }).populate({
            path: "student",
            model: Student,
            select: "fullName studentId studentType advisor isActive",
            populate: { path: "advisor", model: User, select: "fullName email role isActive inAdvisingSystem" },
        });

        for (const schedule of schedules) {
            const student = schedule.student;
            if (!student || !student.isActive || student.studentType !== "advising") continue;
            schedulesFound += 1;

            const recipientsById = new Map(coordinators.map((user) => [String(user._id), user]));
            const advisor = student.advisor;
            if (advisor?.isActive && advisor.role === "advisor" && advisor.inAdvisingSystem) {
                recipientsById.set(String(advisor._id), advisor);
            }

            const recipients = [...recipientsById.values()];
            remindersAttempted += recipients.length;
            await Promise.all(recipients.map((recipient) => deliverReminder(
                schedule, student, term, recipient, daysRemaining
            )));
        }
    }

    return { schedules: schedulesFound, reminders: remindersAttempted };
}

export async function scanAdvisingDeadlineReminders(now = new Date()) {
    if (scanInProgress) return scanInProgress;
    scanInProgress = scanOpenSchedules(now)
        .catch((error) => {
            console.error("[advising deadline reminders] scan failed:", error.message);
            throw error;
        })
        .finally(() => { scanInProgress = null; });
    return scanInProgress;
}

export function startAdvisingDeadlineReminderScheduler() {
    // Check on startup, then hourly. Notification dedupe keys make this safe on restarts.
    void scanAdvisingDeadlineReminders().catch(() => {});
    const timer = setInterval(() => {
        void scanAdvisingDeadlineReminders().catch(() => {});
    }, SCAN_INTERVAL_MS);
    timer.unref?.();
    return timer;
}
