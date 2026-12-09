import { useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Alert, Button, Dialog, FormField } from "../../components/ui";
import { requestError } from "../advisors/advisorsShared.js";
import "../advisors/Advisors.css";

function standingResult(data) {
    if (data.warningSent === null) {
        return { tone: "success", text: data.message, previews: [] };
    }
    return {
        tone: data.warningSent ? "success" : "warning",
        text: data.message,
        previews: data.warningPreviewUrl ? [{ label: "View the probation warning email", url: data.warningPreviewUrl }] : [],
    };
}

/**
 * Req 118: records an advising student's GPA at the end of a semester - the only event that
 * can move currentSemester or academicStanding. Coordinator/Administrator only (enforced by
 * the route); the dialog never lets the caller pick the resulting standing or decide to send
 * the probation-warning email - both are derived automatically after saving.
 */
export default function RecordSemesterStandingDialog({ student, onClose, onRecorded }) {
    const [gpa, setGpa] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    async function submit(event) {
        event.preventDefault();
        const value = Number(gpa);
        if (gpa.trim() === "" || !Number.isFinite(value) || value < 0.7 || value > 5) {
            setError("Enter a GPA from 0.7 to 5.0.");
            return;
        }
        setSaving(true);
        setError("");
        try {
            const { data } = await axiosClient.put(`/students/${student._id}/semester-standing`, {
                gpa: value,
                expectedUpdatedAt: student.updatedAt,
            });
            onRecorded(data, standingResult(data));
        } catch (requestFailure) {
            setError(requestError(requestFailure, "We could not record this semester's standing."));
            setSaving(false);
        }
    }

    return (
        <Dialog
            open
            onClose={onClose}
            title={`Record semester standing for ${student.fullName}`}
            busy={saving}
            footer={<>
                <Button onClick={onClose} disabled={saving}>Cancel</Button>
                <Button variant="primary" type="submit" form="record-standing-form" loading={saving}>Record standing</Button>
            </>}
        >
            <form id="record-standing-form" className="advisor-dialog" noValidate onSubmit={submit}>
                <p className="advisor-note">
                    Currently semester {student.currentSemester}, GPA {Number(student.gpa).toFixed(2)}, {student.academicStanding}.
                    {student.consecutiveProbationSemesters > 0 &&
                        ` ${student.consecutiveProbationSemesters} consecutive probation ${student.consecutiveProbationSemesters === 1 ? "semester" : "semesters"} so far.`}
                </p>
                <p className="advisor-note">
                    This is the GPA on record once this semester's grades are final. Saving it moves the student into
                    semester {Math.min(student.currentSemester + 1, 10)} and re-derives their academic standing - you
                    cannot set the standing directly. A probation-warning email is sent automatically if this is the
                    student's second consecutive probation semester.
                </p>

                <FormField label="End-of-semester GPA" required>
                    <input
                        data-autofocus
                        type="number"
                        min="0.7"
                        max="5"
                        step="0.01"
                        value={gpa}
                        onChange={(event) => { setGpa(event.target.value); setError(""); }}
                        placeholder="e.g. 3.25"
                    />
                </FormField>

                {error && <Alert tone="error">{error}</Alert>}
            </form>
        </Dialog>
    );
}
