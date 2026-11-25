import { useRef, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import {
    REASON_CATEGORY_OPTIONS,
    apiErrorMessage,
    basisLabel,
    formatTerm,
} from "./mandatoryRemovalsShared.jsx";
import "./MandatoryRemovals.css";

const MAX_REASON_LENGTH = 1000;

function validateForm({ reasonCategory, reason }) {
    const errors = {};
    if (!reasonCategory) {
        errors.reasonCategory = "Choose a mandatory-course removal case.";
    }
    const text = reason.trim();
    if (!text) {
        errors.reason = "Explain why this mandatory course should be removed.";
    } else if (text.length > MAX_REASON_LENGTH) {
        errors.reason = `Keep the explanation to ${MAX_REASON_LENGTH} characters or fewer.`;
    }
    return errors;
}

/**
 * Req 64: short focused dialog for an Advisor to request removal of a mandatory course.
 * Preserves typed values if submission fails and blocks duplicate submits.
 */
export default function RequestRemovalDialog({
    student,
    term,
    course,
    summary,
    reasonEligibility,
    onClose,
    onSubmitted,
}) {
    const [reasonCategory, setReasonCategory] = useState("");
    const [reason, setReason] = useState("");
    const [errors, setErrors] = useState({});
    const [submitError, setSubmitError] = useState("");
    const [saving, setSaving] = useState(false);
    const inFlight = useRef(false);

    const selectedEligibility = reasonCategory ? reasonEligibility?.[reasonCategory] : null;
    const categoryBlocked = Boolean(selectedEligibility && !selectedEligibility.eligible);
    const selectedOption = REASON_CATEGORY_OPTIONS.find((item) => item.value === reasonCategory);

    async function handleSubmit(event) {
        event.preventDefault();
        if (inFlight.current || saving) return;

        const nextErrors = validateForm({ reasonCategory, reason });
        setErrors(nextErrors);
        setSubmitError("");
        if (Object.keys(nextErrors).length > 0) {
            const firstSelector = nextErrors.reasonCategory ? "select" : "textarea";
            event.currentTarget.querySelector(firstSelector)?.focus();
            return;
        }
        if (categoryBlocked) return;

        inFlight.current = true;
        setSaving(true);
        try {
            const { data } = await axiosClient.post("/mandatory-removals", {
                studentId: student._id,
                academicTermId: term._id,
                courseId: course.courseId,
                reasonCategory,
                reason: reason.trim(),
            });
            onSubmitted(data);
        } catch (error) {
            setSubmitError(apiErrorMessage(error, "We could not submit this removal request."));
            inFlight.current = false;
            setSaving(false);
        }
    }

    return (
        <Dialog
            open
            onClose={onClose}
            title={`Request removal of ${course.canonicalCode}`}
            busy={saving}
            footer={(
                <>
                    <Button onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form="mandatory-removal-form"
                        loading={saving}
                        disabled={categoryBlocked}
                    >
                        Submit request
                    </Button>
                </>
            )}
        >
            <form id="mandatory-removal-form" className="mr-dialog-form" noValidate onSubmit={handleSubmit}>
                <dl className="mr-dialog-context">
                    <div>
                        <dt>Student</dt>
                        <dd>{student.fullName}{student.studentId ? ` (${student.studentId})` : ""}</dd>
                    </div>
                    <div>
                        <dt>Academic term</dt>
                        <dd>{formatTerm(term)}</dd>
                    </div>
                    <div>
                        <dt>Course</dt>
                        <dd>{course.canonicalCode} — {course.title} ({course.creditHours} hrs)</dd>
                    </div>
                    <div>
                        <dt>Mandatory basis</dt>
                        <dd>{basisLabel(course.basis)}</dd>
                    </div>
                    {summary && (
                        <>
                            <div>
                                <dt>Completed hours</dt>
                                <dd>{summary.completedCreditHours} credit hours</dd>
                            </div>
                            <div>
                                <dt>Current failed courses</dt>
                                <dd>{summary.failedCoursesCount}</dd>
                            </div>
                        </>
                    )}
                </dl>

                {submitError && <Alert tone="error">{submitError}</Alert>}

                <FormField
                    label="Removal case"
                    required
                    error={errors.reasonCategory}
                    description={selectedOption?.hint}
                >
                    <select
                        data-autofocus=""
                        value={reasonCategory}
                        disabled={saving}
                        onChange={(event) => {
                            setReasonCategory(event.target.value);
                            setErrors((prev) => ({ ...prev, reasonCategory: "" }));
                            setSubmitError("");
                        }}
                    >
                        <option value="">Choose a valid case</option>
                        {REASON_CATEGORY_OPTIONS.map((option) => {
                            const eligible = reasonEligibility?.[option.value]?.eligible ?? true;
                            return (
                                <option key={option.value} value={option.value}>
                                    {option.label}{eligible ? "" : " (not eligible)"}
                                </option>
                            );
                        })}
                    </select>
                </FormField>

                {categoryBlocked && (
                    <Alert tone="warning">{selectedEligibility.reason}</Alert>
                )}

                <FormField
                    label="Explanation"
                    required
                    error={errors.reason}
                    description="Provide the academic details a coordinator needs to decide this request."
                >
                    <textarea
                        rows={4}
                        maxLength={MAX_REASON_LENGTH}
                        value={reason}
                        disabled={saving}
                        onChange={(event) => {
                            setReason(event.target.value);
                            setErrors((prev) => ({ ...prev, reason: "" }));
                            setSubmitError("");
                        }}
                    />
                </FormField>
            </form>
        </Dialog>
    );
}
