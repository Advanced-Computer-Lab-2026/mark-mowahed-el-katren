import mongoose from "mongoose";
import Course, {
    COURSE_TYPES,
    FACULTIES,
    MAJOR_SCOPES,
    OFFERING_SEASONS,
    normalizeCourseCode,
} from "../models/Course.js";

const MAX_ROWS = 2000;
const HOUR_FIELDS = ["lectureHours", "tutorialHours", "labHours"];

const HEADER_ALIASES = new Map([
    ["course code", "code"],
    ["code", "code"],
    ["canonical code", "code"],
    ["name", "title"],
    ["course name", "title"],
    ["title", "title"],
    ["credit hours", "creditHours"],
    ["credits", "creditHours"],
    ["course type", "courseType"],
    ["type", "courseType"],
    ["faculty", "faculty"],
    ["major", "majorScope"],
    ["major scope", "majorScope"],
    ["major eligibility", "majorScope"],
    ["faculty/major", "facultyMajor"],
    ["faculty major", "facultyMajor"],
    ["recommended semester", "recommendedSemester"],
    ["semester", "recommendedSemester"],
    ["offering season", "offeringSeason"],
    ["season", "offeringSeason"],
    ["prerequisites", "prerequisites"],
    ["prerequisite", "prerequisites"],
    ["lecture hours", "lectureHours"],
    ["tutorial hours", "tutorialHours"],
    ["lab hours", "labHours"],
]);

const REQUIRED_HEADERS = [
    "code",
    "title",
    "creditHours",
    "courseType",
    "recommendedSemester",
    "offeringSeason",
    "prerequisites",
];

export class CourseCsvImportError extends Error {
    constructor(message, errors = []) {
        super(message);
        this.name = "CourseCsvImportError";
        this.statusCode = 422;
        this.errors = errors;
    }
}

function addError(errors, row, field, message) {
    errors.push({ row, field, message });
}

function csvSyntaxError(line, message) {
    throw new CourseCsvImportError("The CSV could not be parsed.", [
        { row: line, field: "CSV", message },
    ]);
}

/** Parse RFC 4180-style records, including escaped quotes and quoted newlines. */
function parseCsvRecords(input) {
    const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
    const records = [];
    let row = [];
    let field = "";
    let inQuotes = false;
    let afterQuote = false;
    let line = 1;
    let rowLine = 1;
    let hasContent = false;

    function pushField() {
        row.push(field);
        field = "";
        afterQuote = false;
    }

    function pushRecord() {
        pushField();
        if (hasContent || row.some((value) => value.trim() !== "")) {
            records.push({ values: row, line: rowLine });
        }
        row = [];
        hasContent = false;
    }

    for (let index = 0; index < text.length; index += 1) {
        const character = text[index];

        if (inQuotes) {
            if (character === '"') {
                if (text[index + 1] === '"') {
                    field += '"';
                    index += 1;
                } else {
                    inQuotes = false;
                    afterQuote = true;
                }
            } else {
                field += character;
                if (character === "\r" && text[index + 1] === "\n") {
                    field += "\n";
                    index += 1;
                    line += 1;
                } else if (character === "\r" || character === "\n") {
                    line += 1;
                }
            }
            continue;
        }

        if (character === '"') {
            if (field.trim() !== "" || afterQuote) {
                csvSyntaxError(line, "A quote may only start at the beginning of a field.");
            }
            inQuotes = true;
            hasContent = true;
            continue;
        }

        if (character === ",") {
            pushField();
            hasContent = true;
            continue;
        }

        if (character === "\r" || character === "\n") {
            pushRecord();
            if (character === "\r" && text[index + 1] === "\n") {
                index += 1;
            }
            line += 1;
            rowLine = line;
            continue;
        }

        if (afterQuote) {
            if (character === " " || character === "\t") {
                continue;
            }
            csvSyntaxError(line, "Only a comma or line break may follow a closing quote.");
        }

        field += character;
        if (character.trim() !== "") {
            hasContent = true;
        }
    }

    if (inQuotes) {
        csvSyntaxError(rowLine, "A quoted field was not closed.");
    }

    if (field !== "" || row.length > 0 || hasContent) {
        pushRecord();
    }

    return records;
}

