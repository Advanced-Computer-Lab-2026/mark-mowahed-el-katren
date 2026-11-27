import mongoose from "mongoose";
import Course, {
    COURSE_TYPES,
    FACULTIES,
    HOUR_FIELDS,
    MAJORS,
    MAJOR_SCOPES,
    OFFERING_SEASONS,
    normalizeCourseCode,
} from "../models/Course.js";
import CourseOffering from "../models/CourseOffering.js";
import { CourseCsvImportError, importCoursesFromCsv } from "../services/courseCsvImport.js";

/* ------------------------------------------------------------------ */
/* Errors                                                              */
/* ------------------------------------------------------------------ */

function httpError(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function validationError(message) {
    return httpError(400, message);
}

/**
 * Turns database errors into client-safe HTTP errors.
 * Only a collision on canonicalCode is a 409. Any other duplicate-key error means the
 * collection has an unexpected unique index (a server problem), so it is logged and
 * left to the error handler instead of being mislabelled as a client mistake.
 */
function toHttpError(error) {
    if (error?.statusCode) {
        return error;
    }

    if (error instanceof mongoose.Error.ValidationError) {
        const messages = Object.values(error.errors).map((issue) => issue.message);
        return validationError(messages.join(" "));
    }

    if (error?.code === 11000) {
        if (Object.keys(error.keyPattern ?? {}).join() === "canonicalCode") {
            return httpError(409, "A course with this code already exists. Choose a different code.");
        }

        console.error("Unexpected duplicate-key error (check for stale unique indexes):", error.message);
    }

    return error;
}

/* ------------------------------------------------------------------ */
/* Field parsers (strict: wrong types are rejected, never coerced)      */
/* ------------------------------------------------------------------ */

function parseStringField(value, fieldName) {
    if (typeof value !== "string") {
        throw validationError(`${fieldName} is required.`);
    }

    const normalized = value.trim();
    if (!normalized) {
        throw validationError(`${fieldName} is required.`);
    }

    return normalized;
}

// Case-insensitive match that returns the canonical spelling ("winter" -> "Winter").
function parseEnumField(value, fieldName, allowed) {
    const normalized = parseStringField(value, fieldName).toLowerCase();
    const match = allowed.find((option) => option.toLowerCase() === normalized);

    if (!match) {
        throw validationError(`${fieldName} must be one of: ${allowed.join(", ")}.`);
    }

    return match;
}

// Accepts integers and numeric strings ("4"); rejects null, "", true, 2.5 and so on.
function parseIntegerField(value, fieldName, min, max) {
    const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;

    if (typeof number !== "number" || !Number.isInteger(number) || number < min || number > max) {
        throw validationError(`${fieldName} must be an integer between ${min} and ${max}.`);
    }

    return number;
}

function parseBooleanField(value, fieldName) {
    if (typeof value === "boolean") {
        return value;
    }

    if (value === "true") {
        return true;
    }

    if (value === "false") {
        return false;
    }

    throw validationError(`${fieldName} must be true or false.`);
}

function normalizeCourseTitle(value) {
    const normalized = parseStringField(value, "title");

    if (normalized.length < 2 || normalized.length > 220) {
        throw validationError("title must be between 2 and 220 characters.");
    }

    return normalized;
}

function parseCodePart(value, fieldName) {
    return parseStringField(typeof value === "number" ? String(value) : value, fieldName);
}

/**
 * Accepts either `code` ("CSEN 102", "csen102") or `codePrefix` + `codeNumber`.
 * If both styles are sent they must agree. On update, a missing half falls back to the
 * stored value, so the prefix or the number can be changed on its own.
 */
function parseCourseCodeInput(rawBody, existing = null) {
    const { code, codePrefix, codeNumber } = rawBody;

    if (code !== undefined && code !== null && typeof code !== "string") {
        throw validationError("code must be a string such as CSEN 102.");
    }

    let prefix;
    let number;

    if (typeof code === "string" && code.trim()) {
        const canonical = normalizeCourseCode(code);
        if (!canonical) {
            throw validationError("code must look like CSEN 102 or MATH101.");
        }

        [prefix, number] = canonical.split(" ");

        if (codePrefix !== undefined && parseCodePart(codePrefix, "codePrefix").toUpperCase() !== prefix) {
            throw validationError("code and codePrefix do not match.");
        }

        if (codeNumber !== undefined && parseCodePart(codeNumber, "codeNumber") !== number) {
            throw validationError("code and codeNumber do not match.");
        }
    } else {
        prefix = codePrefix !== undefined ? parseCodePart(codePrefix, "codePrefix").toUpperCase() : existing?.codePrefix;
        number = codeNumber !== undefined ? parseCodePart(codeNumber, "codeNumber") : existing?.codeNumber;

        if (!prefix) {
            throw validationError("codePrefix is required.");
        }

        if (!number) {
            throw validationError("codeNumber is required.");
        }

        if (!/^[A-Z]{2,5}$/.test(prefix)) {
            throw validationError("codePrefix must be 2-5 uppercase letters, for example CSEN.");
        }

        if (!/^\d{3,4}$/.test(number)) {
            throw validationError("codeNumber must be 3 or 4 digits.");
        }
    }

    return { codePrefix: prefix, codeNumber: number, canonicalCode: `${prefix} ${number}` };
}

/**
 * lectureHours / tutorialHours / labHours are the source of truth; creditHours is their sum.
 * If the client also sends creditHours it must match. On update, omitted hour fields keep
 * their stored value.
 */
function parseHours(rawBody, existing = null) {
    if (!existing && HOUR_FIELDS.every((field) => rawBody[field] === undefined)) {
        throw validationError(
            "Provide at least one of lectureHours, tutorialHours or labHours (creditHours is calculated as their sum)."
        );
    }

    const hours = {};
    for (const field of HOUR_FIELDS) {
        hours[field] = rawBody[field] !== undefined
            ? parseIntegerField(rawBody[field], field, 0, 20)
            : (existing?.[field] ?? 0);
    }

    const creditHours = HOUR_FIELDS.reduce((sum, field) => sum + hours[field], 0);
    if (creditHours < 1) {
        throw validationError("A course needs at least one lecture, tutorial or lab hour.");
    }

    if (rawBody.creditHours !== undefined) {
        const requested = parseIntegerField(rawBody.creditHours, "creditHours", 1, 60);
        if (requested !== creditHours) {
            throw validationError(
                `creditHours (${requested}) must equal lectureHours + tutorialHours + labHours (${creditHours}).`
            );
        }
    }

    return { ...hours, creditHours };
}

/**
 * Optional { CS: 7, DMET: 5 } map for courses taken in different semesters by each major.
 * `null` clears it. Keys must be a major the course is offered to.
 */
function parseSemesterOverrides(value, majorScope) {
    if (value === null) {
        return {};
    }

    if (typeof value !== "object" || Array.isArray(value)) {
        throw validationError('majorSemesterOverrides must be an object such as { "CS": 7 }, or null to clear it.');
    }

    const overrides = {};
    for (const [key, semester] of Object.entries(value)) {
        const major = key.toUpperCase();

        if (!MAJORS.includes(major)) {
            throw validationError(`majorSemesterOverrides keys must be one of: ${MAJORS.join(", ")}.`);
        }

        if (majorScope !== "BOTH" && majorScope !== major) {
            throw validationError(`majorSemesterOverrides.${major} is not allowed when majorScope is ${majorScope}.`);
        }

        overrides[major] = parseIntegerField(semester, `majorSemesterOverrides.${major}`, 1, 10);
    }

    return overrides;
}

function readStoredOverrides(course) {
    const overrides = {};
    for (const major of MAJORS) {
        const semester = course.majorSemesterOverrides?.[major];
        if (semester !== undefined && semester !== null) {
            overrides[major] = semester;
        }
    }

    return overrides;
}

// Accepts an array or a comma-separated string. Every entry must be a valid course code.
function parsePrerequisites(value) {
    if (value === undefined || value === null || value === "") {
        return [];
    }

    const items = Array.isArray(value) ? value : String(value).split(",");
    const codes = [];
    const invalid = [];

    for (const item of items) {
        if (typeof item === "string" && item.trim() === "") {
            continue;
        }

        const canonical = normalizeCourseCode(item);
        if (canonical) {
            codes.push(canonical);
        } else {
            invalid.push(String(item));
        }
    }

    if (invalid.length > 0) {
        throw validationError(`Invalid prerequisite code(s): ${invalid.join(", ")}. Use codes such as CSEN 202.`);
    }

    return [...new Set(codes)];
}

/* ------------------------------------------------------------------ */
/* Database-backed integrity checks                                    */
/* ------------------------------------------------------------------ */

async function findCourseOrThrow(id) {
    const course = mongoose.isValidObjectId(id) ? await Course.findById(id) : null;

    if (!course) {
        throw httpError(404, "Course not found.");
    }

    return course;
}

function findDependents(canonicalCode) {
    return Course.find({ prerequisites: canonicalCode }).select("canonicalCode").sort({ canonicalCode: 1 });
}

/**
 * Prerequisites must exist, must not include the course itself, and must not create a loop
 * (A needs B, B needs C, C needs A). Requirement 128 (CSV import) will need a different
 * two-pass approach, because a file can list a course before its prerequisites.
 */
async function assertPrerequisitesValid(canonicalCode, prerequisites) {
    if (prerequisites.length === 0) {
        return;
    }

    if (prerequisites.includes(canonicalCode)) {
        throw validationError("A course cannot be its own prerequisite.");
    }

    const found = await Course.find({ canonicalCode: { $in: prerequisites } }).select("canonicalCode prerequisites");
    const foundCodes = new Set(found.map((course) => course.canonicalCode));
    const missing = prerequisites.filter((code) => !foundCodes.has(code));

    if (missing.length > 0) {
        throw validationError(`Unknown prerequisite course(s): ${missing.join(", ")}. Create them first.`);
    }

    // Walk up the prerequisite chain; reaching this course again means a loop.
    const visited = new Set(prerequisites);
    let frontier = [...new Set(found.flatMap((course) => course.prerequisites))];

    while (frontier.length > 0) {
        if (frontier.includes(canonicalCode)) {
            throw validationError(`These prerequisites would make ${canonicalCode} depend on itself through a chain of courses.`);
        }

        frontier.forEach((code) => visited.add(code));
        const parents = await Course.find({ canonicalCode: { $in: frontier } }).select("prerequisites");
        frontier = [...new Set(parents.flatMap((course) => course.prerequisites))].filter((code) => !visited.has(code));
    }
}

/* ------------------------------------------------------------------ */
/* Handlers                                                            */
/* ------------------------------------------------------------------ */

export async function listCourses(req, res, next) {
    try {
        const courses = await Course.find().sort({ canonicalCode: 1 });
        return res.json({ courses });
    } catch (error) {
        return next(toHttpError(error));
    }
}

export async function importCoursesCsv(req, res, next) {
    if (typeof req.body !== "string") {
        return res.status(415).json({
            message: "Upload the CSV body with Content-Type text/csv or application/csv.",
        });
    }

    try {
        const result = await importCoursesFromCsv(req.body);
        return res.json({
            message: "Course CSV import completed successfully.",
            ...result,
        });
    } catch (error) {
        if (error instanceof CourseCsvImportError) {
            return res.status(error.statusCode).json({
                message: error.message,
                errors: error.errors,
            });
        }
        return next(toHttpError(error));
    }
}

export async function getCourse(req, res, next) {
    try {
        const course = await findCourseOrThrow(req.params.id);
        return res.json({ course });
    } catch (error) {
        return next(toHttpError(error));
    }
}

export async function createCourse(req, res, next) {
    try {
        const rawBody = req.body ?? {};
        const code = parseCourseCodeInput(rawBody);
        const majorScope = parseEnumField(rawBody.majorScope ?? "BOTH", "majorScope", MAJOR_SCOPES);

        const payload = {
            codePrefix: code.codePrefix,
            codeNumber: code.codeNumber,
            title: normalizeCourseTitle(rawBody.title ?? rawBody.name),
            courseType: parseEnumField(rawBody.courseType, "courseType", COURSE_TYPES),
            faculty: parseEnumField(rawBody.faculty ?? "MET", "faculty", FACULTIES),
            majorScope,
            recommendedSemester: parseIntegerField(rawBody.recommendedSemester, "recommendedSemester", 1, 10),
            offeringSeason: parseEnumField(rawBody.offeringSeason ?? "Any", "offeringSeason", OFFERING_SEASONS),
            ...parseHours(rawBody),
            prerequisites: parsePrerequisites(rawBody.prerequisites),
            isActive: rawBody.isActive === undefined ? true : parseBooleanField(rawBody.isActive, "isActive"),
        };

        if (rawBody.majorSemesterOverrides !== undefined) {
            const overrides = parseSemesterOverrides(rawBody.majorSemesterOverrides, majorScope);
            if (Object.keys(overrides).length > 0) {
                payload.majorSemesterOverrides = overrides;
            }
        }

        await assertPrerequisitesValid(code.canonicalCode, payload.prerequisites);

        const course = await Course.create(payload);

        return res.status(201).json({
            message: "Course created successfully.",
            course,
        });
    } catch (error) {
        return next(toHttpError(error));
    }
}

export async function updateCourse(req, res, next) {
    try {
        const rawBody = req.body ?? {};
        const course = await findCourseOrThrow(req.params.id);

        const updatePayload = {};
        let nextCode = course.canonicalCode;

        if (rawBody.code !== undefined || rawBody.codePrefix !== undefined || rawBody.codeNumber !== undefined) {
            const parsedCode = parseCourseCodeInput(rawBody, course);
            updatePayload.codePrefix = parsedCode.codePrefix;
            updatePayload.codeNumber = parsedCode.codeNumber;
            nextCode = parsedCode.canonicalCode;
        }

        if (rawBody.title !== undefined || rawBody.name !== undefined) {
            updatePayload.title = normalizeCourseTitle(rawBody.title ?? rawBody.name);
        }

        if (rawBody.courseType !== undefined) {
            updatePayload.courseType = parseEnumField(rawBody.courseType, "courseType", COURSE_TYPES);
        }

        if (rawBody.faculty !== undefined) {
            updatePayload.faculty = parseEnumField(rawBody.faculty, "faculty", FACULTIES);
        }

        if (rawBody.majorScope !== undefined) {
            updatePayload.majorScope = parseEnumField(rawBody.majorScope, "majorScope", MAJOR_SCOPES);
        }

        if (rawBody.recommendedSemester !== undefined) {
            updatePayload.recommendedSemester = parseIntegerField(rawBody.recommendedSemester, "recommendedSemester", 1, 10);
        }

        if (rawBody.offeringSeason !== undefined) {
            updatePayload.offeringSeason = parseEnumField(rawBody.offeringSeason, "offeringSeason", OFFERING_SEASONS);
        }

        if (HOUR_FIELDS.some((field) => rawBody[field] !== undefined) || rawBody.creditHours !== undefined) {
            Object.assign(updatePayload, parseHours(rawBody, course));
        }

        if (rawBody.prerequisites !== undefined) {
            updatePayload.prerequisites = parsePrerequisites(rawBody.prerequisites);
        }

        if (rawBody.isActive !== undefined) {
            updatePayload.isActive = parseBooleanField(rawBody.isActive, "isActive");
        }

        // Overrides are checked against the majorScope the course will have after this update.
        const nextScope = updatePayload.majorScope ?? course.majorScope;
        let overridesUpdate;

        if (rawBody.majorSemesterOverrides !== undefined) {
            overridesUpdate = parseSemesterOverrides(rawBody.majorSemesterOverrides, nextScope);
        } else if (updatePayload.majorScope !== undefined) {
            parseSemesterOverrides(readStoredOverrides(course), nextScope);
        }

        if (Object.keys(updatePayload).length === 0 && overridesUpdate === undefined) {
            return res.json({ message: "No course fields were provided for update.", course });
        }

        const codeChanged = nextCode !== course.canonicalCode;
        if (codeChanged) {
            const dependents = await findDependents(course.canonicalCode);
            if (dependents.length > 0) {
                throw httpError(
                    409,
                    `Cannot change the code of ${course.canonicalCode}: it is a prerequisite of ${dependents
                        .map((dependent) => dependent.canonicalCode)
                        .join(", ")}. Update those courses first.`
                );
            }
        }

        if (updatePayload.prerequisites !== undefined || codeChanged) {
            await assertPrerequisitesValid(nextCode, updatePayload.prerequisites ?? [...course.prerequisites]);
        }

        course.set(updatePayload);

        if (overridesUpdate !== undefined) {
            course.majorSemesterOverrides = Object.keys(overridesUpdate).length > 0 ? overridesUpdate : undefined;
        }

        await course.save();

        return res.json({
            message: "Course updated successfully.",
            course,
        });
    } catch (error) {
        return next(toHttpError(error));
    }
}

export async function deleteCourse(req, res, next) {
    try {
        const course = await findCourseOrThrow(req.params.id);

        const dependents = await findDependents(course.canonicalCode);
        if (dependents.length > 0) {
            throw httpError(
                409,
                `Cannot delete ${course.canonicalCode}: it is a prerequisite of ${dependents
                    .map((dependent) => dependent.canonicalCode)
                    .join(", ")}. Remove it from those courses first.`
            );
        }

        const offeringCount = await CourseOffering.countDocuments({ course: course._id });
        if (offeringCount > 0) {
            throw httpError(
                409,
                `Cannot delete ${course.canonicalCode}: ${offeringCount === 1 ? "1 term offering uses" : `${offeringCount} term offerings use`} it. Delete ${offeringCount === 1 ? "that offering" : "those offerings"} first, or mark the course inactive.`
            );
        }

        await course.deleteOne();

        return res.json({
            message: "Course deleted successfully.",
            course,
        });
    } catch (error) {
        return next(toHttpError(error));
    }
}
