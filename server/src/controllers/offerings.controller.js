import mongoose from "mongoose";
import CourseOffering from "../models/CourseOffering.js";
import AcademicTerm from "../models/AcademicTerm.js";
import User from "../models/User.js";
import StudentSchedule from "../models/StudentSchedule.js";
import { findCourseById } from "../services/courseLookup.js";

function validationError(message) {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
}

function notFoundError(message) {
    const error = new Error(message);
    error.statusCode = 404;
    return error;
}

const SLOT_TYPES = ["lecture", "tutorial", "lab"];
const SLOT_DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// `allowId` is used by the update path: a slot may carry an `_id` naming an existing
// slot on the offering (so its assignedCount can be carried over and checked against
// the new maxCapacity). Create never passes allowId, since nothing exists yet to reference.
function parseSlots(rawSlots, { allowId = false } = {}) {
    if (!Array.isArray(rawSlots) || rawSlots.length === 0) {
        throw validationError("At least one lecture, tutorial, or lab slot is required.");
    }

    return rawSlots.map((rawSlot, index) => {
        const label = `slots[${index}]`;
        const slot = rawSlot ?? {};

        if (!SLOT_TYPES.includes(slot.type)) {
            throw validationError(`${label}.type must be one of: ${SLOT_TYPES.join(", ")}.`);
        }

        if (typeof slot.groupNumber !== "string" || !slot.groupNumber.trim()) {
            throw validationError(`${label}.groupNumber is required.`);
        }

        if (!SLOT_DAYS.includes(slot.day)) {
            throw validationError(`${label}.day must be one of: ${SLOT_DAYS.join(", ")}.`);
        }

        if (typeof slot.startTime !== "string" || !TIME_PATTERN.test(slot.startTime)) {
            throw validationError(`${label}.startTime must be a valid HH:MM time.`);
        }

        if (typeof slot.endTime !== "string" || !TIME_PATTERN.test(slot.endTime)) {
            throw validationError(`${label}.endTime must be a valid HH:MM time.`);
        }

        if (slot.startTime >= slot.endTime) {
            throw validationError(`${label}.startTime must be before ${label}.endTime.`);
        }

        if (typeof slot.room !== "string" || !slot.room.trim()) {
            throw validationError(`${label}.room is required.`);
        }

        const maxCapacity = Number(slot.maxCapacity);
        if (!Number.isInteger(maxCapacity) || maxCapacity < 1) {
            throw validationError(`${label}.maxCapacity must be a positive integer.`);
        }

        const parsed = {
            type: slot.type,
            groupNumber: slot.groupNumber.trim(),
            day: slot.day,
            startTime: slot.startTime,
            endTime: slot.endTime,
            room: slot.room.trim(),
            maxCapacity,
        };

        // Odd hours (D02): 3 lecture hours are one weekly lecture and one held every other week.
        if (slot.isBiweekly !== undefined) {
            if (typeof slot.isBiweekly !== "boolean") {
                throw validationError(`${label}.isBiweekly must be true or false.`);
            }
            parsed.isBiweekly = slot.isBiweekly;
        }

        if (allowId && slot._id !== undefined) {
            if (typeof slot._id !== "string" || !slot._id.trim()) {
                throw validationError(`${label}._id must be a string when provided.`);
            }
            parsed._id = slot._id.trim();
        }

        return parsed;
    });
}

// Flags two slots as clashing only when they share a type+groupNumber (the same
// physical class meeting more than once) or the same room, on the same day, with
// overlapping times. Only catches conflicts within the slots being submitted in
// this one request — see assertNoCrossOfferingClashes below for conflicts against
// slots already saved on other offerings.
// D02: a group that meets more than once a week (two slots sharing type and group number) is
// one class, so its students and seats are the same at every meeting.
function assertGroupsShareCapacity(slots) {
    const capacities = new Map();
    for (const slot of slots) {
        const key = `${slot.type}:${slot.groupNumber}`;
        if (capacities.has(key) && capacities.get(key) !== slot.maxCapacity) {
            throw validationError(`Every meeting of ${slot.type} group ${slot.groupNumber} needs the same capacity.`);
        }
        capacities.set(key, slot.maxCapacity);
    }
}

