# Schema Agreement — Course (2A ↔ 2B)

## Status: live (2026-10-03)

2A's real `server/src/models/Course.js` is merged into `main` and 2B's
offerings code now queries it directly — no mock involved anywhere.

`server/src/services/courseLookup.js` is still the one file offerings code
goes through to look up a course by id (kept as the single seam, in case the
lookup strategy ever needs to change again), but its `findCourseById` now
calls `Course.findById(id)` for real. `server/src/mocks/mockCourses.js` has
been deleted — it's no longer referenced anywhere in the codebase.

Everywhere a course is needed for display (list/get one offering), the code
now uses Mongoose's `.populate("course")` instead of a manual lookup —
that manual-attach step only ever existed because `populate()` can't follow
a reference into a model that wasn't real yet.

Real field names in use throughout `offerings.controller.js`:
`codePrefix`, `codeNumber`, `canonicalCode`, `title`, `courseType`,
`faculty`, `majorScope`, `recommendedSemester`, `offeringSeason` (singular —
one of `"Winter"`/`"Spring"`/`"Summer"`/`"Any"`), `lectureHours`,
`tutorialHours`, `labHours`, `creditHours`, `prerequisites`, `isActive`.
Offerings code only actually reads `canonicalCode`, `offeringSeason`,
`majorScope`, and `_id` — the rest exist on the model but aren't touched by
offering logic.

## Resolved: `majorScope` vs. offering `eligibleGroups` (2026-10-03)

2A confirmed — Answer A: an offering's `eligibleGroups` must match the
course's `majorScope`.

- `majorScope: "CS"` → every `eligibleGroups[].major` must be `"CS"`.
- `majorScope: "DMET"` → every `eligibleGroups[].major` must be `"DMET"`.
- `majorScope: "BOTH"` → `eligibleGroups` may freely mix `"CS"` and `"DMET"`.

Enforced in `offerings.controller.js` via `assertEligibleGroupsMatchMajorScope`,
called from both `createCourseOffering` and `updateCourseOffering` whenever
`eligibleGroups` is being set.

## Edge case found at swap time: malformed course ids

The mock's lookup (`mockCourses.find(...)`) silently returned `null` for any
string that didn't match, including garbage input. `Course.findById(id)`
does not — Mongoose throws a `CastError` for an id that isn't validly
formatted (as opposed to one that's well-formed but doesn't exist, which
still correctly resolves to `null`). Fixed in `courseLookup.js` with a
`mongoose.isValidObjectId(id)` guard before calling `findById`, so a
malformed id continues to resolve to `null` → the existing 404 path in
`offerings.controller.js`, instead of throwing an uncaught `CastError` that
would otherwise surface as a 500.

**Follow-up done (2026-10-03):** the same gap existed wherever offerings
code called `AcademicTerm.findById`, `CourseOffering.findById`, or
`User.find({_id: {$in: ...}})` with client-supplied ids. All three are now
guarded with `mongoose.isValidObjectId(...)` the same way, directly in
`offerings.controller.js` (no shared helper needed for the single-id cases
since they're plain `findById` calls, not behind their own service file the
way `Course` is). The `User.find({_id: {$in: instructorIds}})` array case
validates every id in the array up front and throws a 400 naming the exact
bad entry (`instructorIds[i] is not a valid id.`), rather than silently
filtering it out and letting the existing "doesn't match an existing user"
check catch it — chosen because the file's other validation messages are
already this specific (see the slot/eligibleGroups messages), and a
malformed id is a different problem from "that id doesn't exist," worth a
distinct message.

## Resolved: unpublishing checks for active/processed schedules (Req 27)

**No longer a gap.** `StudentSchedule` now exists (built by Dev 3B for Req
30, merged into this branch), so the guard the earlier `TODO` was waiting
on is implemented.

**What counts as blocking:** any `StudentSchedule` document whose
`entries[].offering` references this offering, with `status` equal to
`"processed"` or `"ready_for_student_review"`. A `"draft"` schedule does
not block — nothing is live for the student yet. These are
`StudentSchedule`'s own three status values (`server/src/models/StudentSchedule.js`);
`"ready_for_student_review"` blocks alongside `"processed"` because an
advising student can already see that schedule at that point, even though
it isn't final yet.

**Where it lives:** `assertNoBlockingSchedules(offeringId)` in
`offerings.controller.js`, next to the file's other shared guard helpers
(`assertSlotsHaveNoAssignedStudents`, etc.). It queries `StudentSchedule`
for the two blocking statuses on the given offering id and, if any match,
throws a single 400 naming every blocking schedule individually (schedule
id, student id, status) — the same "name every blocker, not just the
first/a count" convention `assertSlotsHaveNoAssignedStudents` already uses
for Req 25/26. `unpublishCourseOffering` calls it once, before writing
`isPublished = false`.

**History:** originally landed as an inline check (a `StudentSchedule.find`
+ a count-only error message) by whoever merged 3B's scheduling work into
this branch, since it unblocked trivially once `StudentSchedule` existed.
Refactored into the named helper above and the message style aligned with
the rest of the file's guards — functionally identical, just now consistent
with 2B's own conventions.

The cross-offering clash-detection limitation (`assertNoInternalClashes`
only checks within one offering, Reqs 22/25) is unrelated and still open —
not resolved by this change.
