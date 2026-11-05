/**
 * Trusted server integration point for Member 10's curriculum/plan assessment.
 * No such model/service exists yet. Do not infer graduation from semester 9/10,
 * or read a withinOneYear flag from an HTTP body. Until connected, <=3 requests
 * can proceed but the larger graduation exception cannot be granted.
 */
export async function getGraduationWindow({ student, academicTerm, session = null }) {
    // Keep the future resolver's signature explicit without writing to User.
    void session;
    return {
        studentId: String(student._id),
        academicTermId: String(academicTerm._id),
        verified: false,
        withinOneYear: false,
        source: "graduation_assessment_unavailable",
        reference: null,
    };
}