function assertNoInternalClashes(slots) {
    for (let i = 0; i < slots.length; i += 1) {
        for (let j = i + 1; j < slots.length; j += 1) {
            const a = slots[i];
            const b = slots[j];

            if (a.day !== b.day) {
                continue;
            }

            const sameMeeting = a.type === b.type && a.groupNumber === b.groupNumber;
            const sameRoom = a.room === b.room;
            if (!sameMeeting && !sameRoom) {
                continue;
            }

            const overlaps = a.startTime < b.endTime && b.startTime < a.endTime;
            if (overlaps) {
                throw validationError(
                    `Two sessions clash on ${a.day}: ${a.type} group ${a.groupNumber} (${a.startTime}–${a.endTime}) and ${b.type} group ${b.groupNumber} (${b.startTime}–${b.endTime}) use the same ${sameMeeting ? "group" : "room"}.`
                );
            }
        }
    }
}

// Catches clashes against slots already saved on OTHER offerings in the same term —
// the gap assertNoInternalClashes above explicitly doesn't cover (it only looks within
// the slots of a single create/update request). A conflict is same day + overlapping
// time + (same room OR a shared instructor between the two offerings). Deviates from a
// pure (slots, academicTermId, excludeOfferingId) signature by also taking instructorIds:
// the "shared instructor" half of the rule is offering-vs-offering, not slot-level, so the
// calling offering's instructor set has to come from somewhere, and nothing else in scope
// already had it at the call site — see the walkthrough for why this was necessary.
// excludeOfferingId is omitted on create (nothing to exclude yet); updateCourseOffering
// passes the offering's own _id so an update is never flagged as clashing with itself.
async function assertNoCrossOfferingClashes(slots, academicTermId, instructorIds, excludeOfferingId) {
    const filter = { academicTerm: academicTermId };
    if (excludeOfferingId) {
        filter._id = { $ne: excludeOfferingId };
    }

    const otherOfferings = await CourseOffering.find(filter)
        .select("course instructors slots")
        .populate("course", "canonicalCode");

    const conflicts = findCrossOfferingClashes(slots, instructorIds, otherOfferings);
    if (conflicts.length === 0) {
        return;
    }

    throw validationError(`Timetable conflict: ${conflicts.join("; ")}.`);
}

// The comparison behind assertNoCrossOfferingClashes. Req 24 copies offerings despite
// clashes and only reports them, so it calls this directly. otherOfferings need
// course populated with canonicalCode.
function findCrossOfferingClashes(slots, instructorIds, otherOfferings) {
    const instructorIdSet = new Set((instructorIds || []).map((id) => id.toString()));
    const conflicts = [];

    for (const otherOffering of otherOfferings) {
        const sharesInstructor = otherOffering.instructors.some((otherId) => instructorIdSet.has(otherId.toString()));
        const courseLabel = otherOffering.course?.canonicalCode ?? "another course";

        for (const slot of slots) {
            for (const otherSlot of otherOffering.slots) {
                if (slot.day !== otherSlot.day) {
                    continue;
                }

                const sameRoom = slot.room === otherSlot.room;
                if (!sameRoom && !sharesInstructor) {
                    continue;
                }

                const overlaps = slot.startTime < otherSlot.endTime && otherSlot.startTime < slot.endTime;
                if (!overlaps) {
                    continue;
                }

                const reason = sameRoom ? `Room ${otherSlot.room}` : "A shared instructor";
                conflicts.push(
                    `${reason} is already booked on ${otherSlot.day} ${otherSlot.startTime}–${otherSlot.endTime} by ${courseLabel}`
                );
            }
        }
    }

    return conflicts;
}

