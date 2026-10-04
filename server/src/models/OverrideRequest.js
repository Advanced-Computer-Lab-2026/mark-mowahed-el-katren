import mongoose from "mongoose";

export const OVERRIDE_TYPES =["capacity", "prerequisite", "time_conflict"];
const OVERRIDE_STATUSES = ["pending", "approved", "rejected"];

const overrideRequestSchema = new mongoose.Schema(
    {
        student: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
        academicTerm: { type: mongoose.Schema.Types.ObjectId, ref: "AcademicTerm", required: true },
        type: { type: String, enum: OVERRIDE_TYPES, required: true },
        status: { type: String, enum: OVERRIDE_STATUSES, default: "pending" },
        reason: { type: String, required: true },
        advisor: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // Advisor assigned to this student
    },
    { timestamps: true }
);

const OverrideRequest = mongoose.model("OverrideRequest", overrideRequestSchema);
export default OverrideRequest;
