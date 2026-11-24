import GraduationPlan from "../models/GraduationPlan.js";

const ONE_YEAR_MS = 366 * 24 * 60 * 60 * 1000;

/** Trusted, server-only evidence used by the extra-hours eligibility service. */
export async function getGraduationWindow({ student, academicTerm, session = null }) {
    const query = GraduationPlan.findOne({ student: student._id, status: "accepted" })
        .select("acceptedAt validationSnapshot.termAssessments");
    if (session) query.session(session);
    const plan = await query;
    const acceptedAt = plan?.acceptedAt ? new Date(plan.acceptedAt) : null;
    const recent = acceptedAt && Date.now() - acceptedAt.getTime() <= ONE_YEAR_MS;
    const includesTerm = plan?.validationSnapshot?.termAssessments?.some(
        (assessment) => String(assessment.academicTerm) === String(academicTerm._id)
    );
    if (plan && recent && includesTerm) {
        return {
            studentId: String(student._id),
            academicTermId: String(academicTerm._id),
            verified: true,
            withinOneYear: true,
            source: "accepted_graduation_plan",
            reference: String(plan._id),
        };
    }
    return {
        studentId: String(student._id),
        academicTermId: String(academicTerm._id),
        verified: false,
        withinOneYear: false,
        source: "graduation_assessment_unavailable",
        reference: null,
    };
}