function parseEligibleGroups(rawEligibleGroups) {
    if (rawEligibleGroups === undefined) {
        return [];
    }

    if (!Array.isArray(rawEligibleGroups)) {
        throw validationError("eligibleGroups must be an array.");
    }

    return rawEligibleGroups.map((rawGroup, index) => {
        const label = `eligibleGroups[${index}]`;
        const group = rawGroup ?? {};

        const semester = Number(group.semester);
        if (!Number.isInteger(semester) || semester < 1 || semester > 10) {
            throw validationError(`${label}.semester must be an integer between 1 and 10.`);
        }

        let major = null;
        if (group.major !== undefined && group.major !== null) {
            if (!["CS", "DMET"].includes(group.major)) {
                throw validationError(`${label}.major must be "CS", "DMET", or null.`);
            }
            major = group.major;
        }

        return { major, semester };
    });
}

// Resolved 2026-10-03: a course's majorScope constrains which majors its offering's
// eligibleGroups may list. "BOTH" allows CS and DMET to mix freely; "CS"/"DMET" means
// every eligible group must match that single major exactly.
function assertEligibleGroupsMatchMajorScope(course, eligibleGroups) {
    if (course.majorScope === "BOTH") {
        return;
    }

    eligibleGroups.forEach((group, index) => {
        if (group.major !== course.majorScope) {
            throw validationError(
                `${course.canonicalCode} is for ${course.majorScope} only, so every eligible group must be ${course.majorScope}.`
            );
        }
    });
}

// Shared by the update path (blocking silent slot removal, Req 25) and both
// delete paths (Req 26). Takes any list of slot subdocuments and throws a single
// 400 naming every one of them that still has assigned students, rather than
// stopping at the first — so a caller trying to delete/replace several blocked
// slots at once sees the whole picture in one error instead of fixing them one at a time.
function assertSlotsHaveNoAssignedStudents(slots) {
    const blocked = slots.filter((slot) => slot.assignedCount > 0);
    if (blocked.length === 0) {
        return;
    }

    const names = blocked
        .map((slot) => `${slot.type} group ${slot.groupNumber} (${slot.assignedCount} assigned)`)
        .join("; ");

    throw validationError(`These sessions have assigned students, so they can't be removed: ${names}.`);
}

// Req 27: a published offering cannot be unpublished while a schedule that depends on it
// is active or processed. Same "throw naming every blocker, not just the first" shape as
// assertSlotsHaveNoAssignedStudents above — this one queries StudentSchedule instead of
// filtering an already-loaded array, since schedules live in a different collection.
async function assertNoBlockingSchedules(offeringId) {
    const blockingSchedules = await StudentSchedule.find({
        "entries.offering": offeringId,
        status: { $in: ["processed", "ready_for_student_review"] },
    }).select("student status");

    if (blockingSchedules.length === 0) {
        return;
    }

    throw validationError(
        `This course can't be unpublished while ${blockingSchedules.length} student ${blockingSchedules.length === 1 ? "schedule uses" : "schedules use"} it.`
    );
}