function normalizeHeader(value) {
    return value
        .replace(/^\uFEFF/, "")
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s*\/\s*/g, "/")
        .replace(/\s+/g, " ");
}

function mapHeaders(record, errors) {
    const columns = new Map();
    record.values.forEach((header, index) => {
        const key = HEADER_ALIASES.get(normalizeHeader(header));
        if (!key) {
            return;
        }

        if (columns.has(key)) {
            addError(errors, record.line, header || "header", "This field is provided by more than one CSV column.");
        } else {
            columns.set(key, index);
        }
    });

    for (const key of REQUIRED_HEADERS) {
        if (!columns.has(key)) {
            addError(errors, record.line, key, "Required column is missing.");
        }
    }

    const hasCombinedFacultyMajor = columns.has("facultyMajor");
    const hasSeparateFacultyMajor = columns.has("faculty") && columns.has("majorScope");
    if (!hasCombinedFacultyMajor && !hasSeparateFacultyMajor) {
        addError(errors, record.line, "faculty/major", "Provide a faculty/major column, or both faculty and major columns.");
    }
    if (hasCombinedFacultyMajor && (columns.has("faculty") || columns.has("majorScope"))) {
        addError(errors, record.line, "faculty/major", "Use either faculty/major or separate faculty and major columns, not both.");
    }

    const hourHeaders = HOUR_FIELDS.filter((field) => columns.has(field));
    if (hourHeaders.length > 0 && hourHeaders.length !== HOUR_FIELDS.length) {
        addError(errors, record.line, "hour breakdown", "If hour breakdown columns are included, provide lecture hours, tutorial hours, and lab hours.");
    }

    return { columns, hasHourBreakdown: hourHeaders.length === HOUR_FIELDS.length };
}

function cell(record, columns, key) {
    const index = columns.get(key);
    return index === undefined ? "" : (record.values[index] ?? "").trim();
}

function parseRequiredString(value, label, row, errors) {
    if (!value) {
        addError(errors, row, label, "Value is required.");
        return null;
    }
    return value;
}

function parseEnum(value, label, allowed, row, errors) {
    const raw = parseRequiredString(value, label, row, errors);
    if (raw === null) {
        return null;
    }
    const match = allowed.find((item) => item.toLowerCase() === raw.toLowerCase());
    if (!match) {
        addError(errors, row, label, "Must be one of: " + allowed.join(", ") + ".");
        return null;
    }
    return match;
}

function parseInteger(value, label, min, max, row, errors) {
    if (!/^\d+$/.test(value)) {
        addError(errors, row, label, "Must be a whole number between " + min + " and " + max + ".");
        return null;
    }
    const number = Number(value);
    if (number < min || number > max) {
        addError(errors, row, label, "Must be a whole number between " + min + " and " + max + ".");
        return null;
    }
    return number;
}

