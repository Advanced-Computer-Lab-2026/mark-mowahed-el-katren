import mongoose from "mongoose";
import Course from "../models/Course.js";

// Course is live — 2A's real model merged 2026-10-03 (see docs/schema-agreement.md).
// This file remains the single place offerings.controller.js looks up a course by id,
// so if the lookup strategy ever needs to change again, this is still the only file to touch.
//
// isValidObjectId guards against Mongoose throwing a CastError for a malformed id (e.g.
// wrong length/characters) instead of returning null. Every caller already treats a null
// return as "course not found" (404) — without this guard, a malformed id would instead
// throw past that check and surface as an uncaught 500. A well-formed but non-existent id
// still correctly resolves to null via Course.findById itself.
export async function findCourseById(id) {
    if (!mongoose.isValidObjectId(id)) {
        return null;
    }

    return Course.findById(id);
}