export async function createCourseOffering(req, res, next) {
    try {
        const rawBody = req.body ?? {};

        // 1. Required top-level identifiers present.
        if (typeof rawBody.courseId !== "string" || !rawBody.courseId.trim()) {
            throw validationError("courseId is required.");
        }

        if (typeof rawBody.academicTermId !== "string" || !rawBody.academicTermId.trim()) {
            throw validationError("academicTermId is required.");
        }

        // 2. Course lookup (mock today, real Course.findById after 2A merges — see courseLookup.js).
        const course = await findCourseById(rawBody.courseId.trim());
        if (!course) {
            throw notFoundError("Course not found.");
        }

        // 3. Academic term must exist. Same CastError guard as findCourseById in courseLookup.js:
        // a malformed id must resolve to null (→ 404 below), not throw past this check.
        const academicTermId = rawBody.academicTermId.trim();
        const academicTerm = mongoose.isValidObjectId(academicTermId)
            ? await AcademicTerm.findById(academicTermId)
            : null;
        if (!academicTerm) {
            throw notFoundError("Academic term not found.");
        }

        // 4. The course's offeringSeason must allow the term's season ("Any" always allows it).
        if (course.offeringSeason !== "Any" && course.offeringSeason !== academicTerm.season) {
            throw validationError(
                `${course.canonicalCode} is only offered in ${course.offeringSeason}, not ${academicTerm.season}.`
            );
        }

        // 5. Eligible major/semester groups — parsed here (rather than later) because the
        // majorScope check right after it needs the shape-validated list.
        const eligibleGroups = parseEligibleGroups(rawBody.eligibleGroups);

        // 6. Resolved 2026-10-03 by 2A: eligibleGroups must match the course's majorScope.
        assertEligibleGroupsMatchMajorScope(course, eligibleGroups);

        // 7. Instructors, if provided, must all exist as real User documents with a staff role.
        let instructorIds = [];
        if (rawBody.instructorIds !== undefined) {
            if (!Array.isArray(rawBody.instructorIds)) {
                throw validationError("instructorIds must be an array.");
            }

            instructorIds = rawBody.instructorIds;

            instructorIds.forEach((instructorId, index) => {
                if (!mongoose.isValidObjectId(instructorId)) {
                    throw validationError(`instructorIds[${index}] is not a valid id.`);
                }
            });

            const instructors = await User.find({ _id: { $in: instructorIds } });

            if (instructors.length !== instructorIds.length) {
                throw validationError("One or more instructorIds do not match an existing user.");
            }

            const staffRoles = ["advisor", "coordinator", "administrator"];
            const nonStaff = instructors.find((user) => !staffRoles.includes(user.role));
            if (nonStaff) {
                throw validationError(`User ${nonStaff._id} is not an advisor, coordinator, or administrator.`);
            }
        }

        // 8. Slots: shape-validate each one, then check for internal clashes, then check
        // for clashes against slots already saved on other offerings in this term.
        const slots = parseSlots(rawBody.slots);
        assertGroupsShareCapacity(slots);
        assertNoInternalClashes(slots);
        await assertNoCrossOfferingClashes(slots, academicTerm._id, instructorIds);

        // 9. Create. The {course, academicTerm} unique index catches duplicate offerings.
        const offering = await CourseOffering.create({
            course: course._id,
            academicTerm: academicTerm._id,
            instructors: instructorIds,
            eligibleGroups,
            slots,
            createdBy: req.user?._id ?? null,
        });

        return res.status(201).json({
            message: "Course offering created successfully.",
            offering,
        });
    } catch (error) {
        if (error?.code === 11000) {
            const duplicateError = new Error("A course offering for this course and academic term already exists.");
            duplicateError.statusCode = 409;
            return next(duplicateError);
        }

        return next(error);
    }
}

// Req 23: list course offerings for an academic term.
export async function listCourseOfferings(req, res, next) {
    try {
        const { academicTermId } = req.query;

        if (typeof academicTermId !== "string" || !academicTermId.trim()) {
            throw validationError("academicTermId query parameter is required.");
        }

        const trimmedAcademicTermId = academicTermId.trim();
        const academicTerm = mongoose.isValidObjectId(trimmedAcademicTermId)
            ? await AcademicTerm.findById(trimmedAcademicTermId)
            : null;
        if (!academicTerm) {
            throw notFoundError("Academic term not found.");
        }

        // Course is live now (see courseLookup.js / docs/architecture.md), so it can be
        // populate()'d directly like instructors always could — no more manual per-offering lookup.
        const offerings = await CourseOffering.find({ academicTerm: academicTerm._id })
            .populate("course")
            .populate("instructors")
            .sort({ createdAt: -1 });

        return res.json({ offerings });
    } catch (error) {
        return next(error);
    }
}

// Req 23: view one course offering's full details, including all of its slots.
export async function getCourseOffering(req, res, next) {
    try {
        const { id } = req.params;

        if (!id) {
            throw validationError("Offering id is required.");
        }

        const offering = mongoose.isValidObjectId(id)
            ? await CourseOffering.findById(id).populate("course").populate("instructors").populate("academicTerm")
            : null;
        if (!offering) {
            throw notFoundError("Course offering not found.");
        }

        return res.json({ offering });
    } catch (error) {
        return next(error);
    }
}

