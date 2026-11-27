import ChooseStudentDialog from "../students/ChooseStudentDialog.jsx";

// Starting a plan from the plans list: pick the student, then open the editor the student's record uses.
export default function StartPlanDialog({ onClose, plannedStudentIds }) {
    return (
        <ChooseStudentDialog
            title="Start a graduation plan"
            intro="The plan starts as a private draft that only you can see until you submit it for coordinator review."
            continueLabel="Continue to plan"
            pathFor={(studentId) => `/advisor/graduation-plans/new?studentId=${studentId}&from=plans`}
            note={(student) => (plannedStudentIds?.has(String(student._id)) ? "already has a plan" : null)}
            onClose={onClose}
        />
    );
}
