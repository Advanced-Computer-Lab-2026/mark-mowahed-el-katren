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

function dateOrderError(message) {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
}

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
        return next(dateOrderError("Registration must open before it closes."));
    }

    if (this.termStartDate > this.termEndDate) {
        return next(dateOrderError("The term must start before it ends."));
    }

    if (this.teachingStartDate > this.teachingEndDate) {
        return next(dateOrderError("Teaching must start before it ends."));
    }

    if (this.registrationEndDate > this.advisingDeadline) {
        return next(dateOrderError("The advising deadline can't be before registration closes."));
    }

    if (this.advisingDeadline > this.swapDeadline) {
        return next(dateOrderError("The swap deadline can't be before the advising deadline."));
    }

    if (this.registrationStartDate > this.termStartDate) {
        return next(dateOrderError("Registration must open before the term starts."));
    }

    if (this.teachingStartDate < this.termStartDate) {
        return next(dateOrderError("Teaching can't start before the term starts."));
    }

    if (this.teachingEndDate > this.termEndDate) {
        return next(dateOrderError("Teaching can't end after the term ends."));
    }

    return next();
});

const AcademicTerm = mongoose.model("AcademicTerm", academicTermSchema);

export default AcademicTerm;