// Req 25: update a course offering or one of its slots.
// Fields that can be updated: academicTermId, instructorIds, eligibleGroups, slots.
// `course` is intentionally not updatable here — reassigning an offering to a
// different course isn't part of Req 25's scope.
export async function updateCourseOffering(req, res, next) {
    try {
        const { id } = req.params;
        if (!id) {
            throw validationError("Offering id is required.");
        }

        const offering = mongoose.isValidObjectId(id) ? await CourseOffering.findById(id) : null;
        if (!offering) {
            throw notFoundError("Course offering not found.");
        }

        const rawBody = req.body ?? {};
        const isUpdatingTerm = rawBody.academicTermId !== undefined;
        const isUpdatingInstructors = rawBody.instructorIds !== undefined;
        const isUpdatingEligibleGroups = rawBody.eligibleGroups !== undefined;
        const isUpdatingSlots = rawBody.slots !== undefined;

        if (!isUpdatingTerm && !isUpdatingInstructors && !isUpdatingEligibleGroups && !isUpdatingSlots) {
            return res.json({ message: "No course offering fields were provided for update.", offering });
        }

        // The course itself never changes here, but both the term-season check and the
        // majorScope check need it, so fetch it once up front if either is in play.
        let course = null;
        if (isUpdatingTerm || isUpdatingEligibleGroups) {
            course = await findCourseById(offering.course.toString());
            if (!course) {
                throw notFoundError("Course not found.");
            }
        }

        // 1. Academic term: must exist, and the course must still be offered in its season.
        let newAcademicTerm = null;
        if (isUpdatingTerm) {
            if (typeof rawBody.academicTermId !== "string" || !rawBody.academicTermId.trim()) {
                throw validationError("academicTermId must be a non-empty string.");
            }

            const newAcademicTermId = rawBody.academicTermId.trim();
            newAcademicTerm = mongoose.isValidObjectId(newAcademicTermId)
                ? await AcademicTerm.findById(newAcademicTermId)
                : null;
            if (!newAcademicTerm) {
                throw notFoundError("Academic term not found.");
            }

            if (course.offeringSeason !== "Any" && course.offeringSeason !== newAcademicTerm.season) {
                throw validationError(
                    `${course.canonicalCode} is only offered in ${course.offeringSeason}, not ${newAcademicTerm.season}.`
                );
            }
        }

        // 2. Eligible groups: shape-validate, then re-run the same majorScope rule as create.
        let newEligibleGroups = null;
        if (isUpdatingEligibleGroups) {
            newEligibleGroups = parseEligibleGroups(rawBody.eligibleGroups);
            assertEligibleGroupsMatchMajorScope(course, newEligibleGroups);
        }

        // 3. Instructors: same existence + staff-role check as create.
        let newInstructorIds = null;
        if (isUpdatingInstructors) {
            if (!Array.isArray(rawBody.instructorIds)) {
                throw validationError("instructorIds must be an array.");
            }

            newInstructorIds = rawBody.instructorIds;

            newInstructorIds.forEach((instructorId, index) => {
                if (!mongoose.isValidObjectId(instructorId)) {
                    throw validationError(`instructorIds[${index}] is not a valid id.`);
                }
            });

            const instructors = await User.find({ _id: { $in: newInstructorIds } });

            if (instructors.length !== newInstructorIds.length) {
                throw validationError("One or more instructorIds do not match an existing user.");
            }

            const staffRoles = ["advisor", "coordinator", "administrator"];
            const nonStaff = instructors.find((user) => !staffRoles.includes(user.role));
            if (nonStaff) {
                throw validationError(`User ${nonStaff._id} is not an advisor, coordinator, or administrator.`);
            }
        }

        // 4. Slots: shape-validate, check for clashes among the NEW set (both within this
        // offering and against slots already saved on other offerings in this term), then
        // make sure no slot's maxCapacity drops below its current assignedCount, and that
        // no slot with assigned students is silently dropped from the array.
        let finalSlots = null;
        if (isUpdatingSlots) {
            const newSlots = parseSlots(rawBody.slots, { allowId: true });
            assertGroupsShareCapacity(newSlots);
            assertNoInternalClashes(newSlots);

            const targetAcademicTermId = isUpdatingTerm ? newAcademicTerm._id : offering.academicTerm;
            const targetInstructorIds = isUpdatingInstructors ? newInstructorIds : offering.instructors;
            await assertNoCrossOfferingClashes(newSlots, targetAcademicTermId, targetInstructorIds, offering._id);

            const existingSlotsById = new Map(offering.slots.map((slot) => [slot._id.toString(), slot]));
            const matchedExistingIds = new Set();

            finalSlots = newSlots.map((newSlot, index) => {
                const label = `slots[${index}]`;

                if (newSlot._id === undefined) {
                    // A genuinely new slot — no prior assignments to protect.
                    const { _id, ...slotWithoutId } = newSlot;
                    return slotWithoutId;
                }

                const existingSlot = existingSlotsById.get(newSlot._id);
                if (!existingSlot) {
                    throw validationError(`${label}._id does not match an existing slot on this offering.`);
                }

                matchedExistingIds.add(newSlot._id);

                // Entries point at a group through this slot, so a slot holding seats keeps its group.
                if (existingSlot.assignedCount > 0
                    && (newSlot.type !== existingSlot.type || newSlot.groupNumber !== existingSlot.groupNumber)) {
                    throw validationError(
                        `${existingSlot.type} group ${existingSlot.groupNumber} has ${existingSlot.assignedCount} assigned ${existingSlot.assignedCount === 1 ? "student" : "students"}, so its type and group number can't change.`
                    );
                }

                if (newSlot.maxCapacity < existingSlot.assignedCount) {
                    throw validationError(
                        `The capacity of ${newSlot.type} group ${newSlot.groupNumber} can't be below its ${existingSlot.assignedCount} assigned students.`
                    );
                }

                // assignedCount is system-calculated, never client-set — carry it over as-is.
                return { ...newSlot, assignedCount: existingSlot.assignedCount };
            });

            // Any existing slot left unmatched is being dropped by this update. That's only
            // safe if nobody is assigned to it — the same rule Req 26's delete routes enforce,
            // via the same shared helper, just reached through an update instead of a delete.
            const droppedSlots = offering.slots.filter(
                (existingSlot) => !matchedExistingIds.has(existingSlot._id.toString())
            );
            assertSlotsHaveNoAssignedStudents(droppedSlots);
        }

        if (isUpdatingTerm) {
            offering.academicTerm = newAcademicTerm._id;
        }
        if (isUpdatingEligibleGroups) {
            offering.eligibleGroups = newEligibleGroups;
        }
        if (isUpdatingInstructors) {
            offering.instructors = newInstructorIds;
        }
        if (isUpdatingSlots) {
            offering.slots = finalSlots;
        }

        await offering.save();

        return res.json({
            message: "Course offering updated successfully.",
            offering,
        });
    } catch (error) {
        if (error?.code === 11000) {
            const duplicateError = new Error("A course offering for this course and academic term already exists.");
            duplicateError.statusCode = 409;
            return next(duplicateError);
        }

        return next(error);
    }
}

