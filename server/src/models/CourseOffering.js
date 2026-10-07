import mongoose from "mongoose";

const slotSchema = new mongoose.Schema(
    {
        type: { type: String, required: true, enum: ["lecture", "tutorial", "lab"] },
        groupNumber: { type: String, required: true, trim: true },
        day: {
            type: String,
            required: true,
            enum: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"],
        },
        startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
        endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
        room: { type: String, required: true, trim: true },
        maxCapacity: { type: Number, required: true, min: 1 },
        assignedCount: { type: Number, default: 0, min: 0 },
        isBiweekly: { type: Boolean, default: false },
    },
    { timestamps: true }
);

slotSchema.virtual("remainingCapacity").get(function () {
    return this.maxCapacity - this.assignedCount;
});

slotSchema.set("toJSON", { virtuals: true });

slotSchema.pre("validate", function (next) {
    if (this.startTime >= this.endTime) {
        return next(new Error("startTime must be before endTime."));
    }
    return next();
});

const eligibilitySchema = new mongoose.Schema(
    {
        major: { type: String, enum: ["CS", "DMET"], default: null },
        semester: { type: Number, required: true, min: 1, max: 10 },
    },
    { _id: false }
);

const courseOfferingSchema = new mongoose.Schema(
    {
        course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        instructors: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        eligibleGroups: { type: [eligibilitySchema], default: [] },
        isPublished: { type: Boolean, default: false },
        publishedAt: { type: Date, default: null },
        publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
        slots: {
            type: [slotSchema],
            default: [],
            validate: {
                validator(value) {
                    return Array.isArray(value) && value.length > 0;
                },
                message: "A course offering must have at least one lecture, tutorial, or lab slot.",
            },
        },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    },
    { timestamps: true }
);

// One offering per course per term.
courseOfferingSchema.index({ course: 1, academicTerm: 1 }, { unique: true });

const CourseOffering = mongoose.model("CourseOffering", courseOfferingSchema);
export default CourseOffering;
