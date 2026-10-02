import mongoose from "mongoose";

const academicTermSchema = new mongoose.Schema(
    {
        academicYear: {
            type: String,
            required: true,
            trim: true,
            match: /^\d{4}\/\d{4}$/,
        },
        season: {
            type: String,
            required: true,
            enum: ["Winter", "Spring", "Summer"],
            trim: true,
        },
        registrationStartDate: {
            type: Date,
            required: true,
        },
        registrationEndDate: {
            type: Date,
            required: true,
        },
        termStartDate: {
            type: Date,
            required: true,
        },
        termEndDate: {
            type: Date,
            required: true,
        },
        teachingStartDate: {
            type: Date,
            required: true,
        },
        teachingEndDate: {
            type: Date,
            required: true,
        },
        advisingDeadline: {
            type: Date,
            required: true,
        },
        swapDeadline: {
            type: Date,
            required: true,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

academicTermSchema.index({ academicYear: 1, season: 1 }, { unique: true });

academicTermSchema.pre("validate", function (next) {
    const dateChecks = [
        ["registrationStartDate", this.registrationStartDate],
        ["registrationEndDate", this.registrationEndDate],
        ["termStartDate", this.termStartDate],
        ["termEndDate", this.termEndDate],
        ["teachingStartDate", this.teachingStartDate],
        ["teachingEndDate", this.teachingEndDate],
        ["advisingDeadline", this.advisingDeadline],
        ["swapDeadline", this.swapDeadline],
    ];

    for (const [fieldName, value] of dateChecks) {
        if (value === null || value === undefined || Number.isNaN(new Date(value).getTime())) {
            return next(new Error(`${fieldName} must be a valid date.`));
        }
    }

    if (this.registrationStartDate > this.registrationEndDate) {
        return next(new Error("registrationStartDate must be before registrationEndDate."));
    }

    if (this.termStartDate > this.termEndDate) {
        return next(new Error("termStartDate must be before termEndDate."));
    }

    if (this.teachingStartDate > this.teachingEndDate) {
        return next(new Error("teachingStartDate must be before teachingEndDate."));
    }

    if (this.registrationEndDate > this.advisingDeadline) {
        return next(new Error("advisingDeadline must be after the registration deadline."));
    }

    if (this.advisingDeadline > this.swapDeadline) {
        return next(new Error("swapDeadline must be after the advising deadline."));
    }

    if (this.registrationStartDate > this.termStartDate) {
        return next(new Error("registration must begin before the academic term starts."));
    }

    if (this.teachingStartDate < this.termStartDate) {
        return next(new Error("teachingStartDate must be on or after the academic term starts."));
    }

    if (this.teachingEndDate > this.termEndDate) {
        return next(new Error("teachingEndDate must fall within the academic term."));
    }

    return next();
});

const AcademicTerm = mongoose.model("AcademicTerm", academicTermSchema);

export default AcademicTerm;