// Req 26: delete an entire course offering. Blocked if ANY of its slots have assigned students.
export async function deleteCourseOffering(req, res, next) {
    try {
        const { id } = req.params;
        if (!id) {
            throw validationError("Offering id is required.");
        }

        const offering = mongoose.isValidObjectId(id) ? await CourseOffering.findById(id) : null;
        if (!offering) {
            throw notFoundError("Course offering not found.");
        }

        // Reuses the exact same check updateCourseOffering uses to block silent slot removal.
        assertSlotsHaveNoAssignedStudents(offering.slots);

        await offering.deleteOne();

        return res.status(204).send();
    } catch (error) {
        return next(error);
    }
}

// Req 26: delete one slot from within an offering, leaving the offering itself intact.
// Blocked if that one slot has assigned students, or if it's the offering's last remaining slot.
export async function deleteCourseOfferingSlot(req, res, next) {
    try {
        const { id, slotId } = req.params;
        if (!id) {
            throw validationError("Offering id is required.");
        }
        if (!slotId) {
            throw validationError("Slot id is required.");
        }

        const offering = mongoose.isValidObjectId(id) ? await CourseOffering.findById(id) : null;
        if (!offering) {
            throw notFoundError("Course offering not found.");
        }

        const slot = offering.slots.id(slotId);
        if (!slot) {
            throw notFoundError("Slot not found on this offering.");
        }

        // Reuses the exact same check updateCourseOffering and deleteCourseOffering use.
        assertSlotsHaveNoAssignedStudents([slot]);

        // The schema requires at least one slot (see CourseOffering.js) — removing the last
        // one would fail validation anyway, but this gives a clearer, on-topic 400 instead
        // of a generic schema-validation error surfacing as a 500.
        if (offering.slots.length === 1) {
            throw validationError(
                "Cannot delete the only remaining slot on this offering. Delete the whole offering instead."
            );
        }

        offering.slots.pull(slotId);
        await offering.save();

        return res.status(200).json({
            message: "Slot deleted successfully.",
            offering,
        });
    } catch (error) {
        return next(error);
    }
}