function parseFacultyMajor(record, columns, row, errors) {
    if (columns.has("facultyMajor")) {
        const raw = parseRequiredString(cell(record, columns, "facultyMajor"), "faculty/major", row, errors);
        if (raw === null) {
            return {};
        }

        const parts = raw.split(/[\/|,]/).map((part) => part.trim()).filter(Boolean);
        if (parts.length === 1) {
            const token = parts[0];
            const faculty = FACULTIES.find((item) => item.toLowerCase() === token.toLowerCase());
            const scope = MAJOR_SCOPES.find((item) => item.toLowerCase() === token.toLowerCase());
            if (faculty) {
                return { faculty, majorScope: "BOTH" };
            }
            if (scope) {
                return { faculty: "MET", majorScope: scope };
            }
        } else if (parts.length === 2) {
            const faculty = parts.find((part) => FACULTIES.some((item) => item.toLowerCase() === part.toLowerCase()));
            const major = parts.find((part) => MAJOR_SCOPES.some((item) => item.toLowerCase() === part.toLowerCase()));
            if (faculty && major) {
                return {
                    faculty: FACULTIES.find((item) => item.toLowerCase() === faculty.toLowerCase()),
                    majorScope: MAJOR_SCOPES.find((item) => item.toLowerCase() === major.toLowerCase()),
                };
            }
        }

        addError(errors, row, "faculty/major", "Use MET, CS, DMET, BOTH, or a pair such as MET/CS.");
        return {};
    }

    return {
        faculty: parseEnum(cell(record, columns, "faculty"), "faculty", FACULTIES, row, errors),
        majorScope: parseEnum(cell(record, columns, "majorScope"), "major", MAJOR_SCOPES, row, errors),
    };
}

function parsePrerequisites(value, row, errors) {
    const trimmed = value.trim();
    if (!trimmed || ["x", "none", "n/a", "na", "-"].includes(trimmed.toLowerCase())) {
        return [];
    }

    const entries = trimmed.split(/[;,|]/).map((entry) => entry.trim()).filter(Boolean);
    const prerequisites = [];
    const invalid = [];
    for (const entry of entries) {
        const code = normalizeCourseCode(entry);
        if (code) {
            prerequisites.push(code);
        } else {
            invalid.push(entry);
        }
    }
    if (invalid.length > 0) {
        addError(errors, row, "prerequisites", "Invalid course code(s): " + invalid.join(", ") + ".");
    }
    return [...new Set(prerequisites)];
}

function parseCourseRow(record, headerInfo) {
    const { columns, hasHourBreakdown } = headerInfo;
    const errors = [];
    const rawCode = cell(record, columns, "code");
    const canonicalCode = normalizeCourseCode(rawCode);
    if (!canonicalCode) {
        addError(errors, record.line, "course code", "Use a course code such as CSEN 102.");
    }

    const rawTitle = parseRequiredString(cell(record, columns, "title"), "name", record.line, errors);
    let title = rawTitle;
    if (title !== null && (title.length < 2 || title.length > 220)) {
        addError(errors, record.line, "name", "Must be between 2 and 220 characters.");
        title = null;
    }
    const creditHours = parseInteger(cell(record, columns, "creditHours"), "credit hours", 1, 60, record.line, errors);
    const courseType = parseEnum(cell(record, columns, "courseType"), "course type", COURSE_TYPES, record.line, errors);
    const facultyMajor = parseFacultyMajor(record, columns, record.line, errors);
    const recommendedSemester = parseInteger(
        cell(record, columns, "recommendedSemester"), "recommended semester", 1, 10, record.line, errors
    );
    const offeringSeason = parseEnum(
        cell(record, columns, "offeringSeason"), "offering season", OFFERING_SEASONS, record.line, errors
    );
    const prerequisites = parsePrerequisites(cell(record, columns, "prerequisites"), record.line, errors);

    let hourValues = null;
    if (hasHourBreakdown) {
        hourValues = {};
        for (const field of HOUR_FIELDS) {
            hourValues[field] = parseInteger(cell(record, columns, field), field, 0, 20, record.line, errors);
        }
        if (HOUR_FIELDS.every((field) => hourValues[field] !== null) && creditHours !== null) {
            const sum = HOUR_FIELDS.reduce((total, field) => total + hourValues[field], 0);
            if (sum !== creditHours) {
                addError(errors, record.line, "credit hours", "Must equal lecture hours + tutorial hours + lab hours (" + sum + ").");
            }
        }
    } else if (creditHours !== null) {
        if (creditHours > 20) {
            addError(errors, record.line, "credit hours", "Hour breakdown columns are required when credit hours exceed 20.");
        } else {
            hourValues = { lectureHours: creditHours, tutorialHours: 0, labHours: 0 };
        }
    }

    if (hourValues && HOUR_FIELDS.every((field) => hourValues[field] !== null)) {
        if (HOUR_FIELDS.every((field) => hourValues[field] === 0)) {
            addError(errors, record.line, "credit hours", "A course must have at least one lecture, tutorial, or lab hour.");
        }
    }

    const parsed = canonicalCode ? {
        canonicalCode,
        row: record.line,
        fields: {
            codePrefix: canonicalCode.split(" ")[0],
            codeNumber: canonicalCode.split(" ")[1],
            title,
            courseType,
            ...facultyMajor,
            recommendedSemester,
            offeringSeason,
            ...(hourValues ?? {}),
            creditHours,
            prerequisites,
        },
    } : null;

    return { parsed, errors };
}

