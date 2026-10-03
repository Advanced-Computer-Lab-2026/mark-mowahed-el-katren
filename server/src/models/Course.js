import mongoose from "mongoose";

/* ------------------------------------------------------------------ */
/* Shared constants and helpers (also imported by courses.controller.js) */
/* ------------------------------------------------------------------ */

export const COURSE_TYPES = ["core", "elective", "huma"];
export const FACULTIES = ["MET"];
export const MAJORS = ["CS", "DMET"];
export const MAJOR_SCOPES = [...MAJORS, "BOTH"];
export const OFFERING_SEASONS = ["Winter", "Spring", "Summer", "Any"];

// Lecture / tutorial / lab hours as listed in the MET and DMET Curriculum sheet.
// "2 hours = 1 lecture (or tutorial, or lab)", so these drive the number of
// groups an offering needs in requirement 22.
export const HOUR_FIELDS = ["lectureHours", "tutorialHours", "labHours"];

// Canonical form: 2-5 letters, one space, 3-4 digits (for example "CSEN 102").
export const COURSE_CODE_PATTERN = /^[A-Z]{2,5} \d{3,4}$/;

/**
 * Turns "csen102", "CSEN  102" or " csen 102 " into "CSEN 102".
 * Returns null when the value cannot be a course code (for example "xxxx" or "DMET/ CSEN 1001").
 */
export function normalizeCourseCode(value) {
    if (typeof value !== "string") {
        return null;
    }

    const match = value.trim().toUpperCase().match(/^([A-Z]{2,5})\s*(\d{3,4})$/);
    return match ? `${match[1]} ${match[2]}` : null;
}

function integerValidator() {
    return {
        validator: Number.isInteger,
        message: "{PATH} must be a whole number.",
    };
}

function hoursField() {
    return {
        type: Number,
        required: true,
        default: 0,
        min: 0,
        max: 20,
        validate: integerValidator(),
    };
}

function semesterField() {
    return {
        type: Number,
        min: 1,
        max: 10,
        validate: integerValidator(),
    };
}

/* ------------------------------------------------------------------ */
/* Schema                                                              */
/* ------------------------------------------------------------------ */

// Used when a course is taken in a different semester by each major.
// Example: DMET 502 is semester 5 for DMET students and semester 7 for CS students.
const semesterOverridesSchema = new mongoose.Schema(
    {
        CS: semesterField(),
        DMET: semesterField(),
    },
    { _id: false }
);

const courseSchema = new mongoose.Schema(
    {
        // No default on purpose: a missing prefix must fail, not silently become "CSEN".
        codePrefix: {
            type: String,
            required: true,
            trim: true,
            uppercase: true,
            match: /^[A-Z]{2,5}$/,
        },
        codeNumber: {
            type: String,
            required: true,
            trim: true,
            match: /^\d{3,4}$/,
        },
        // Derived from codePrefix + codeNumber in the pre("validate") hook. This is the unique key.
        canonicalCode: {
            type: String,
            required: true,
            trim: true,
            unique: true,
            uppercase: true,
            match: COURSE_CODE_PATTERN,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 220,
        },
        courseType: {
            type: String,
            required: true,
            enum: COURSE_TYPES,
            lowercase: true,
        },
        faculty: {
            type: String,
            required: true,
            enum: FACULTIES,
            uppercase: true,
            default: "MET",
        },
        majorScope: {
            type: String,
            required: true,
            enum: MAJOR_SCOPES,
            uppercase: true,
            default: "BOTH",
        },
        recommendedSemester: {
            type: Number,
            required: true,
            min: 1,
            max: 10,
            validate: integerValidator(),
        },
        majorSemesterOverrides: {
            type: semesterOverridesSchema,
            default: undefined,
        },
        offeringSeason: {
            type: String,
            required: true,
            enum: OFFERING_SEASONS,
            default: "Any",
        },
        lectureHours: hoursField(),
        tutorialHours: hoursField(),
        labHours: hoursField(),
        // Derived: lectureHours + tutorialHours + labHours (the curriculum's "Total Hours").
        creditHours: {
            type: Number,
            required: true,
            min: [1, "A course needs at least one lecture, tutorial or lab hour."],
            validate: integerValidator(),
        },
        prerequisites: {
            type: [String],
            default: [],
            validate: {
                validator(value) {
                    return Array.isArray(value) && value.every((item) => COURSE_CODE_PATTERN.test(item));
                },
                message: "prerequisites must be canonical course codes such as CSEN 202.",
            },
        },
        isActive: {
            type: Boolean,
            default: true,
        },
    },
    {
        timestamps: true,
    }
);

/* ------------------------------------------------------------------ */
/* Hooks and methods                                                   */
/* ------------------------------------------------------------------ */

courseSchema.pre("validate", function (next) {
    if (this.codePrefix && this.codeNumber) {
        this.canonicalCode = `${this.codePrefix.trim().toUpperCase()} ${this.codeNumber.trim()}`;
    }

    const hours = HOUR_FIELDS.map((field) => this[field]);
    if (hours.every((value) => Number.isFinite(value))) {
        this.creditHours = hours.reduce((sum, value) => sum + value, 0);
    }

    if (Array.isArray(this.prerequisites)) {
        this.prerequisites = [...new Set(
            this.prerequisites
                .filter((item) => typeof item === "string")
                .map((item) => normalizeCourseCode(item) ?? item.trim().toUpperCase())
                .filter(Boolean)
        )];

        if (this.canonicalCode && this.prerequisites.includes(this.canonicalCode)) {
            this.invalidate("prerequisites", "A course cannot be its own prerequisite.");
        }
    }

    // A per-major semester override only makes sense for a major the course is offered to.
    for (const major of MAJORS) {
        const override = this.majorSemesterOverrides?.[major];
        const outOfScope = this.majorScope !== "BOTH" && this.majorScope !== major;

        if (override !== undefined && override !== null && outOfScope) {
            this.invalidate(
                `majorSemesterOverrides.${major}`,
                `majorSemesterOverrides.${major} is not allowed when majorScope is ${this.majorScope}.`
            );
        }
    }

    next();
});

/**
 * Recommended semester for a given major ("CS" or "DMET").
 * Returns null when the course is not offered to that major.
 */
courseSchema.methods.recommendedSemesterFor = function (major) {
    if (this.majorScope !== "BOTH" && this.majorScope !== major) {
        return null;
    }

    return this.majorSemesterOverrides?.[major] ?? this.recommendedSemester;
};

const Course = mongoose.model("Course", courseSchema);

export default Course;