// Req 27: publish a course offering. Only published offerings appear during schedule
// creation, graduation planning, or slot-change requests.
export async function publishCourseOffering(req, res, next) {
    try {
        const { id } = req.params;
        if (!id) {
            throw validationError("Offering id is required.");
        }

        const offering = mongoose.isValidObjectId(id) ? await CourseOffering.findById(id) : null;
        if (!offering) {
            throw notFoundError("Course offering not found.");
        }

        offering.isPublished = true;
        offering.publishedAt = new Date();
        offering.publishedBy = req.user?._id ?? null;

        await offering.save();

        return res.json({
            message: "Course offering published successfully.",
            offering,
        });
    } catch (error) {
        return next(error);
    }
}

// Req 27: unpublish a course offering.
export async function unpublishCourseOffering(req, res, next) {
    try {
        const { id } = req.params;
        if (!id) {
            throw validationError("Offering id is required.");
        }

        const offering = mongoose.isValidObjectId(id) ? await CourseOffering.findById(id) : null;
        if (!offering) {
            throw notFoundError("Course offering not found.");
        }

        // Req 27: unpublishing "is blocked when it would invalidate an active or processed
        // schedule." StudentSchedule now exists (Req 30), so enforce it.
        await assertNoBlockingSchedules(offering._id);

        offering.isPublished = false;
        offering.publishedAt = null;
        offering.publishedBy = null;

        await offering.save();

        return res.json({
            message: "Course offering unpublished successfully.",
            offering,
        });
    } catch (error) {
        return next(error);
    }
}

function termLabel(term) {
    return `${term.season} ${term.academicYear}`;
}

async function findTermForCopy(rawId, missingMessage, notFoundMessage) {
    if (typeof rawId !== "string" || !mongoose.isValidObjectId(rawId.trim())) {
        throw validationError(missingMessage);
    }

    const term = await AcademicTerm.findById(rawId.trim());
    if (!term) {
        throw notFoundError(notFoundMessage);
    }
    return term;
}

// Why a published source offering can't be copied into targetTerm, or null when it can.
function copySkipReason(offering, targetTerm, takenCourseIds) {
    const course = offering.course;
    if (!course) {
        return "This course no longer exists.";
    }
    if (!course.isActive) {
        return "This course is no longer active.";
    }
    if (course.offeringSeason !== "Any" && course.offeringSeason !== targetTerm.season) {
        return `Only offered in ${course.offeringSeason}.`;
    }
    if (takenCourseIds.has(course._id.toString())) {
        return `Already offered in ${termLabel(targetTerm)}.`;
    }
    try {
        assertEligibleGroupsMatchMajorScope(course, offering.eligibleGroups);
    } catch {
        return "Its eligible groups no longer match the course's major.";
    }
    return null;
}

