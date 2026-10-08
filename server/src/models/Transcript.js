import mongoose from "mongoose";

export const TRANSCRIPT_OUTCOMES = ["passed", "failed", "unattended"];

// GUC scale used by the student GPA field: 0.7-4.0 is a pass, 5.0 is a fail.
const PASSING_GRADE_MIN = 0.7;
const PASSING_GRADE_MAX = 4;
const FAILING_GRADE = 5;

const transcriptEntrySchema = new mongoose.Schema(
    {
        course: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Course",
            required: true,
        },
        grade: {
            type: Number,
            default: null,
        },
        outcome: {
            type: String,
            required: true,
            enum: TRANSCRIPT_OUTCOMES,
        },
    },
    { _id: false }
);

const transcriptSchema = new mongoose.Schema(
    {
        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        academicTerm: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AcademicTerm",
            required: true,
        },
        entries: {
            type: [transcriptEntrySchema],
            default: [],
        },
    },
    { timestamps: true }
);

transcriptSchema.index({ student: 1, academicTerm: 1 }, { unique: true });

function gradeIsPassing(grade) {
    return Number.isFinite(grade) && grade >= PASSING_GRADE_MIN && grade <= PASSING_GRADE_MAX;
}

transcriptSchema.pre("validate", function (next) {
    const seenCourses = new Set();

    for (const [index, entry] of this.entries.entries()) {
        const courseId = entry.course?.toString();
        if (courseId) {
            if (seenCourses.has(courseId)) {
                this.invalidate(`entries.${index}.course`, "A transcript term cannot list the same course twice.");
            }
            seenCourses.add(courseId);
        }

        if (entry.outcome === "unattended") {
            if (entry.grade !== null && entry.grade !== undefined) {
                this.invalidate(`entries.${index}.grade`, "An unattended course does not have a grade.");
            }
            continue;
        }

        if (entry.outcome === "passed" && !gradeIsPassing(entry.grade)) {
            this.invalidate(`entries.${index}.grade`, "A passed course needs a grade from 0.7 to 4.0.");
        }

        if (entry.outcome === "failed" && entry.grade !== FAILING_GRADE) {
            this.invalidate(`entries.${index}.grade`, "A failed course is recorded with grade 5.0.");
        }
    }

    next();
});

const Transcript = mongoose.model("Transcript", transcriptSchema);

export default Transcript;
