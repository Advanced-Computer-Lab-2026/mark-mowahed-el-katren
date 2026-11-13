import bcrypt from "bcryptjs";
import mongoose from "mongoose";

export const PROBATION_GPA_THRESHOLD = 3.7;

export function deriveAcademicStanding(gpa) {
    return gpa >= PROBATION_GPA_THRESHOLD
        ? "Probation"
        : "Good Academic Standing";
}

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: true,
            trim: true,
            minlength: 2,
            maxlength: 120,
        },
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true,
            validate: {
                validator(value) {
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                        return false;
                    }

                    const isStudentDomain = value.endsWith("@student.guc.edu.eg");
                    const isStaffDomain = value.endsWith("@guc.edu.eg");
                    const isStudent = this.role === "student" || this.constructor?.modelName === "Student";

                    return isStudent ? isStudentDomain : isStaffDomain;
                },
                message: "Email domain does not match the user's role.",
            },
        },
        passwordHash: {
            type: String,
            required: true,
            select: false,
        },
        isActive: {
            type: Boolean,
            default: true,
        },
        deactivatedAt: {
            type: Date,
            default: null,
        },
        deactivatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },
        tokenVersion: {
            type: Number,
            default: 0,
            min: 0,
        },
        lastLoginAt: {
            type: Date,
            default: null,
        },
    },
    {
        discriminatorKey: "role",
        timestamps: true,
        toJSON: {
            virtuals: true,
            transform(_doc, result) {
                delete result.passwordHash;
                delete result.__v;
                delete result.id;
                return result;
            },
        },
    }
);

userSchema.virtual("permissionRole").get(function () {
    if (this.role !== "student") {
        return this.role;
    }

    if (this.studentType === "advising") {
        return "advising_student";
    }

    if (this.studentType === "normal") {
        return "normal_student";
    }

    return null;
});

userSchema.methods.verifyPassword = function (password) {
    if (!this.passwordHash) {
        return Promise.resolve(false);
    }

    return bcrypt.compare(password, this.passwordHash);
};

userSchema.statics.hashPassword = function (password) {
    return bcrypt.hash(password, 12);
};

const User = mongoose.model("User", userSchema);

const advisorHistorySchema = new mongoose.Schema(
    {
        advisor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        assignedAt: {
            type: Date,
            required: true,
        },
        unassignedAt: {
            type: Date,
            default: null,
        },
        assignedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
    },
    { _id: false }
);

const studentSchema = new mongoose.Schema({
    studentId: {
        type: String,
        trim: true,
        match: /^\d{2}-\d{4,5}$/,
        unique: true,
        sparse: true,
    },
    studentType: {
        type: String,
        required: true,
        enum: ["normal", "advising"],
    },
    faculty: {
        type: String,
        required: true,
        enum: ["MET"],
        default: "MET",
    },
    major: {
        type: String,
        enum: ["CS", "DMET"],
        default: null,
    },
    currentSemester: {
        type: Number,
        required: true,
        min: 1,
        max: 10,
        validate: Number.isInteger,
    },
    walletBalance: {
        type: Number,
        required: true,
        min: 0,
        default: 0,
        set(value) {
            const amount = Number(value);
            return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : value;
        },
    },
    gpa: {
        type: Number,
        required: true,
        min: 0.7,
        max: 5,
        set(value) {
            if (value === null || value === undefined) {
                return value;
            }

            const number = Number(value);
            return Number.isFinite(number)
                ? Math.round((number + Number.EPSILON) * 100) / 100
                : value;
        },
    },
    academicStanding: {
        type: String,
        required: true,
        enum: ["Probation", "Good Academic Standing"],
    },
    // Req 118: how many end-of-semester standings in a row have been Probation, right up to
    // the most recent one recorded. Reset to 0 the moment a semester's standing isn't
    // Probation. The warning email fires once, exactly when this reaches 2, not on every
    // later semester that stays on probation.
    consecutiveProbationSemesters: {
        type: Number,
        required: true,
        default: 0,
        min: 0,
    },
    isTransfer: {
        type: Boolean,
        default: false,
    },
    transferNote: {
        type: String,
        trim: true,
        maxlength: 500,
    },
    advisor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    advisorHistory: {
        type: [advisorHistorySchema],
        default: [],
    },
});

studentSchema.pre("validate", function () {
    if (this.gpa !== null && this.gpa !== undefined && Number.isFinite(this.gpa)) {
        this.academicStanding = deriveAcademicStanding(this.gpa);
    }
});

// NOTE: only save()/create() and findOneAndUpdate() keep academicStanding in sync.
// Do not change gpa with updateOne/updateMany.
studentSchema.pre("findOneAndUpdate", function () {
    const update = this.getUpdate();
    if (!update || Array.isArray(update)) {
        return;
    }

    const gpa = update.$set?.gpa ?? update.gpa;
    if (gpa === undefined) {
        return;
    }

    const roundedGpa = Math.round((Number(gpa) + Number.EPSILON) * 100) / 100;
    const standing = deriveAcademicStanding(roundedGpa);

    if (update.$set) {
        update.$set.academicStanding = standing;
    } else {
        update.academicStanding = standing;
    }

    this.setUpdate(update);
});

const advisorSchema = new mongoose.Schema({
    inAdvisingSystem: {
        type: Boolean,
        default: false,
    },
    addedAt: {
        type: Date,
        default: null,
    },
    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
    removedAt: {
        type: Date,
        default: null,
    },
    removedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
    },
});

export const Student = User.discriminator("Student", studentSchema, "student");
export const Advisor = User.discriminator("Advisor", advisorSchema, "advisor");
export const Coordinator = User.discriminator("Coordinator", new mongoose.Schema(), "coordinator");
export const Administrator = User.discriminator("Administrator", new mongoose.Schema(), "administrator");

export default User;