// Req 24: copy a previous term's published offerings into a later term as unpublished
// drafts. Students, counts, schedules, requests and publication are never copied:
// each copy gets new slots with assignedCount 0. Existing offerings in the target are
// skipped, never overwritten. Clashes are reported rather than blocking, because the
// copies stay unpublished until an administrator reviews them. Each copy is saved on
// its own, so a run that fails partway can simply be repeated.
export async function copyCourseOfferings(req, res, next) {
    try {
        const { sourceTermId, targetTermId } = req.body ?? {};

        const sourceTerm = await findTermForCopy(sourceTermId, "Choose the term to copy from.", "The term to copy from wasn't found.");
        const targetTerm = await findTermForCopy(targetTermId, "Choose the term to copy into.", "The term to copy into wasn't found.");

        if (sourceTerm._id.equals(targetTerm._id)) {
            throw validationError("Choose two different terms.");
        }

        if (sourceTerm.termStartDate >= targetTerm.termStartDate) {
            throw validationError(`You can only copy from a term that starts before ${termLabel(targetTerm)}.`);
        }

        const sourceOfferings = await CourseOffering.find({ academicTerm: sourceTerm._id, isPublished: true })
            .populate("course")
            .populate("instructors", "fullName role isActive");
        sourceOfferings.sort((a, b) => (a.course?.canonicalCode ?? "").localeCompare(b.course?.canonicalCode ?? ""));

        const targetOfferings = await CourseOffering.find({ academicTerm: targetTerm._id })
            .select("course instructors slots")
            .populate("course", "canonicalCode");
        const takenCourseIds = new Set(targetOfferings.map((offering) => offering.course?._id.toString()));

        const copied = [];
        const skipped = [];
        const staffRoles = ["advisor", "coordinator", "administrator"];

        for (const source of sourceOfferings) {
            const course = source.course;
            const label = { courseCode: course?.canonicalCode ?? "Unknown course", title: course?.title ?? "" };

            const reason = copySkipReason(source, targetTerm, takenCourseIds);
            if (reason) {
                skipped.push({ ...label, reason });
                continue;
            }

            const keptInstructors = source.instructors.filter((user) => user.isActive && staffRoles.includes(user.role));
            const removedInstructors = source.instructors
                .filter((user) => !keptInstructors.includes(user))
                .map((user) => user.fullName);
            const instructorIds = keptInstructors.map((user) => user._id);

            const slots = source.slots.map((slot) => ({
                type: slot.type,
                groupNumber: slot.groupNumber,
                day: slot.day,
                startTime: slot.startTime,
                endTime: slot.endTime,
                room: slot.room,
                maxCapacity: slot.maxCapacity,
                isBiweekly: slot.isBiweekly,
            }));

            const conflicts = findCrossOfferingClashes(slots, instructorIds, targetOfferings);

            let offering;
            try {
                offering = await CourseOffering.create({
                    course: course._id,
                    academicTerm: targetTerm._id,
                    instructors: instructorIds,
                    eligibleGroups: source.eligibleGroups.map(({ major, semester }) => ({ major, semester })),
                    slots,
                    createdBy: req.user?._id ?? null,
                });
            } catch (error) {
                // Another copy or edit created this course's offering since we looked.
                if (error?.code === 11000) {
                    skipped.push({ ...label, reason: `Already offered in ${termLabel(targetTerm)}.` });
                    continue;
                }
                throw error;
            }

            takenCourseIds.add(course._id.toString());
            offering.course = course;
            targetOfferings.push(offering);
            copied.push({ offeringId: offering._id, ...label, conflicts, removedInstructors });
        }

        let message;
        if (sourceOfferings.length === 0) {
            message = `${termLabel(sourceTerm)} has no published offerings to copy.`;
        } else if (copied.length === 0) {
            message = `Nothing was copied into ${termLabel(targetTerm)}.`;
        } else {
            const count = `${copied.length} ${copied.length === 1 ? "offering" : "offerings"}`;
            message = `Copied ${count} into ${termLabel(targetTerm)} as unpublished drafts. Review and publish them before scheduling can use them.`;
        }

        return res.json({ message, copied, skipped });
    } catch (error) {
        return next(error);
    }
}