function parseCourseCsv(text) {
    const records = parseCsvRecords(text);
    if (records.length === 0) {
        throw new CourseCsvImportError("The CSV is empty.", [{ row: 1, field: "CSV", message: "Include a header row and at least one course row." }]);
    }

    const headerErrors = [];
    const headerInfo = mapHeaders(records[0], headerErrors);
    if (headerErrors.length > 0) {
        throw new CourseCsvImportError("The CSV headers are invalid.", headerErrors);
    }

    const dataRows = records.slice(1);
    if (dataRows.length === 0) {
        throw new CourseCsvImportError("The CSV has no course rows.", [{ row: records[0].line + 1, field: "CSV", message: "Include at least one course row." }]);
    }
    if (dataRows.length > MAX_ROWS) {
        throw new CourseCsvImportError("The CSV contains too many rows.", [{ row: null, field: "CSV", message: "The maximum is " + MAX_ROWS + " course rows per import." }]);
    }

    const errors = [];
    const parsedRows = [];
    const rowsByCode = new Map();
    for (const record of dataRows) {
        if (record.values.length > records[0].values.length) {
            addError(errors, record.line, "CSV", "This row has more fields than the header row.");
        }

        const result = parseCourseRow(record, headerInfo);
        errors.push(...result.errors);
        if (result.parsed) {
            const earlierRow = rowsByCode.get(result.parsed.canonicalCode);
            if (earlierRow !== undefined) {
                addError(errors, earlierRow, "course code", "This code appears more than once in the CSV.");
                addError(errors, record.line, "course code", "This code appears more than once in the CSV.");
            } else {
                rowsByCode.set(result.parsed.canonicalCode, record.line);
            }
            parsedRows.push(result.parsed);
        }
    }

    if (errors.length > 0) {
        throw new CourseCsvImportError("Correct the CSV errors before importing; no courses were imported.", errors);
    }
    return parsedRows;
}

function validatePrerequisiteGraph(existingCourses, plans) {
    const graph = new Map(existingCourses.map((course) => [course.canonicalCode, [...course.prerequisites]]));
    const planByCode = new Map(plans.map((plan) => [plan.canonicalCode, plan]));
    const errors = [];

    for (const plan of plans) {
        graph.set(plan.canonicalCode, [...plan.fields.prerequisites]);
        for (const prerequisite of plan.fields.prerequisites) {
            if (prerequisite === plan.canonicalCode) {
                addError(errors, plan.row, "prerequisites", "A course cannot be its own prerequisite.");
            } else if (!graph.has(prerequisite) && !planByCode.has(prerequisite)) {
                addError(errors, plan.row, "prerequisites", "Unknown prerequisite course: " + prerequisite + ".");
            }
        }
    }

    const state = new Map();
    const stack = [];
    const cycles = new Set();
    function visit(code) {
        if (state.get(code) === 1) {
            const start = stack.lastIndexOf(code);
            return stack.slice(start).concat(code);
        }
        if (state.get(code) === 2) {
            return null;
        }

        state.set(code, 1);
        stack.push(code);
        let detectedCycle = null;
        for (const prerequisite of graph.get(code) ?? []) {
            if (!graph.has(prerequisite)) {
                continue;
            }
            const cycle = visit(prerequisite);
            if (cycle) {
                cycle.forEach((item) => cycles.add(item));
                detectedCycle ??= cycle;
            }
        }
        stack.pop();
        state.set(code, 2);
        return detectedCycle;
    }

    for (const plan of plans) {
        if (!state.has(plan.canonicalCode)) {
            visit(plan.canonicalCode);
        }
    }

    for (const code of cycles) {
        const plan = planByCode.get(code);
        if (plan) {
            addError(errors, plan.row, "prerequisites", "This prerequisite relationship creates a cycle involving " + code + ".");
        }
    }
    return errors;
}

