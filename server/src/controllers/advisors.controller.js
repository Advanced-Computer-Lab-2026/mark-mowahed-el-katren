import { Advisor, Student } from "../models/User.js";
import { formatDate, notifyUser } from "../utils/notifyUser.js";

// Advisors are staff, so only the exact @guc.edu.eg domain is accepted
// (a @student.guc.edu.eg address fails because "student." precedes "guc").
const STAFF_EMAIL_PATTERN = /^[^\s@]+@guc\.edu\.eg$/;

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function parseAdvisorEmail(value) {
    const email = typeof value === "string" ? value.trim().toLowerCase() : "";

    if (!email) {
        throw httpError(400, "email is required.");
    }

    if (!STAFF_EMAIL_PATTERN.test(email)) {
        throw httpError(400, "Enter a valid GUC staff email ending in @guc.edu.eg.");
    }

    return email;
}

async function findAdvisorByEmail(email) {
    const advisor = await Advisor.findOne({ email });
    if (!advisor) {
        throw httpError(404, "No advisor account uses this email.");
    }

    return advisor;
}

function toAdvisorSummary(advisor) {
    return {
        _id: advisor._id,
        fullName: advisor.fullName,
        email: advisor.email,
        isActive: advisor.isActive,
        inAdvisingSystem: advisor.inAdvisingSystem,
        addedAt: advisor.addedAt,
    };
}

// Single-advisor responses also report how many students the advisor still has,
// because removal (req 12) is blocked until those students are reassigned.
async function toAdvisorDetails(advisor) {
    const assignedStudentCount = await Student.countDocuments({ advisor: advisor._id });
    return { ...toAdvisorSummary(advisor), assignedStudentCount };
}

export async function listAdvisors(req, res, next) {
    try {
        const advisors = await Advisor.find().sort({ fullName: 1 });
        const counts = await Student.aggregate([
            { $match: { advisor: { $in: advisors.map((advisor) => advisor._id) } } },
            { $group: { _id: "$advisor", count: { $sum: 1 } } },
        ]);
        const countsById = new Map(counts.map((item) => [String(item._id), item.count]));
        return res.json({
            advisors: advisors.map((advisor) => ({
                ...toAdvisorSummary(advisor),
                assignedStudentCount: countsById.get(String(advisor._id)) ?? 0,
            })),
        });
    } catch (error) {
        return next(error);
    }
}

// Reqs 11-12: lets the coordinator confirm who an email belongs to before adding or removing them.
export async function lookupAdvisor(req, res, next) {
    try {
        const advisor = await findAdvisorByEmail(parseAdvisorEmail(req.query.email));
        return res.json({ advisor: await toAdvisorDetails(advisor) });
    } catch (error) {
        return next(error);
    }
}

// Req 11: adding is a toggle on an existing advisor account, never an account creation.
export async function addAdvisor(req, res, next) {
    try {
        const advisor = await findAdvisorByEmail(parseAdvisorEmail(req.body?.email));

        if (!advisor.isActive) {
            throw httpError(409, "This advisor's account is deactivated, so they cannot be added.");
        }

        if (advisor.inAdvisingSystem) {
            throw httpError(409, `${advisor.fullName} is already in the advising system.`);
        }

        const addedAt = new Date();
        advisor.set({
            inAdvisingSystem: true,
            addedAt,
            addedBy: req.user._id,
            removedAt: null,
            removedBy: null,
        });
        await advisor.save();

        const { outcomeMessage, ...email } = await notifyUser(advisor, {
            type: "advisor_added",
            title: "You have been added to the advising system",
            message:
                `${req.user.fullName} (Coordinator) added you to the GUC MET advising system on ${formatDate(addedAt)}.\n` +
                "You can now be assigned advising students and work on their schedules.",
            sender: req.user,
        });

        return res.json({
            message: `${advisor.fullName} was added to the advising system.${outcomeMessage}`,
            advisor: await toAdvisorDetails(advisor),
            ...email,
        });
    } catch (error) {
        return next(error);
    }
}

// Req 12: removal only flips the advisor out of the system. The account, isActive,
// addedAt/addedBy and every student's advisorHistory are left untouched, so the
// advisor's past actions stay in the history.
export async function removeAdvisor(req, res, next) {
    try {
        const advisor = await findAdvisorByEmail(parseAdvisorEmail(req.body?.email));

        if (!advisor.inAdvisingSystem) {
            throw httpError(409, `${advisor.fullName} is not in the advising system.`);
        }

        const assignedStudentCount = await Student.countDocuments({ advisor: advisor._id });
        if (assignedStudentCount > 0) {
            const students = assignedStudentCount === 1 ? "1 assigned student" : `${assignedStudentCount} assigned students`;
            throw httpError(
                409,
                `${advisor.fullName} still has ${students}. Reassign them to another advisor before removing ${advisor.fullName}.`
            );
        }

        const removedAt = new Date();
        advisor.set({
            inAdvisingSystem: false,
            removedAt,
            removedBy: req.user._id,
        });
        await advisor.save();

        const { outcomeMessage, ...email } = await notifyUser(advisor, {
            type: "advisor_removed",
            title: "You have been removed from the advising system",
            message:
                `${req.user.fullName} (Coordinator) removed you from the GUC MET advising system on ${formatDate(removedAt)}.\n` +
                "Your account is still active, and your previous actions remain in the schedule activity history.",
            sender: req.user,
        });

        return res.json({
            message: `${advisor.fullName} was removed from the advising system. Their past actions remain in the history.${outcomeMessage}`,
            advisor: await toAdvisorDetails(advisor),
            ...email,
        });
    } catch (error) {
        return next(error);
    }
}