function mongooseValidationErrors(error, row) {
    return Object.values(error.errors ?? {}).map((issue) => ({
        row,
        field: issue.path || "course",
        message: issue.message,
    }));
}

function isTransactionUnavailable(error) {
    return error?.code === 20
        || error?.codeName === "IllegalOperation"
        || /transactions are not supported|Transaction numbers are only allowed/i.test(error?.message ?? "");
}

export async function importCoursesFromCsv(text) {
    const parsedRows = parseCourseCsv(text);
    const session = await mongoose.startSession();

    try {
        let result;
        await session.withTransaction(async () => {
            const existingCourses = await Course.find().session(session);
            const existingByCode = new Map();
            const duplicateExistingCodes = new Set();
            for (const course of existingCourses) {
                if (existingByCode.has(course.canonicalCode)) {
                    duplicateExistingCodes.add(course.canonicalCode);
                }
                existingByCode.set(course.canonicalCode, course);
            }
            if (duplicateExistingCodes.size > 0) {
                const error = new Error("The course catalogue already contains two courses with the same code. Fix the duplicate in the catalogue before importing.");
                error.statusCode = 409;
                throw error;
            }

            const plans = parsedRows.map((parsed) => ({ ...parsed }));
            const graphErrors = validatePrerequisiteGraph(existingCourses, plans);
            if (graphErrors.length > 0) {
                throw new CourseCsvImportError("Correct the prerequisite errors before importing; no courses were imported.", graphErrors);
            }

            const validationErrors = [];
            for (const plan of plans) {
                const existing = existingByCode.get(plan.canonicalCode);
                plan.document = existing ?? new Course();
                plan.document.set(plan.fields);
                try {
                    await plan.document.validate();
                } catch (error) {
                    if (error instanceof mongoose.Error.ValidationError) {
                        validationErrors.push(...mongooseValidationErrors(error, plan.row));
                    } else {
                        throw error;
                    }
                }
                plan.isUpdate = Boolean(existing);
            }

            if (validationErrors.length > 0) {
                throw new CourseCsvImportError("Correct the course value errors before importing; no courses were imported.", validationErrors);
            }

            for (const plan of plans) {
                await plan.document.save({ session });
            }

            const createdCodes = plans.filter((plan) => !plan.isUpdate).map((plan) => plan.canonicalCode);
            const updatedCodes = plans.filter((plan) => plan.isUpdate).map((plan) => plan.canonicalCode);
            result = {
                createdCount: createdCodes.length,
                updatedCount: updatedCodes.length,
                createdCodes,
                updatedCodes,
            };
        });
        return result;
    } catch (error) {
        if (error instanceof CourseCsvImportError) {
            throw error;
        }
        if (error?.code === 11000) {
            const conflict = new Error("The course catalogue changed during this import. No courses were imported; review the file and retry.");
            conflict.statusCode = 409;
            throw conflict;
        }
        if (isTransactionUnavailable(error)) {
            const unavailable = new Error("Course CSV import requires a MongoDB replica set or sharded cluster to guarantee all-or-nothing writes.");
            unavailable.statusCode = 503;
            throw unavailable;
        }
        throw error;
    } finally {
        await session.endSession();
    }
}
