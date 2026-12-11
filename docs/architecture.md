# Architecture and integration contracts

### Persistent evaluation environment (2026-11-27)

The approved evaluation roster is now exactly **15 advising + 10 normal students**, with
five advisors, a coordinator and an administrator (32 accounts). `evaluation-compact.js`
projects shared fixture templates onto this roster, combining independent term histories
and remapping dependent records/seat counts. Original advising login names are retained;
academic profiles match their documented cases. Fresh preparation checks enforce the
exact counts; normal inspection permits additional accounts created live by an evaluator.
Three students start without schedules/requests, and a bachelor-eligible student has an
empty draft. The compact regression exercises create/revise/resubmit paths on those same
students. `evaluation:compact` migrates the earlier oversized local fixture once, taking
a private EJSON backup first. Request quotes are resubmitted through real APIs after
identity changes; stale quote fingerprints are not carried into approvable requests.
This supersedes the earlier independent-account-per-decision approach.

`src/seed/evaluation.js` owns the isolated local `university_evaluation` replica set
on port 27028 and ignored `.evaluation/` storage. A local ownership marker/runner lock,
fixed database name and loopback target checks bound resets to this environment.
`prepare` refuses existing users; only explicit `reset` drops this database. `start`
loads persisted IDs and a stable JWT secret without calling `reseedOverrides()`.
`check` creates a separate disposable `university_evaluation_check` replica set.
The shared seed chain is retained; `evaluation-fixtures.js` adds independent cases,
current/historical offerings, reconciles seats, validates references and exercises real
request APIs. Seeded history is explicitly distinguished from live provider evidence.

In evaluation mode the shared mailer maps login recipients through ignored
`.evaluation/mail-routing.json` (`allowedRecipients` plus explicit `routes`). Unmapped,
malformed or non-allowlisted destinations fail before SMTP; real destinations are never
added to user models/API/UI. `MAIL_FROM` overrides per-user sender addresses so SMTP uses
an authorized identity; the existing body identifies the initiating staff member. SMTP
timeouts, optional required TLS, transport verification and rejected-recipient handling
are explicit. Evaluation has no Ethereal fallback. Seeding/checks use JSON capture with
provider credentials blanked. Ordinary non-evaluation behavior is retained. Automatic
evaluation reminder scans require `EVALUATION_REMINDERS=true`. See README for commands,
account/scenario references and deferred real-inbox acceptance.

Reviewed against selected current source on 2026-11-03. Source models/controllers define exact current fields and behavior; this document preserves integration constraints and decisions. This review is not runtime verification. Historical evidence is in [verification.md](verification.md).

## Structure

- React/Vite SPA in `client/`; routes in `client/src/App.jsx`, authentication in `client/src/auth/`, shared API client in `client/src/api/axiosClient.js`.
- Express ESM API in `server/src/`; `app.js` mounts routes, controllers implement operations, models define persistence, services/utilities contain shared behavior.
- MongoDB connection uses `MONGO_URI`; never hard-code a developer database into utilities.
- Frontend foundations: `styles/tokens.css`, `base.css`, `motion.css`, `components/Layout.jsx`, `Sidebar.jsx`, `navigation.js`, `GucCalendar.jsx`, and the shared controls in `components/ui/`. Rules and usage are in [design/README.md](../design/README.md).
- Client routing contract: `ProtectedRoute` renders a no-access page in place for a wrong role, and the catch-all route renders a not-found page, so the address is kept. Signed-out visitors go to `/login`. These are conveniences; authorization remains on the backend. Consolidated routes must redirect their old addresses.
- Student records: `/staff/students` (coordinator, administrator) and `/advisor/students` (advisor) share `pages/students/`. Each has `/:studentId` plus `/schedule`, `/history` and `/preferences` sections. `getStudentArea` in `studentsShared.js` picks `/api/students` or `/api/advising-students`. The old `/staff/student-preferences`, `/staff/student-schedules` and `/staff/academic-history` addresses redirect there by role. The advising draft editor is a separate page at `/advisor/students/:studentId/schedule/drafts/:scheduleId` (advisor) and `/staff/students/:studentId/schedule/drafts/:scheduleId` (coordinator only), in `pages/advisingDrafts/`.

## Identity and academic decisions

- One `users` collection with Mongoose discriminators provides global email uniqueness and role-specific validation without separate login queries.
- `studentType` is a student attribute, not a stored role. Authorization uses derived `permissionRole`: normal_student, advising_student, advisor, coordinator, administrator.
- Accounts are pre-existing; there is no sign-up. Deactivation preserves academic/audit history.
- JWT payload includes `sub` and `tv`. Incrementing tokenVersion revokes previously issued tokens; logout affects all sessions.
- Academic standing is stored for filtering and derived from GPA. Higher GPA values are worse; probation starts at 3.70. Use Student save/create or findOneAndUpdate hooks for GPA changes, not updateOne/updateMany, bulkWrite, or base-User updates.
- Advisor reassignment preserves history in the student record.
- Team defaults include protecting the last active administrator, preventing self-deactivation, and blocking advisor removal while students remain assigned. These are implementation decisions, not independent proof of specification wording.

## Course and offering contract (formerly schema-agreement.md)

- The actual Course model is queried through `services/courseLookup.js` where used; old mock course data is obsolete.
- Course identifiers include codePrefix, codeNumber and canonicalCode. Use normalizeCourseCode rather than inventing alternate normalization.
- Courses include majorScope, recommendedSemester, offeringSeason, hour fields, derived creditHours and prerequisites. Read Course.js for exact validation and enums.
- creditHours is derived from lecture/tutorial/lab hours. This interpretation of curriculum Total Hours is a team assumption. English/German single hour figures are represented as lectureHours.
- `xxxx` elective/seminar placeholders are degree-plan slots, not real catalogue codes. DMET 502 uses per-major semester overrides.
- eligibleGroups.major must agree with Course.majorScope unless scope is BOTH. This was agreed between 2A and 2B.
- Offering slots are embedded documents owned by an offering. Their IDs, not group numbers, are schedule references.
- remainingCapacity is derived from maxCapacity minus assignedCount. Clients must not supply authoritative assigned counts.
- Replacing a slots array is not an individual-slot patch. Preserve existing occupied slot IDs and enforce removal/capacity guards.
- Processed and ready_for_student_review schedules block unpublishing a referenced offering. Draft schedules do not trigger that specific guard.
- Cross-offering clash checks now exist for overlapping times on the same day and term with the same room or shared instructors. Test coverage must be refreshed; older failure reports are historical.
- Validate IDs before querying to avoid malformed IDs becoming server errors. Use existing error/status conventions.
- Catalogue CSV import validates rows and prerequisites and uses transactions for all-or-nothing writes. Deployment must support MongoDB transactions.
- `GET /api/advisors` returns `assignedStudentCount` for each advisor.
- `PUT /api/overrides/:id/resolve` returns 409 once a request has been decided: decisions are final.
- A course cannot be deleted while a course offering uses it (409), as well as while it is a prerequisite of another course.

### Current terms for dashboards (2026-11-25)

`GET /api/terms/current`, any signed-in user, returns `{ runningTerm, advisingTerm, swapTerm }`: the term running now, and the terms whose advising and swap deadlines come next. Each is null when none qualifies. Only the name, term and teaching dates and the two deadlines are returned. The other `/api/terms` routes stay administrator-only. It is display data: deadline rules are still enforced by each write route.

### Copying offerings into a later term (Req 24)

`POST /api/offerings/copy`, administrators only, body `{ sourceTermId, targetTermId }`. It returns 200 `{ message, copied: [{ offeringId, courseCode, title, conflicts: [string], removedInstructors: [string] }], skipped: [{ courseCode, title, reason }] }`, also when nothing was copied. Errors: 400 for a missing or malformed term ID, the same term twice, or a source that doesn't start (`termStartDate`) before the target; 404 for an unknown term.

- Only **published** offerings in the source are copied. Each copy is a new unpublished `CourseOffering` with `createdBy` set to the administrator. It carries the course, eligible groups and each slot's type, group number, day, times, room, maximum capacity and biweekly flag. Slots get new IDs and `assignedCount: 0`, so remaining capacity equals maximum capacity. Students, counts, schedules, requests, publication and history are never copied.
- Skipped with a reason: an inactive course, a course whose `offeringSeason` excludes the target season, eligible groups that no longer match the course's `majorScope`, and a course already offered in the target term. Existing target offerings are never overwritten; the `{course, academicTerm}` unique index settles two copies running at once.
- Deactivated or non-staff instructors are left off and named in `removedInstructors`.
- Room and shared-instructor clashes against the target term, including copies made earlier in the same run, are listed in `conflicts` and don't stop the copy. The normal clash check still applies when the copy is edited.
- Each offering is saved separately, without a transaction. A run that fails partway can be repeated: it skips what was already copied.

## Scheduling contract (consolidated team agreement)

# Schema Agreement - ScheduleGroup (3B → 3A)

Dev 3B has created the models below so Dev 3A can build Reqs 28/29 (create/update
standard schedule templates) against the same shape that Reqs 30–34 consume.

Files: `server/src/models/ScheduleGroup.js`, `server/src/models/StudentSchedule.js`,
helpers in `server/src/utils/schedule.js`.

### Session groups that meet more than once a week (D02, 2026-11-27)

Two hours of a type are one weekly session, so 4 lecture hours are two lectures a week. The entry shape `{ offering, lectureSlot, tutorialSlot, labSlot }` is unchanged; a **group** is every embedded slot on an offering that shares `type` and `groupNumber`, and each of those slots is one **meeting**. Helpers are in `utils/schedule.js`.

- **Representative:** the meeting with the lowest `_id` (the first created, so reordering slots never changes it). Entries store it, and it alone holds the group's `assignedCount` and `maxCapacity`: a student takes one seat per group, not per meeting. Writers (`applyCourseSessions`, schedule-group save, slot-change approval) accept any meeting's ID and store the representative.
- **Expansion:** `buildSessions` returns one session per meeting, each with `groupSlotId` (the representative). Calendars, clash checks (draft assignment, draft validation, schedule groups, slot-change alternatives) and exports therefore see every meeting.
- **How many meetings:** `requiredSessions(hours) = hours / 2`. A meeting counts 1 per 90-minute period it spans (a double period counts 2) and half if `isBiweekly`. Odd hours round up through a biweekly meeting: 3 hours are one weekly and one biweekly meeting, 1 hour is one biweekly meeting. Draft validation (Req 79) adds a blocking `missing_session` issue when an assigned group meets less often than the course's hours need.
- **Pickers:** the Req 75 sessions response lists one item per group: `slotId` is the representative, `day`/`startTime`/`endTime`/`room` are its first meeting in the week, `meetings: [{ slotId, day, startTime, endTime, room, isBiweekly }]` lists them all, and `isShort` is true when the group meets less often than the hours need. `sessionCounts` in eligible courses counts groups. Slot-change alternatives are one per other group, each with `meetings`, and clashes are checked against every meeting.
- **Offering editor (`POST`/`PUT /api/offerings`):** slots accept an optional boolean `isBiweekly`. Every meeting of a group must have the same `maxCapacity` (400). A slot holding seats keeps its `type` and `groupNumber` (400), because entries reach the group through it.

## ScheduleGroup (3A owns the create/update endpoints)

| Field | Type | Notes |
|---|---|---|
| `academicTerm` | ObjectId → AcademicTerm | required |
| `major` | `"CS"` / `"DMET"` / null | null for early semesters, must equal student's `major` |
| `semester` | Number 1–10 | must equal student's `currentSemester` |
| `groupNumber` | String | study group, e.g. `"1"` |
| `entries[]` | `{ offering, lectureSlot, tutorialSlot, labSlot }` | `offering` → CourseOffering; each slot field is the **embedded slot `_id`** from `offering.slots` (not the group number). At least one slot per entry; fields may be null. |
| `status` | `"draft"` / `"published"` | only `published` groups can be assigned or offered for swaps |
| `createdBy`, `updatedBy` | ObjectId → User | |

Unique index: `{ academicTerm, major, semester, groupNumber }`.

### Rules 3A should enforce when creating/updating
- Every `offering` must be **published** (Req 27) and belong to the group's `academicTerm`.
- Every slot id must exist in `offering.slots`, and its `type` must match the field
  (`lectureSlot` → `lecture`, etc.).
- The offering's `eligibleGroups` should include the group's major/semester.
- No time clashes between the chosen slots (use/extend a shared check in `utils/`).
- Updating a group that students are assigned to: reassigning their `assignedCount`
  is NOT automatic. Block it, or coordinate with 3B's assignment logic.

The create and update endpoints reject overlapping selected sessions with HTTP 400.
The validation compares every selected slot pair on the same day using their
`startTime` and `endTime`, and identifies both course codes and session types in
the error message.

## StudentSchedule (3B owns)
One per `{ student, academicTerm }`. `scheduleType`: `standard` | `advising`;
`status`: `draft` | `ready_for_student_review` | `processed`. Assigning a student to a
group (Req 30) copies the group's `entries`, sets `status: "processed"`, and updates
each slot's `assignedCount` (blocked when a slot is full). Advising drafts will add
`selectedCourses`; see "Advising draft schedules" below.

## 3B endpoints (all under `/api/schedules`)
| Req | Method + path | Roles |
|---|---|---|
| 30 | `PUT /students/:studentId/standard-group` body `{ scheduleGroupId }` | coordinator |
| 31 | `GET /me`, `GET /students/:studentId` (`?academicTermId=`) | students (own), advisors in the advising system (any advising student, as Req 31 states; not normal students), coordinator, administrator |
| 32 | `GET /me/courses` | normal / advising student |
| 33 | `GET /me/courses/:offeringId` | normal / advising student |
| 34 | `GET /me/swap-options` | normal student |

## 3A template-management endpoints

Coordinator-only routes are mounted separately under `/api/schedule-groups`, leaving
the Req 30 assignment route and `GET /api/schedules/groups` contract unchanged.

| Method + path | Purpose |
|---|---|
| `GET /options` | Return academic terms and, when `academicTermId` is provided, the published offerings in that term |
| `GET /` | List templates, each with `assignedCount`; optional `academicTermId`, `status`, `major` (`CS`, `DMET`, `none`), and `semester` filters |
| `GET /:id` | Read one template, with `assignedCount` and `assignedStudents` (`_id`, `fullName`, `studentId`, `isActive`) |
| `POST /` | Create a draft/published template from `{ academicTermId, major, semester, groupNumber, entries, status? }` |
| `PUT /:id` | Partially update template fields |
| `DELETE /:id` | Delete a draft with no assigned students; otherwise 409 |

`entries` use `{ offering, lectureSlot, tutorialSlot, labSlot }`; slot references are
embedded slot IDs. The API checks published offerings, term membership, exact
major/semester eligibility, slot existence/type, duplicate course selection, and
overlapping selected sessions. A published group must contain at least one offering.
Updates are rejected with 409 while any `StudentSchedule` is assigned to the group;
students must be reassigned before the template is changed.

## Req 27 follow-up
`unpublishCourseOffering` now blocks when any `processed` or `ready_for_student_review`
StudentSchedule references the offering.



## Advising draft schedules (Reqs 62, 70, 74, 75; Member 1)

Agreed on 2026-11-05. The API and screens are built and tested (see [verification.md](verification.md)). Members 3 (Reqs 76, 77, 80) and 8 (Req 73) build on this contract. Eligibility lives in `services/courseEligibility.js` for reuse by Req 79.

Routes under `/api/advising-schedules`, for coordinators and advisors in the advising system:

| Req | Method + path | Body | Success |
|---|---|---|---|
| 62 | `GET /students/:studentId/terms` | | 200 `{ terms: [{ _id, academicYear, season, advisingDeadline, isOpen, schedule: { _id, status } \| null }] }` |
| 62 | `POST /students/:studentId` | `{ academicTermId }` | 201 `{ message, schedule }` |
| 62, 74 | `GET /:scheduleId` | | 200 `{ schedule }` |
| 74 | `PUT /:scheduleId` | `{ selectedCourses: [offeringId], expectedUpdatedAt }` | 200 `{ message, schedule }` |
| 70 | `GET /:scheduleId/eligible-courses` | | 200 `{ courses: [{ offeringId, courseId, canonicalCode, title, creditHours, courseType, recommendedSemester, prerequisites, sessionCounts }] }` |
| 75 | `GET /:scheduleId/offerings/:offeringId/sessions` | | 200 `{ offering, lectures, tutorials, labs }`, one item per group (see Session groups above), each with `slotId`, `groupNumber`, `day`, `startTime`, `endTime`, `room`, `maxCapacity`, `remainingCapacity`, `isFull`, `isBiweekly`, `meetings`, `isShort` |

The draft view `schedule` has `_id`, `status`, `updatedAt`, `updatedBy`, `student`, `academicTerm`, `schedulingPreferences` (or null), `selectedCourses` (each with `available: false` when its offering was deleted), `sessions` (assigned sessions from `entries`), `creditHours: { selected, allowed, extra, remaining }`, `canEdit` and `editBlockedReason`. The Req 73 summary appears above the draft editor and updates selected and remaining totals while staff add or remove courses. `selected` sums the derived course credit hours for selected offerings and offerings with assigned sessions. `allowed` is the server-calculated Req 59 standard allowance, or null when the student data does not allow it to be calculated. `extra` sums hours from paid or deferred requests only; approval or settlement choice alone does not activate hours. `remaining` is `allowed + extra - selected`, or null when `allowed` is null. It can be negative while a draft exceeds its available hours; validation reports that separately.

Errors: 400 for invalid bodies or a course that may not be added (the message says why), 403 for other roles, 404 for unknown or malformed path IDs and for normal students on advisor routes, 409 for a second schedule in a term (with `scheduleId`), a deactivated student, the advising deadline, a non-draft schedule, a stale `expectedUpdatedAt`, removing a course that has assigned sessions, and an unpublished offering's sessions.

Saving: a course new to the draft must be published, in the draft's term, and eligible or a mandatory candidate. A course saved earlier stays even if it has since become invalid, for Req 79 to report. A mandatory course can't be removed (409). `expectedUpdatedAt` is matched atomically, so of two simultaneous saves one gets 409, and each save increments `__v`. Each selected course in the draft view carries `isMandatory`, `recommendedSemester` and `prerequisites`. Passed and mandatory courses come from `getMandatoryCourseDecisions` in `services/mandatoryCourses.js`, as of the draft's term.

- **Who:** coordinators, and any advisor in the advising system, may create and edit any advising student's draft, as Reqs 50, 53 and 62 state. The draft is not limited to the student's assigned advisor.
- **Deadline:** creating or editing a draft after the term's `advisingDeadline` returns 409, and the screen explains this before the user starts.
- **What a draft stores:** a new additive field `StudentSchedule.selectedCourses` (CourseOffering IDs, default `[]`) holds the courses chosen so far. Session choices stay in the existing `entries`, written by Member 3's slot assignment (Reqs 76, 77), which owns atomic seat reservation. Choosing a course for a draft does not reserve seats. The shared `scheduleEntrySchema` is unchanged, so schedule groups and existing schedules keep working.
- **Eligible other courses (Reqs 70, 71):** active, with a published offering in the selected term, open to the student's major (`BOTH` only when the major is undeclared), offered in the term's season or `Any`, not passed (latest transcript outcome), every prerequisite passed on a transcript, recommended semester for the student's major at or below `currentSemester`, and not already a mandatory candidate (Member 2, Req 63) or in the draft. Eligible electives use these same checks; course type alone does not make a course ineligible. The same eligibility function is used by Req 83 extra-hours requests, which may therefore request an otherwise eligible elective (repeated courses retain their separate rule).
- **Sessions (Req 75):** every session of the chosen offering, with derived remaining capacity. Full sessions are shown and labelled, not hidden.
- **Creation refused:** 409 when the student already has a schedule for that term (any status), 409 for a deactivated account, and 404 from advisor routes or 400 for coordinators when the student is a normal student.
- **Deleted offerings and sessions (Req 26):** deletion is guarded only by `assignedCount`, and a draft holds no seats, so an administrator can delete an offering or session a draft references. Drafts must tolerate this: a missing offering or session is reported as no longer offered and dropped on the next save, never a server error.

## Advising session assignment, changes and removal (Reqs 76, 77, 78; Member 3)

As of 2026-11-26, the draft editor automatically saves pending selectedCourses before sending
a session assignment and uses the returned updatedAt. The server still requires saved course
membership. These remain two requests: if assignment fails after the course save, the selected
courses stay saved, while the session transaction leaves seats unchanged. The editor retains
chosen groups for retry and serializes manual draft saves and session operations.

Reqs 76, 77 and 78 added 2026-11-11. Builds on the draft contract above; `controllers/advisingSessions.controller.js`, mounted in `routes/advisingSchedules.routes.js` with the same guard (coordinators and any advisor in the advising system). The seat-moving core is `applyCourseSessions` in `services/sessionAssignment.js`.

| Req | Method + path | Body | Success |
|---|---|---|---|
| 76, 77, 78 | `PUT /api/advising-schedules/:scheduleId/offerings/:offeringId/sessions` | `{ lectureSlot, tutorialSlot, labSlot, expectedUpdatedAt }`; each slot is an embedded slot ID, or `null`/absent for none | 200 `{ message, changed, changes, schedule }` (`schedule` is the draft view above) |

- **What the body means:** the course's whole session choice. Sessions newly chosen reserve a seat (Req 76); a type moved to another session releases the old seat and takes the new one in the same transaction (Req 77); unchanged types are left alone; a type set to `null` releases its seat (Req 78), and all-`null` removes the course's entry. A removal is refused like any other write when the draft is locked or stale (409), and all-`null` with nothing assigned is 400. Removal never takes a count below 0. A seat released here can be taken by another student at once; a removal racing a take for the same seat leaves the count within capacity either way. Saving the draft (Req 74) refuses to drop a course with assigned sessions, so its sessions are removed here first.
- **`changes`:** one item per session type that differs, `{ type, from, to }`, where `from`/`to` are `{ slotId, groupNumber }` or null (`groupNumber` is null for a session deleted since it was assigned). `message` describes them, for example "CSEN 102: lecture moved from group 1 to group 2. Seats were updated."
- **For Member 7 (Req 48):** approving a slot change on a ready-for-review schedule needs the same atomic move. Call `applyCourseSessions({ schedule, offering, choice, actorId, dbSession })` inside your own transaction after your own status and permission checks; it filters the write on the schedule's current `status` and `updatedAt`, so it works for any status you allow. Don't repeat the seat logic.
- **Rules:** the schedule must be an editable advising draft (status draft, student active, before the term's `advisingDeadline`, else 409 with `editBlockedReason`). The offering must be in the draft's saved `selectedCourses` (409), published (409) and in the draft's term (404). Each slot must exist on that offering with the field's type (400). Chosen sessions may not overlap each other or the student's other assigned sessions on the same day (400, naming both sessions); clashes already between other courses are left to Req 79. A stale `expectedUpdatedAt` is 409 with the same "Someone else saved this draft" wording as saving. Choosing what is already assigned returns 200 with `changed: false` and writes nothing.
- **Atomic seats:** one MongoDB transaction re-reads the draft and offering, reserves each new seat with a conditional `$inc` that matches only while `assignedCount < maxCapacity` (and `maxCapacity` is unchanged), releases replaced seats, then writes `entries` filtered on the draft's `updatedAt` and increments `__v`. Two people taking the last seat at once cause a write conflict; the retry finds the session full and gets 409 "has no seats left", and nothing partial is kept. A database without transactions gets 503 and no change.
- `entries[].extraHoursRequest` is carried over when a course's sessions change. Saving the draft (Req 74) still refuses to drop a course with assigned sessions, so seats are released here first.

## Ready for student review (Req 80; Member 3)

Added 2026-11-11. `controllers/advisingReview.controller.js`, mounted in `routes/advisingSchedules.routes.js` with the same guard.

| Req | Method + path | Body | Success |
|---|---|---|---|
| 80 | `POST /api/advising-schedules/:scheduleId/ready-for-review` | `{ expectedUpdatedAt }` | 200 `{ message, schedule }` (the draft view, now with `status: "ready_for_student_review"` and `canEdit: false`) |

- **Allowed only when:** the draft is editable (draft status, student active, before the advising deadline; else 409 with `editBlockedReason`), it has at least one course (409), `expectedUpdatedAt` matches (409, the shared stale wording), and `validateAdvisingSchedule` finds no blocking issue. Blocking issues return 409 `{ status, message, issues }` with only the blocking issues. Missing mandatory courses and missing or deleted sessions are blocking in Req 79, which is how "every required course and slot is assigned" is enforced; Req 80 does not repeat those checks.
- **Atomic:** the write is filtered on `status: "draft"` and the validated `updatedAt`, so a session or course change after validation refuses the mark instead (and the reverse). Of two staff marking at once, one gets 409, and the student is notified once.
- **Stored:** `status`, `readyForReviewAt`, `readyForReviewBy`, `updatedBy`, and `__v` incremented. The draft view now also returns `readyForReviewAt` and `readyForReviewBy` (`{ _id, fullName }` or null), for every status.
- **Student access (read-only):** Req 31's `GET /api/schedules/me` already shows `ready_for_student_review` to the advising student; students have no write route, and staff edits are refused from this status on (`editBlockedReason` allows only draft). The workflow status reads "Ready for Student Review" (`utils/workflowStatus.js`).
- **Notification:** the student gets `notifyUser` type `advising_schedule_ready_for_review`, after the change is saved (Member 5's Req 117 lists this event).
- **For slot-change requests (Member 8's Req 40, Member 7's Reqs 41–48):** a pre-processing slot-change request may be created only while the schedule's status is `ready_for_student_review`. Check the status on the live `StudentSchedule` when creating and deciding a request, and use `applyCourseSessions` for an approved change.
- **Open question:** nothing returns a ready-for-review schedule to draft. Req 82 reopens only a processed schedule. If an advisor marks a schedule ready by mistake, it can be corrected only after processing and reopening, or through an approved slot change. Confirm with the team whether a "return to draft" is wanted.

## Reopen a processed schedule (Req 82; Member 3)

Added 2026-11-11. `reopenSchedule` in `controllers/advisingReview.controller.js`, mounted in `routes/advisingSchedules.routes.js` with the same guard.

| Req | Method + path | Body | Success |
|---|---|---|---|
| 82 | `POST /api/advising-schedules/:scheduleId/reopen` | `{ reason, expectedUpdatedAt }` | 200 `{ message, schedule }` (the draft view, now `status: "draft"`, `canEdit: true`) |

- **Allowed only when:** the advising schedule is `processed` (409 otherwise, naming its status), the student is active (409), the term's advising deadline hasn't passed (409), and `expectedUpdatedAt` matches (409). `reason` is required text, trimmed, 1–1000 characters (400). Standard schedules and malformed or unknown IDs are 404.
- **Deadline (team decision, 2026-11-11):** reopening after the advising deadline is refused, because Req 74 locks draft editing then and a reopened schedule would be stuck as an uneditable draft. Revisit with Member 1 if reopening late is needed.
- **Effect:** `status` becomes `draft`; `readyForReviewAt`/`readyForReviewBy` are cleared; `reopenedAt`, `reopenedBy`, `reopenReason`, `updatedBy` are set; `__v` is incremented. Assigned sessions and their seats are kept. The student can't see a draft (Req 31), so the schedule is hidden until Req 80 marks it ready again. The draft view returns `reopened: { at, by: { _id, fullName }, reason }` or null. The workflow status reads **Reopened** (`utils/workflowStatus.js`) until the schedule is marked ready again.
- **Atomic:** the schedule update (filtered on `status: "processed"` and the read `updatedAt`) and the history entry are written in one transaction, so of two reopenings at once one gets 409 and only one entry exists. Without transactions: 503 and no change.
- **Notification:** the student gets `notifyUser` type `advising_schedule_reopened`, without the reason, which is internal.
- Not changed by reopening: extra-hours requests and financial records, and calendar events synced from the processed schedule (Member 10). Those owners should decide whether a reopening affects them.

## Advising-student slot-change requests (Req 40; Member 8, shared with Member 7)

`OverrideRequest` remains the collection for the existing override flow and the slot-change workflow. `requestKind` distinguishes `override` (the default for existing records) from `slot_change`; the legacy `type` values `capacity`, `prerequisite` and `time_conflict` remain exclusive to overrides. Slot changes use `slotType` (`lecture`, `tutorial` or `lab`) and optional `preferenceNote` (trimmed, at most 1000 characters). A slot-change request has no required reason field. Existing override requests and their dashboards remain on the legacy endpoints and retain their behavior.

| Req | Method + path | Body | Success |
|---|---|---|---|
| 40 | `POST /api/overrides/slot-changes` | `{ academicTermId, offeringId, slotType, preferenceNote? }` | 201 `{ message, notificationWarning, request }` |
| 41 | `GET /api/overrides/slot-changes/me` | | 200 `{ overrides: [...] }` |
| 42 | `PATCH /api/overrides/slot-changes/:id/withdraw` | | 200 `{ message, notificationWarning, request }` |
| 43-48 | Existing `/api/overrides/list`, `/:id/detail`, `/:id/alternatives` and `/:overrideId/resolve` | Existing staff search/filter and resolution bodies | Slot-change records only; override dashboard endpoints remain separate |

- **Request creation:** only the authenticated advising student may submit, and all IDs and academic facts are checked on the server. The live advising schedule must be `ready_for_student_review` and before its `AcademicTerm.advisingDeadline`. The offering must be selected for that term, and the requested component must currently be assigned. The server records the current embedded slot ID; the client cannot choose another student's course or fabricate its current slot. A request may be submitted with or without an assigned advisor; a coordinator can see all requests, while an advisor sees only requests for their assigned students.
- **State:** submitting a request does not change selected courses, schedule entries or seats. `StudentSchedule.slotChangeVersion` (default 0) is incremented transactionally with request creation, student withdrawal or a staff decision. Req 81 must read for pending slot-change requests and increment this same version in the processing transaction, so a simultaneous request cannot slip through after processing.
- **Withdrawal:** only the student who owns a pending slot-change request can withdraw it; a repeated or otherwise disallowed transition returns 409. Mutations require MongoDB transactions; without transaction support the API returns 503 without saving changes.
- **Advisor notification (Member 4's Req 119):** submission and withdrawal both notify the student's assigned advisor, through `notifySlotChangeAdvisor` **after the transaction commits** - keep any such call outside `withTransaction`, since a retried transaction body would send duplicate email. `notificationWarning` on the response reports a delivery failure to the student. See the Req 119 section below.
- **Staff workflow:** the existing Member 7 list, search, detail and alternative endpoints operate only on `requestKind: "slot_change"`. Advisors in the advising system see assigned students' requests only; coordinators may see all. A decision requires a live review-ready schedule. Approval selects a different slot of the same component type and calls `applyCourseSessions` inside one transaction to recheck clashes/capacity, move the session and update both seat counts with the final request state. Rejection leaves the schedule and seats unchanged. Both decisions are final and may include an optional response note. The schedule remains ready for student review.
- **Errors:** 400 for malformed request fields, 401 without authentication, 403 for a wrong role, 404 for an unknown request/course or someone else's student request, 409 for a closed deadline, non-review-ready schedule, unassigned component, stale schedule/request, capacity/clash or disallowed state transition, and 503 when transactions are unavailable. Messages are written for the student or staff member and contain no database IDs.

## Schedule activity history (shared; Reqs 81, 82, 123–126)

Model `models/ScheduleActivity.js`, created 2026-11-11 for Req 82 and agreed as the shared history for processing and reopening. Append-only: entries are never edited or deleted, and there is no write route; each action writes its own entry in the same transaction as the schedule change.

| Field | Notes |
|---|---|
| `schedule`, `student`, `academicTerm` | References |
| `studentId` | Human student ID copied at the time (e.g. `64-12345`), for search and export |
| `action` | `processed` or `reopened` |
| `scheduleVersion` | The processed version concerned, from 1 |
| `actor`, `actorName`, `actorEmail`, `actorRole` | Staff reference plus name, GUC email and role (`advisor`, `coordinator`) copied at the time |
| `reason` | Required for `reopened`, up to 1000 characters; null otherwise |
| `occurredAt` | Indexed with `student` and `action` |

- **Versions:** `StudentSchedule.processedVersion` (default 0) counts processings. Req 81 increments it and writes a `processed` entry with the new value in the same transaction. Req 82 records the version it reopens; a schedule processed before versions were counted is recorded as version 1.
- **Readers:** Member 5's Req 123 lists entries per student and globally; Member 4's Reqs 124–126 filter by `action` and `occurredAt`, search by `studentId`, `actorName` and `actorEmail`, and export. Both are built (2026-11-16 and 2026-11-17); the contracts are below, under their own sections. Every field Req 123 lists is stored on the entry, so no joins are needed for display.

## Advising draft validation (Req 79; Member 1)

Agreed and built on 2026-11-06, API and screens. Read-only: nothing is stored, so the result always matches the saved schedule. Shown by `pages/advisingDrafts/DraftValidation.jsx` in the draft editor and on the student's Schedule tab, for advisors and coordinators.

- `GET /api/advising-schedules/:scheduleId/validation`, for coordinators and advisors in the advising system, on an advising schedule in any status. It returns 200 `{ issues: [{ code, blocking, message, offeringId, courseCode }], blockingCount, checkedAt, creditHours: { total, allowed, activeExtra } }`, and 404 for a malformed or unknown ID or a normal student's schedule.
- **Shared function:** `validateAdvisingSchedule(schedule)` and `hasBlockingIssues(result)` in `services/draftValidation.js`. Req 80 ("no blocking validation issue remains") and Req 81 call these, not repeat the checks.
- **Checks**, all blocking except `mandatory_not_offered`:
  - `unpublished`: unpublished, deleted, or in another term.
  - `missing_mandatory`: a mandatory course offered this term but not in the draft. `mandatory_not_offered` (information only): a mandatory course not offered this term.
  - `prerequisite`: every course, mandatory ones included; prerequisites must be passed as of the term.
  - `credit_hours`: total credit hours above the Req 59 allowance plus settled (paid or deferred) extra hours, or an allowance that can't be calculated.
  - `missing_session`: a lecture, tutorial or lab the course's hours require. `session_missing`: an assigned session that no longer exists.
  - `clash`: every overlapping pair of assigned sessions, every-other-week sessions included.
  - `capacity`: an assigned session with more students than seats. Assignment reserves the student's seat (Req 76).
- An unresolved extra-hours request is not a Req 79 issue. Blocking processing for it belongs to Req 81.
- `findAllScheduleClashes` in `utils/scheduleConflicts.js` lists every clash. `findScheduleClash`, which schedule groups use, is unchanged.

## Process an advising schedule (Req 81; Member 8)

`POST /api/advising-schedules/:scheduleId/process` is available to Advisors in the advising system and Coordinators. The request includes `expectedUpdatedAt` from the selected schedule. It only processes an advising schedule in `ready_for_student_review`; it re-runs Req 79 validation and returns 409 with blocking issues if any remain.

Processing is refused while the same student and term have a pending slot-change request, a pending mandatory-course removal request, or an unresolved extra-hours request (`pending`, `awaiting_payment_choice`, `awaiting_payment`, or `awaiting_deferred_confirmation`). Slot-change processing increments the existing `slotChangeVersion`, preventing a concurrent request or decision from racing past the processing check. Mandatory-removal submission now transactionally increments the schedule document version and refuses a processed schedule, serializing new requests against processing.

The blocker reads, schedule transition, `processedVersion` increment and `ScheduleActivity` `processed` entry are committed in one MongoDB transaction. A database without transaction support returns 503 without changing the schedule. The student is notified after commit and can view or download the final processed schedule; pre-processing slot-change requests are no longer accepted because the schedule is no longer review-ready. Reopening remains Req 82 and creates the next processable draft.

## Whole-schedule swap requests (Reqs 35-39; Member 4 owns the model)

Shared foundation added 2026-11-07: `models/SwapRequest.js`, `utils/swapRequests.js` and
`routes/swapRequests.routes.js`, mounted at `/api/swap-requests`. Reqs 35 and 37 (Member 4)
and Reqs 38 and 39 (Member 1, 2026-11-11) are implemented in
`controllers/swapRequests.controller.js`. Req 36 (Member 5) adds the eligible-request reader
to the same router and serializer. The full
decision record is in [swap-request-contract.md](swap-request-contract.md).

- **One document per request.** `requester`, `academicTerm`, `requesterSchedule`, plus
  snapshots `currentGroup`, `courseCodes`, `currentSessions` and `desiredGroups`.
- **Snapshots are display-only.** The current group and schedule are copied at submission so
  Req 38's history still shows what was offered after a completed swap changes the live
  schedule. `currentSessions` deliberately carries no offering or slot IDs, so it cannot be
  used to decide anything. Every decision rechecks the live `StudentSchedule`.
- **Stored statuses are `open`, `completed`, `withdrawn`.** Expired is derived, never stored:
  `effectiveSwapStatus(request, term)` in `utils/swapRequests.js` reports `expired` for an
  `open` request past its term's `swapDeadline`. Every route, the coordinator dashboard and
  `workflowStatus.js` must read status through that helper. `swapRequestConflictMessage`
  gives the shared 409 wording so withdrawing and completing refuse a stale tab identically.
- **One open request per student per term**, enforced by a partial unique index on
  `{requester, academicTerm}` where `status: "open"`, so two simultaneous submissions cannot
  both succeed. Completed and withdrawn requests accumulate as history.
- **Every status change is one conditional update** on `{_id, status: "open"}` after checking
  the deadline, so a racing completion and withdrawal cannot both win; the loser gets 409.
- **`withdrawnReason`** is `student` (Req 39) or `completed_other_swap`, the latter set when a
  requester completes someone else's swap: their own group changes, so their open request is
  closed in the same transaction rather than left advertising an impossible swap.
- **Capacity is conserved.** A completion exchanges the two students' `entries` and
  `scheduleGroup` wholesale, so every slot's `assignedCount` is unchanged and no seat
  arithmetic runs. This also makes "no partial swap" and "neither student's subjects change"
  structural rather than checked.
- **Req 30 can invalidate an open request.** A coordinator may reassign a normal student at
  any time, leaving the request's `currentGroup` snapshot stale. Req 37 compares the
  requester's live group against the snapshot and refuses with 409 when they differ.
- `workflowStatus.js` has no swap branch yet; Member 4 adds it under Req 122. The four labels
  already exist in `students.controller.js` and `pages/students/studentsShared.js`.

### Endpoints (Reqs 35 and 37, added 2026-11-07)

Both are `authenticate` + `requireRole("normal_student")`, applied once in the router.

- **`POST /api/swap-requests`** (Req 35). Body `{ desiredGroupIds: [id], academicTermId? }`;
  everything else is derived from the processed record, because the requirement forbids the
  student editing their own group or schedule. 201 `{ message, request }`. Refuses with 400
  (shape, malformed ids, duplicates, a non-standard schedule), 404 (no processed schedule) or
  409 (deadline passed, an existing open request, a chosen group that is no longer eligible).
  The 409 for a second open request comes both from a pre-check and from the partial unique
  index's duplicate-key error, so a race reads the same as a normal refusal.
- **`POST /api/swap-requests/:id/complete`** (Req 37). No body. 200 `{ message, request }`.
  A malformed and an unknown id both answer 404 with the same sentence, so requests stay
  undiscoverable. Everything else refuses with 409 and a sentence that tells the student to
  reload: already completed/withdrawn/expired, the completer's group not among the desired
  groups, the requester reassigned since submission, the requester's schedule no longer
  processed, the course sets no longer identical, a group no longer published, or a losing
  conditional update. 503 when the deployment cannot run transactions, with nothing changed.
- **Order inside the transaction.** The request is claimed first with a conditional update on
  `{_id, status: "open"}`, then the two schedules are exchanged, each with an update filtered
  on the `scheduleGroup` and `__v` just read, then the completer's own open request closes.
  Both students are notified only after the commit, through `notifyUser`, which never throws.
- **`serializeSwapRequest(request, term, { viewer })`** in `utils/swapRequests.js` is the one
  response shape for Reqs 35, 36, 37 and 38. It never emits `requester` or `completedBy`, so
  the agreed two-way anonymity holds in one place rather than in four routes.
- **Entries owned by an extra-hours request refuse the swap** rather than carrying financial
  provenance to the other student. A normal student never has one, so this cannot fire in
  practice; it exists so a wholesale exchange can never silently drop the link.
- **The eligibility rule is duplicated on purpose.** `getMySwapOptions` (Req 34) and
  `swapRequests.controller.js` each hold their own copy of "published, same term, every
  offering published, exactly equal course-code set", a decision taken so this slice did not
  modify Req 34's merged handler. Member 5's Req 36 uses the same course-set rule. **Changing
  the rule means changing every copy.** Eligibility is course-set based with no major or semester
  check, inherited from Req 34 and kept so Reqs 36 and 37 cannot disagree about who is
  eligible; a swap between two identical-course-set groups of different majors would
  therefore leave the group disagreeing with `Student.major`.

### Req 36 - eligible open requests (Member 5; added 2026-11-15)

- `GET /api/swap-requests/eligible?academicTermId=<id>` uses the existing router's
  `authenticate` + `requireRole("normal_student")` guard. If the term is omitted, the
  student's latest processed standard schedule is used; an invalid term ID is 400 and no
  processed standard schedule is 404.
- Response: `200 { requests }`, newest first. An expired term returns an empty list because
  its open requests are no longer actionable.
- Candidate requests must be open in the viewer's term and include the viewer's current
  group in `desiredGroups`. The server checks the live requester schedule is still the
  submitted, processed standard schedule, the requester's current group still matches its
  snapshot and remains published, both groups remain published, both schedules have exactly
  the same course-code set, and neither schedule contains extra-hours-owned entries. Stale
  requests are omitted; the completion endpoint still revalidates everything atomically.
- The response uses `serializeSwapRequest`, which never includes `requester` or
  `completedBy`. It includes the requester's group snapshot, complete session snapshot and
  desired group options without identity fields.
- UI: incoming eligible requests appear in the existing **Swap requests** card on My Schedule,
  separately from the **See other groups** dialog used to submit a request. The card lets the
  student review the saved schedule and confirm completion through Req 37. No sidebar item or
  parallel swap page is added.

### Endpoints (Reqs 38 and 39, added 2026-11-11)

Same router and guard. `GET /mine` is registered above the `/:id` routes.

- **`GET /api/swap-requests/mine`** (Req 38). 200 `{ requests, completedByMe }`. `requests` is
  every request the student submitted, in every term, newest first. `completedByMe` is the
  requests they completed for someone else (`completedBy` = me, `status: "completed"`), newest
  completion first; there, `currentGroup` is the group the viewer moved into and
  `completedIntoGroup` the group they left. Each item is `serializeSwapRequest` output with
  `academicTerm` populated as `{ _id, season, academicYear, swapDeadline }`, so Expired is
  derived and the term can be named. No requests is two empty lists, not 404. There is no
  index on `completedBy`; add one to the model (Member 4) if the collection grows.
- **`PUT /api/swap-requests/:id/withdraw`** (Req 39). No body; anything sent is ignored.
  200 `{ message: "Your swap request was withdrawn.", request }`. A malformed id, an unknown
  id and another student's request all answer 404 "This swap request is no longer available.",
  because the lookup filters on `requester`. Completed, withdrawn (including
  `completed_other_swap`) and expired requests answer 409 with `swapRequestConflictMessage`.
  The change is one conditional update on `{_id, requester, status: "open"}` setting
  `withdrawn`, `withdrawnAt` and `withdrawnReason: "student"`; if a completion wins the race,
  the request is re-read and its own 409 returned. No notification is sent.

## Personalized swap availability alerts (Sprint 3; Member 4 backend)

Implemented 2026-12-09 in `models/SwapWatch.js` and `services/swapWatchMatching.js`.
Member 7 owns the create/list/edit/cancel endpoints, controls in the existing Swap requests
card and the notification destination. This backend slice deliberately adds no route or page.

- **One active watch per student and term.** A watch stores `watcher`, `academicTerm`,
  `watcherSchedule`, snapshots of `currentGroup`, `desiredGroups` and `courseCodes`, plus
  `status: "active" | "cancelled"` and `cancelledAt`. One watch may include several desired
  groups. A partial unique index on `{watcher, academicTerm}` where `status: "active"`
  prevents duplicate active watches while retaining cancelled history.
- **Snapshots only select candidates.** A request and watch must point in both directions:
  the requester's current group is in the watch's desired groups, and the watcher's current
  group is in the request's desired groups. Before notifying, the service reloads the term,
  both exact `StudentSchedule` records and both current `ScheduleGroup` records. Both schedules
  must still be processed standard schedules in the term, remain in their snapshotted groups,
  have exactly the same canonical course-code set as both snapshots, and contain no
  extra-hours-owned entries. Both current groups must still be published and the swap
  deadline must still be open. A stale snapshot can miss a match but can never authorize one.
- **Request-driven evaluation.** After `POST /api/swap-requests` durably creates an open
  request, `evaluateSwapWatchesForRequest` evaluates matching watches. Query or delivery
  failure is logged but cannot turn the successful request into an error response, because a
  client retry would be refused by the existing one-open-request constraint.
- **Anonymous, idempotent delivery.** The notification type is `swap_watch_match`, with
  `relatedResource: "swap_request"` and the request ID. Its text names only groups, term and
  the exact-course match, never either student's identity. The dedupe key is
  `swap-watch-match:<recipientId>:<requestId>`: it is intentionally independent of the watch
  ID, so a recreated/edited watch, repeated evaluation and overlapping request/watch paths
  all yield one in-app notification and at most one email.
- **Member 7 handoff.** `evaluateSwapWatchForOpenRequests(watchId)` evaluates already-open
  requests after a watch is created or edited. It shares the same live checks and dedupe key
  as request-driven matching. `getOpenSwapRequestsMatchingWatch` in
  `services/swapRequestWorkflowLookup.js` is only a candidate query; neither it nor stored
  snapshots are an authorization decision.

### Watch controls and alert destination (Sprint 3; Member 7, 2026-12-10)

Handlers in `controllers/swapWatches.controller.js`, mounted on the existing
`/api/swap-requests` router (normal students only) above the `/:id` routes:

| Route | Purpose |
|---|---|
| `GET /watches` | The student's watches, active first, then up to 20 in total with cancelled history. |
| `POST /watches` | `{ desiredGroupIds, academicTermId? }`. Works with zero matching requests. 201. |
| `PUT /watches/:id` | `{ desiredGroupIds }`. Replaces the groups and refreshes every snapshot. |
| `PUT /watches/:id/cancel` | Marks the watch `cancelled`; history is kept. |
| `GET /:id/alert` | The request a `swap_watch_match` alert names, with `available` and `reason`. |

- **Server-owned fields.** Schedule, current group and course codes always come from the
  student's own processed standard schedule (`loadOwnStandardSchedule`). Desired groups must
  pass Req 35's rule (`findSwapEligibleGroups`: published, same exact course set, not the
  student's own group). Deadline passed, extra-hours entries or no eligible group is a 409.
  Another student's watch, or a malformed ID, answers 404 like an unknown one.
- **One active watch per term** is refused readably (409) and enforced by Member 4's partial
  unique index under a race. A cancelled watch is never edited (409); create a new one.
- **Derived status.** `watching`, `needs_update` (the live schedule, group or course set no
  longer equals the snapshots, so matching would skip it, e.g. after a coordinator
  reassignment or a completed swap), `expired` (term swap deadline passed) or `cancelled`.
  Editing a `needs_update` watch refreshes its snapshots, so it matches again.
- **Evaluation after save.** Create and edit call Member 4's
  `evaluateSwapWatchForOpenRequests`; the response carries `matchesNow`. A failure there is
  logged and never fails the save. The shared dedupe key means editing never re-alerts.
- **Alert destination.** `GET /:id/alert` answers only to a student holding a
  `swap_watch_match` notification for that request (otherwise 404, so request IDs cannot be
  probed). It returns the anonymous `serializeSwapRequest` shape. `available` is decided by
  `filterEligibleSwapRequests`, the live check Req 36's list now shares, so an alert and the
  list cannot disagree; a closed or no-longer-matching request still answers, with `reason`.
- **Client.** The alert link is `/student?swapRequest=<id>` (`relatedLink` in
  `pages/messages/inboxShared.js`, mirrored in `pages/notificationDestinations.js`). The
  Swap requests card shows that request first, completable or with why it closed, and holds
  the Swap alerts list and dialog (`pages/swapRequests/SwapWatches.jsx`).

## Coordinator pending-work dashboard (Req 122; Member 4)

Implemented 2026-11-13. Read-only: there is no stored "pending work" status for anything to
overwrite, including by an advisor. Every field comes from `deriveWorkflowStatus`
(`utils/workflowStatus.js`), the same function the student directory (Req 6) and a student's
own profile use, so none of the three can disagree.

- **`GET /api/pending-work`**, `requireRole("coordinator")` only, per the requirement text.
  Query: `groupBy` = `studentType` (default) | `requestType` | `advisor`; 400 for anything
  else. 200 `{ groupBy, generatedAt, totals: { students, awaitingAction, openSwaps,
  completedSwaps }, groups: [{ key, label, count, awaitingAction, filter, students }] }`.
  Only active students are included.
- **`filter`** is the student-directory query that reproduces the group (`{studentType: ...}`
  or `{advisor: ...}`), so the dashboard's "view all" link can't show different rows than it
  counted. It is `null` for `requestType` groups: the directory (Req 6) has no staff-side
  request-type filter, so that grouping has no reproducing link and the client shows the
  expandable list only.
- **"Awaiting staff action"** (`services/pendingWork.js`, `AWAITING_STAFF_ACTION`) is a fixed
  set of `workflowStatus` values — `Not Started`, `Draft`, `Reopened`, `Change Request
  Pending`, `Pending Approval` — not parsed from the prose `blockingStep`. A swap state is
  never in this set: a swap waits on another *student*, never on staff, so swaps appear on
  the dashboard (as the requirement requires) without ever counting as work to do.
  `Ready to Process` is also left out for now; Req 81 can process a review-ready schedule, but the Req 122 dashboard does not yet count that state as awaiting staff action.
- **Side effect from Member 7's Req 41-48 (PR #48, 2026-11-16):** slot-change requests reuse
  `OverrideRequest` with `status: "pending"` rather than a new model, so a pending slot-change
  now also counts as `Change Request Pending` here and in the Req 6 directory (both already
  treat any pending `OverrideRequest` this way). This was already true the moment PR #48
  merged, not introduced by this dashboard; recorded here because Req 119's advisor
  notifications (below) are the first code in this slice to depend on it. No code change
  needed - the existing filters are correct for this reuse - but `blockingStep`'s "override
  request" wording now covers two different request kinds.
- **New service**, `services/swapRequestWorkflowLookup.js`, mirrors Member 6's
  `getExtraHoursByStudent` exactly: one query for every requested student's `SwapRequest`s,
  grouped into a `Map`.

### The normal-student swap branch added to `deriveWorkflowStatus`

The function gained one optional parameter, `swapRequests = []`; every existing caller that
omits it is unaffected. Also added: `swapsForSchedule(schedule, requests)`, scoping requests
to the displayed schedule's term, mirroring the existing `extraHoursForSchedule`.

For a normal student with a schedule: an `open` request (via `effectiveSwapStatus`, so
"expired" is still derived live, never stored) outranks everything and reports
`Swap Request Open` with blocking step "Waiting for another student to complete the swap";
otherwise the most recent final request reports `Swap Completed`/`Swap Withdrawn`/
`Swap Expired`; otherwise `Schedule Assigned`, as before. This replaces the placeholder that
unconditionally returned `Schedule Assigned` and silently made the four swap options in the
Req 6 directory's `workflowStatus` filter always return zero rows — that filter now works.

Three other call sites now pass `swapRequests` through: both `toStudentRow` sites in
`students.controller.js` (the Req 6 directory and single-student view) and `getMe` in
`auth.controller.js`, so a normal student's own profile reports the same status a coordinator
sees. The advising path, and every existing caller of `deriveWorkflowStatus` that doesn't
pass the new parameter, is unchanged — verified by re-running the full set of advising-state
checks (`Draft`, `Ready for Student Review`, `Processed`, `Change Request Pending`) against
this change.

## Advising-student probation warning and advisor notifications (Reqs 118, 119; Member 4)

Implemented 2026-11-13 (Req 118, and Req 119's first half). Req 119's remaining half followed
on 2026-11-17, and moved to Req 40's slot-change endpoints on 2026-11-25 (see below).

### Req 119 - advisor notifications: both halves now built

The requirement is two notifications to an Advisor: (1) being assigned an advising student,
(2) an assigned student submitting or withdrawing a slot-change request.

(1) was already fully built before this slice, in `assignAdvisor`
(`students.controller.js`) - the advisor gets a `student_assigned` notification via
`notifyUser` every time a student is assigned or reassigned to them. Nothing was changed for
this half; it's recorded here only so Req 119 isn't mistaken for untouched.

(2) is now built, on the slot-change endpoints Member 8's Req 40 introduced. It needed no new
model: a slot-change request is an `OverrideRequest` with `requestKind: "slot_change"`, which
already stores `advisor` (the submitting student's `Student.advisor`) at creation time.

**Moved on 2026-11-25.** This notification was first written (2026-11-17) on `POST /api/overrides`
and `PATCH /api/overrides/:id/withdraw`, when those were the only slot-change path. Req 40 then
split slot changes onto `requestKind: "slot_change"` and their own endpoints, which is what the
student UI now calls, so the notification sat on a path students no longer used for slot changes
and Req 119 was silently unmet. It now lives on the real path:

- **`POST /api/overrides/slot-changes`** (`submitSlotChangeRequest`) notifies the assigned
  advisor with `type: "slot_change_submitted"`, naming the student, course, session type and
  preference note.
- **`PATCH /api/overrides/slot-changes/:id/withdraw`** (`withdrawSlotChangeRequest`) notifies
  with `type: "slot_change_withdrawn"`.
- Both go through one `notifySlotChangeAdvisor(request, student, event)` helper, and both are
  **called after the surrounding transaction commits, never inside `withTransaction`**: a retried
  transaction body would send the email twice, and email about a change that then failed to save
  cannot be taken back. The helper also swallows its own failures, because the request is already
  saved by the time it runs - it must never turn a successful save into an error for the student.
- Delivery problems are reported to the student as a `notificationWarning` string on the
  response, the convention Member 6's extra-hours and Member 10's exit-exam requests already use
  when a *student* triggers a notification aimed at *staff*. The staff-facing
  `outcomeMessage` convention is deliberately not used here: it names the recipient's email
  address, which belongs in a staff response, not a student's. Both the student dashboard and
  **My slot changes** append the warning to their success message.
- Skipped, with no warning, when the student has no assigned advisor - there is nobody to tell.
- **The older override-request path keeps its own notifications**, renamed to
  `override_request_submitted` / `override_request_withdrawn` ("New override request" / "Override
  request withdrawn"). They were previously labelled as slot changes, which was accurate when
  the two kinds shared one endpoint and misleading afterwards. Advisors still decide those
  requests, so the alert is still wanted; it just no longer claims to be a slot change.
- See the Req 122 section above for the `Change Request Pending` overlap this shared model
  created.

### Req 118 - probation warning email

The requirement needs to detect "two consecutive probation semesters," but nothing in the
running app ever changed a Student's `gpa`, `academicStanding` or `currentSemester` before
this slice - they were seed-only. A student's semester never ends at runtime, so there was no
event to detect. This slice adds the smallest one that makes the requirement real.

- **New field**, `Student.consecutiveProbationSemesters` (default 0): how many end-of-semester
  standings in a row have been Probation, up to the most recent one recorded. Reset to 0 the
  moment a recorded semester isn't Probation.
- **`PUT /api/students/:id/semester-standing`**, `requireRole("coordinator", "administrator")`
  - deliberately excluding Advisor. A GPA is an official academic record, not an advising
  judgment; letting a student's own advisor also be the one who enters that student's official
  GPA would let an advisor self-grade their own advising outcome. Body: `{ gpa, expectedUpdatedAt }`
  (gpa 0.7-5, the GUC scale). 409 if the student isn't `studentType: "advising"`, or if
  `currentSemester` is already 10 (the schema's max - there's nowhere further to advance).
- **`expectedUpdatedAt` is required** (400 if missing) and must match the Student document's
  current `updatedAt`, which `GET /api/students/:id` exposes (its own field, distinct from the
  schedule-derived `lastUpdatedAt` already in that payload). The write is an atomic
  `findOneAndUpdate({ _id, updatedAt: expectedUpdatedAt }, ...)`, not `student.save()`, so a
  repeat of the same submission - a double-click, a retried request, the dialog reopened
  without reloading - finds the version has already moved and is refused with 409, instead of
  advancing `currentSemester` and `consecutiveProbationSemesters` a second time (fixed
  2026-11-27, Finding D05; see verification.md).
- On a valid call: sets `gpa` (through the same `findOneAndUpdate` pre-hook that keeps
  `academicStanding` in sync, per the existing GPA-change rule above - never plain
  `updateOne`/`bulkWrite`), advances `currentSemester` by 1, and updates
  `consecutiveProbationSemesters`. If the standing this produces is Probation and the counter
  has just reached **exactly 2** - not every later semester that stays on probation - a
  `probation_warning` notification fires via `notifyUser`, with the exact wording the
  requirement specifies (warns the student that staying on probation next semester may expose
  them to termination).
- Nothing about the resulting standing or whether the warning fires is chosen by the caller;
  both are derived the same way `academicStanding` always has been.

**Cross-member note:** `currentSemester` and `gpa`/`academicStanding` are read live (not
cached) by Member 1's course eligibility (Req 70), Member 2's credit-hour allowance (Req 59),
Member 3's group-assignment semester check, and Member 6's extra-hours eligibility (Req 83).
None of their code changed - they already read these fields live from the database - but
before this slice those fields could only ever hold their seeded values. Members 1, 2, 3 and 6
were notified directly (outside this repo) that a legitimate runtime mutation path for these
fields now exists.

## Graduation planning and exit-exam requests (Reqs 103-115; Members 8 and 10)

Implemented on 2026-11-23 under `/api/graduation-plans` and
`/api/exit-exam-requests`. An Advisor in the advising system owns one private plan per
active advising student; a Coordinator decides submitted plans and pending exit-exam
requests; an advising student can read only their own accepted plan and exit-exam requests.
Req 103 reuses the graduation-plan options, draft-create endpoint, editor and authoritative
submission checks built with Member 10's private-draft workflow; it does not create a second
plan model or route. Member 8 owns the exit-exam request writer and student view in Reqs 108
and 115, using Member 10's shared request model and Coordinator decision endpoints.

### Persistence and lifecycle

- `GraduationPlan` is unique by student. Its student and creating Advisor are immutable.
  `draft` is private to that Advisor, `submitted` is visible to Coordinators and locked from
  editing/deletion, and `accepted` is final and visible to the owning student. Rejection
  records the Coordinator, note and submission in append-only decision history, then returns
  the plan to its creating Advisor as a private draft for correction and resubmission.
- Each entry stores the authoritative course and term IDs plus course code/title/hours and
  academic year/season/start-date snapshots. An accepted plan therefore remains intelligible
  if catalogue labels later change. The acceptance snapshot records the remaining-course
  codes, any exit-exam course, per-term planned/allowed hours and verification time.
- `ExitExamRequest` stores immutable student, Advisor, failed-course and reason snapshots.
  Its states are `pending`, `approved` and `rejected`; decisions require a Coordinator,
  timestamp and response note. A partial unique index allows only one pending request for a
  student/course pair. Creation belongs to Member 8; Member 10's list/detail/decision readers
  consume the same model.
- All mutations use the client's current `updatedAt` as an optimistic version. A stale edit,
  delete or decision returns `409`; accepted decisions and exit-exam decisions are final.

### Authoritative validation

- Options and draft entries are built from the active advising student, current academic
  history and active catalogue. A draft may be incomplete, but it may contain only currently
  remaining courses and the next available Winter, Spring and Summer terms ending within
  366 days. Offering season is checked on every save.
- Submission and Coordinator acceptance both re-read all academic data. Every remaining course must appear exactly once,
  except that one approved exit exam may replace its one matching unassigned current failed
  course. Prerequisites must already be completed/current or planned in an earlier term.
- Per-term hours must not exceed the live advising allowance plus real `paid`/`deferred`
  extra-hours evidence for that term, capped at 34. A draft that was once valid cannot bypass
  later catalogue, transcript, approval, allowance or term changes; an outdated submitted
  plan must be returned for changes instead of being accepted.
- Exit-exam approval revalidates that the student still has exactly one remaining failed
  course and that it is the requested course. The browser cannot choose this conclusion.

### HTTP contract

| Method + path | Access and purpose |
|---|---|
| `GET /api/graduation-plans/options/students/:studentId` | Advisor in system; authoritative remaining courses, next terms, limit and approved exit exams |
| `POST /api/graduation-plans` | Advisor in system; save a private, possibly incomplete draft |
| `GET /api/graduation-plans` | Advisor sees only own plans; Coordinator sees only submitted/accepted plans; supports literal `q`, status, Advisor and inclusive submission-date filters |
| `GET /api/graduation-plans/students/:studentId`, `GET /api/graduation-plans/:id` | Same role/resource scope as the list |
| `PUT /api/graduation-plans/:id`, `DELETE /api/graduation-plans/:id` | Creating Advisor; draft only and version checked |
| `POST /api/graduation-plans/:id/submit` | Creating Advisor; full authoritative validation and version check |
| `POST /api/graduation-plans/:id/decision` | Coordinator; final accept or return-for-changes with response note |
| `GET /api/graduation-plans/me/accepted` | Advising student; only their own accepted plan |
| `GET /api/exit-exam-requests`, `GET /api/exit-exam-requests/:id` | Coordinator; search/filter and detail |
| `POST /api/exit-exam-requests/:id/decision` | Coordinator; approve/reject with response note and version check |
| `GET /api/exit-exam-requests/options/students/:studentId` | Advisor in system; requestable single remaining failed course, or why a request is unavailable |
| `POST /api/exit-exam-requests` | Advisor in system; `{ studentId, courseId, reason }`; creates a pending request after server-side failed-course validation |
| `GET /api/exit-exam-requests/me` | Advising student; all of their own requests with status and Coordinator response |

Req 108 submission requires an active advising student, exactly one remaining failed course matching the requested course, and an Advisor explanation (10-1000 characters) of why it has no valid placement in the next Winter, Spring or Summer terms. The Coordinator remains the decision-maker; approval rechecks that the student still has exactly one remaining failed course matching the request. A pending request or an existing approval for that course prevents duplicate submission; rejected requests remain in history and may be resubmitted with a new explanation. Submission notifies active Coordinators (Req 120) after the request is saved. `GET /me` scopes by the authenticated student's ID and includes only that student's records.

Pending decisions sort before history. Search is regex-escaped and capped at 100 characters;
date-only bounds include the complete local calendar day and reject impossible dates. Private
drafts return `404` outside their creating Advisor's scope, including to Coordinators and
students.

### Notifications and cross-feature evidence

Submitting a plan notifies every active Coordinator. Plan and exit-exam decisions notify the
student and creating Advisor after the state change; an email failure does not roll back the
saved record. `graduationEligibility.js` now supplies trusted, server-only extra-hours
evidence only when the same student's plan is accepted, its acceptance is no more than 366
days old, and its validation snapshot contains the requested academic term. The evidence
contains the student ID, term ID, source and plan ID; no graduation claim is inferred from a
semester number.

## Google Calendar synchronization (Req 116; Member 10)

Implemented on 2026-11-10 under `/api/calendar`. Normal and advising students may connect only their own account and synchronize only their own `processed` schedule. Staff roles are refused. The browser never receives a Google client secret or refresh token.

### Persistence and security

- `CalendarConnection` is unique by user. It stores provider `google`, connection state, the app-created calendar ID/name, granted scopes, synchronization history and event mappings. The Google refresh token is encrypted with AES-256-GCM using `CALENDAR_TOKEN_ENCRYPTION_KEY`, with the user ID as authenticated additional data, and is excluded from ordinary queries and JSON. Disconnect removes the token but retains the calendar ID/event mappings so reconnecting the same Google account updates the existing events instead of duplicating them.
- `CalendarOAuthState` stores only a SHA-256 hash of a random 32-byte state, the initiating user and a ten-minute expiry. The callback consumes it atomically, so it is one-time and binds the unauthenticated Google redirect to the student who started it.
- Google authorization uses the server-side authorization-code flow, `access_type=offline`, explicit consent and the narrow `https://www.googleapis.com/auth/calendar.app.created` scope. Google receives the student's GUC email only as a login hint. The platform never requests or stores a Google password.
- A five-minute conditional lock permits one synchronization per connection. Disconnect atomically removes the local credential only when no synchronization holds that lock. A crashed request can be retried after the lock expires; every normal failure clears it immediately.

### HTTP contract

| Method + path | Body | Success |
|---|---|---|
| `GET /api/calendar/status` | | `200 { calendar: { provider, configured, connected, needsReconnect, calendarName, connectedAt, lastSyncedAt, lastSyncSummary, lastSyncError, lastSyncedTerm } }` |
| `POST /api/calendar/google/authorize` | `{}` | `200 { authorizationUrl }`; creates a one-time OAuth state |
| `GET /api/calendar/google/callback` | Google query `state`, `code` or `error` | `303` to `/student?calendar=connected`, or a fixed safe error reason |
| `POST /api/calendar/sync` | `{ academicTermId? }` and no other fields | `200 { message, summary: { created, updated, deleted, total }, academicTerm, calendarName }` |
| `DELETE /api/calendar/connection` | | `200 { message }`; revokes when possible, always removes the local credential, and deliberately leaves existing Google events |

Errors are `400` for an invalid body or term ID, `401` without authentication, `403` for staff, `404` when a requested schedule/connection does not exist, `409` for an unprocessed/empty schedule, missing/expired connection, concurrent synchronization or disconnecting during a synchronization, `502` for a Google failure and `503` when OAuth or token encryption is not configured. Provider errors and credentials are never returned to the browser.

### Event synchronization

- The API creates or reuses a secondary calendar named **GUC Schedule** in timezone `Africa/Cairo`; it never edits unrelated personal-calendar events.
- Event data comes from the authoritative populated `StudentSchedule`, offering and academic term. One recurring event is created per embedded offering slot. It includes course code and name, slot type, group, time, room and every available instructor name.
- Recurrence begins on the first matching weekday on or after `teachingStartDate` and uses a weekly or biweekly `COUNT` ending within `teachingEndDate`. Google expands it in `Africa/Cairo`, avoiding a browser-timezone dependency.
- Provider event IDs are deterministic hashes of schedule, offering and slot IDs. Repeating a sync updates instead of duplicating events, including after a database-save retry. Events removed from the same term's schedule are deleted; synchronized events from other terms remain.
- If the app-created Google calendar was deleted, the next sync creates a replacement. A revoked refresh token marks the connection as needing reconnection and never falls back to a client-supplied token.

## Custom messages (2026-11-27, on user instruction; outside the requirements)

Coordinators, advisors and students write their own messages (advisors and students since 2026-11-27, on user instruction). Administrators only read and reply. It is not in `project-requirements.xlsx`, so check with the team before treating it as part of a sprint.

- **Model:** `AdvisingMessage` keeps the sender, subject (160), body (2000), audience, the advisor for `advisor_students`, and one `deliveries` entry per recipient: name, email, role, student type and student ID as they were when sent, plus `notificationCreated`, `emailSent` and `emailPreviewUrl`.
- **Audiences:** `advising_students` (active advising students), `advisors` (active advisors in the advising system), `advisor_students` (one in-system advisor's active advising students) and `selected` (up to 50 chosen IDs, each one of those people). The server resolves every audience again; a chosen person who no longer qualifies refuses the whole send (409), and an empty group sends nothing (409).
- **Who may send what (`SENDER_AUDIENCES`, `recipientFilter` in the controller):** coordinators every audience; advisors `advisor_students` (always their own students, any `advisorId` is ignored) and `selected`; students (advising and normal) `selected` only. Another audience is refused with 403. For `selected`, coordinators and advisors reach any active student, advisor or coordinator; a student reaches other active students and their own advisor, whom `GET /recipients` lists first (when they match the search) with `isYourAdvisor: true`. Nobody can choose themselves. The coordinator's groups still mean the advising system, as above.
- **Delivery:** each recipient gets `notifyUser` type `coordinator_message` (from a coordinator) or `message` (from anyone else), title the subject, `relatedResource` `AdvisingMessage`, five at a time. A failure is recorded on that delivery and never undoes the send.
- **Endpoints (`/api/messages`):** for those who can write messages, `GET /recipients?q=` (people this sender can reach, by name, email or student ID), `GET /audience?audience=&advisorId=` (`{ count }` for a group) and `POST /` (`subject`, `body`, `audience`, `advisorId`, `recipientIds`; 201 with `sentMessage`). For anyone signed in: `GET /` (their own sent items, newest 100, `q` searches the subject, with `recipientCount`, `failedCount` and `recipientName` for a reply; direct messages are excluded since 2026-12-11 because they belong to Conversations), `GET /:id` (their own sent item with its deliveries, else 404; also 404 for a direct message) and `POST /:id/reply` (`body`).
- **Replies (2026-11-27):** only someone in a message's deliveries can reply, and the reply goes only to that message's sender, who must be active. It is an `AdvisingMessage` with `audience: "reply"`, `replyTo` and a subject starting "Re: ", and the recipient gets `notifyUser` type `message_reply`. Replies to replies work the same way.
- **Inbox endpoints (`/api/notifications`, 2026-11-27):** `GET /` also takes `q` (title, message, sender name or email); `GET /:id` returns one of the user's own notifications; `PATCH /:id/unread` marks one unread. All stay recipient-scoped.

## Direct conversations across roles (Sprint 3, Member 9 API; Member 3 UI)

Direct conversations are a separate path alongside the existing broadcast messages and private replies. Every authenticated active account can start a direct conversation with any other active account, including administrators and either student type. Existing audience rules for broadcast messages remain unchanged. The server resolves recipient identities and checks thread membership; clients never supply roles or permission flags.

- **Models:** `Conversation` stores two user references, their canonical sorted `pairKey` (unique), each participant's `unreadCount` and read cursor, and last-message metadata. `AdvisingMessage` gained a nullable `conversation` reference and the `direct` audience value; existing broadcast and legacy reply documents remain valid. `MessageBlock` stores a one-way blocker/blocked pair with a unique index. `MessageReport` stores the reporting user, reported message and author, conversation, reason, status and review audit fields.
- **People lookup:** `GET /api/messages/people?q=` requires at least two characters and searches active users by email or display name, returns at most 20 safe identity records, and excludes the caller. `POST /api/messages/conversations` takes `{ recipientId }`; it creates the unique pair thread with 201 or returns the existing thread with 200. A deactivated/unknown recipient is 404; self-conversations are 400. The response is `{ conversation: { _id, peer, lastMessage, lastMessageAt, unreadCount, blockedByMe, blockedYou, peerActive, canSend } }`.
- **List and thread:** `GET /api/messages/conversations` returns up to 100 of the caller's threads, most recently active first. Each item contains `_id`, `peer`, nullable `lastMessage` (`_id`, `sender`, `senderName`, `body`, `createdAt`), `lastMessageAt`, persisted `unreadCount`, `blockedByMe`, `blockedYou`, `peerActive` and `canSend`. `canSend` is false when either side has blocked the other or when the peer's account is deactivated (`peerActive: false`, added 2026-12-11); the history stays readable. `GET /api/messages/conversations/:id` requires participant membership and returns `{ conversation, messages, hasMore }`, with messages in chronological order. The newest page defaults to 100 messages; `limit` is clamped to 1–100 and `before=<messageId>` requests the preceding page. A nonparticipant receives 404.
- **Send and read state:** `POST /api/messages/conversations/:id/messages` takes `{ body }` (trimmed, 1–2000 characters), returns 201 `{ message, delivery: { notificationCreated, emailSent } }`, and requires the caller to be a participant and the peer to remain active. Saving the message, updating last-message fields and incrementing the peer's unread count happen in one MongoDB transaction. `POST /api/messages/conversations/:id/read` marks messages currently in the thread read for that participant and returns `{ conversationId, unreadCount: 0, notificationsRead }`; the write is transactional with message sends. Each participant's count persists after refresh and is independent of the ordinary Inbox notification read state. Since 2026-12-12 (user decision) the same transaction also marks the caller's unread `direct_message` notifications for that conversation read, and `notificationsRead` counts them, so the bell and the conversation agree. Other conversations' notifications and the other participant's are untouched.
- **Notifications:** a direct message calls `notifyUser` with type `direct_message`, related resource `Conversation`, and the conversation ID. The notification/email text does not include the private message body. The client sends it, for every role, to `/messages/conversations/:conversationId` (“Open conversation”). The live link comes from `relatedLink` in `client/src/pages/messages/inboxShared.js`; nothing imports `pages/notificationDestinations.js`, so its matching entry has no effect. The bell opens a direct-message notification straight in its conversation, marking that notification read (2026-12-12).
- **Blocking:** `GET /api/messages/blocks` lists the caller's blocks; `PUT /api/messages/blocks/:userId` blocks an active person (201 first time, 200 if already blocked), and `DELETE` on the same path unblocks (404 if the caller had not blocked them). A block in either direction prevents both participants from sending new direct messages (403). Existing conversation history remains readable; opening an existing thread returns both block flags and `canSend: false`. Blocking has no effect on the existing broadcast/reply endpoints.
- **Reports:** `POST /api/messages/reports` takes `{ messageId, reason }` (1–1000 characters); only a conversation participant can report a message from the other participant. A reporter can report a given message once (duplicate is 409). `GET /api/messages/reports?status=pending|reviewed|dismissed|all` defaults to the oldest 100 pending reports and is restricted to coordinators and administrators. The returned records include the message body, reporter, reported author, reason and review audit; the people carry `studentType` since 2026-12-12, so an advising student is labelled as one. `PATCH /api/messages/reports/:reportId` takes `{ status: "reviewed"|"dismissed", reviewNote? }`; only pending reports can be resolved, and subsequent decisions receive 409.
- **Route ordering and integration:** all named direct-message routes are registered before the existing `/:id` route in `advisingMessages.routes.js`. Member 3 can use `GET /people`, `GET /conversations`, `POST /conversations`, `GET /conversations/:id`, `POST /conversations/:id/messages`, and `POST /conversations/:id/read` for the Conversations tab and thread. Moderation controls use the `/blocks` and `/reports` routes above. Broadcast compose, Inbox, Sent, and `POST /:id/reply` retain their existing contracts.

## Other shared feature boundaries

- Workflow labels are derived in `utils/workflowStatus.js`; do not store a parallel manually editable status on User.
- Notifications are recipient-scoped. Preferences are student/term-scoped and deadline-bound.
- Staff student pages (`GET /api/students/:id`, `GET /api/advising-students/:id`) return `schedulingPreferences` for `academicTermId` when it is given, and only that term. Without it they try the term of the student's latest schedule, then the student's latest submission for any term (2026-11-27: a student can submit for a term they have no schedule in yet, which staff previously could not see). The summary always includes its `academicTerm`.
- Academic history combines transcripts, current schedules and the catalogue. Transcript PDF export and schedule export are separate features.
- Wallet reads and transaction history do not establish completion of payment/refund workflows.
- Auth password-reset mail uses `services/email.service.js`; advisor notifications also use the separate mailer path. Verify each transport rather than assuming all development mail is delivered externally.

## Member 5 Req 117 - student event notifications (2026-11-15)

`utils/notifyUser.js` writes one recipient-owned `Notification` and sends its email after the related state change. Its result distinguishes in-app creation from email delivery; notification failure never undoes the saved request or schedule.

- An open whole-schedule swap sends `swap_open` to the requesting normal student. A completed swap sends `swap_completed` to both participating normal students, without identifying either student to the other.
- Req 80 sends `advising_schedule_ready_for_review` to that schedule's advising student; Req 82 sends `advising_schedule_reopened` to the same student.
- Extra-hours changes use `notifyExtraHoursChange(request, actor, action)` for the request's student and Advisor: `withdrawn`, `approved`, `rejected`, `settlement_choice`, `paid` (wallet or gateway, Member 9), `refunded` and `cancelled` (reversals). `payment_failed` goes to the student only, who is the one to retry. A newly submitted extra-hours request notifies active Coordinators instead (Req 120); withdrawing it notifies the student and Advisor because no Coordinator action remains.
- `deferred` has its own title and message ("Extra-hours charge added to next installment") but no caller yet: nothing moves a request from `awaiting_deferred_confirmation` to `deferred` until Member 8's Req 92 (installment confirmation) is built. Req 92 must call `notifyExtraHoursChange(request, actor, "deferred")` after its transaction commits; that is the only Req 117 work left.
- Graduation-plan and exit-exam decisions send their Req 117 student/Advisor notifications (`graduation_plan_accepted`/`graduation_plan_rejected`, `exit_exam_approved`/`exit_exam_rejected`). Req 81 sends `advising_schedule_processed` to the student after processing commits. Slot-change decisions (Member 8's Req 48 path in `resolveSlotChangeRequest`) send `slot_change_approved` or `slot_change_rejected` to the student after the decision commits.
- Published offerings, capacity, prerequisites, and server authorization remain backend responsibilities even when the UI explains them.

## Member 5 Req 120 - Coordinator action notifications (2026-11-15)

An Advisor's newly submitted extra-hours request notifies every active Coordinator through `notifyExtraHoursChange`; the recipient-specific Notification rows and email are written after the request is saved. A withdrawal is no longer routed to Coordinators as actionable work; the request's student and Advisor receive the update instead. Delivery errors are reported while leaving the saved request intact.

Graduation-plan (`graduation_plan_submitted`), exit-exam (`exit_exam_request_submitted`) and mandatory-course-removal (`mandatory_removal_submitted`) submissions notify active Coordinators. Inactive Coordinators are never notified.

Financial-reversal requests are not applicable (team decision, 2026-11-27). A reversal is not a request that waits for a Coordinator: a Coordinator or Administrator reverses a financial record directly with `POST /api/extra-hours/financial-records/:id/reverse`, and the student and Advisor are notified of the result (`refunded` or `cancelled`, Req 117).

## Member 6 Req 121 - advising deadline reminders (2026-11-16)

`services/advisingDeadlineReminders.js` scans on server startup and hourly afterward. It considers active advising students with a schedule in `draft` or `ready_for_student_review`, and a term deadline within seven days. It sends one seven-day-window reminder and a separate reminder when the deadline is within 24 hours to the student's active Advisor in the advising system and every active Coordinator. Processed schedules and schedules for inactive/non-advising students are excluded.

Notifications use a unique `dedupeKey` per schedule, recipient and reminder window, so repeated scans and server restarts do not duplicate the in-app row or email. The optional key is indexed sparsely so older notifications and ordinary event notifications keep their existing behavior. The shared seed command provides an open schedule with a deadline five days away for browser checks.

## Req 123 - schedule activity readers (2026-11-16)

`GET /api/schedule-activity?page=&limit=` lists all recorded advising schedule processing/reopening actions, newest first; `GET /api/schedule-activity/students/:studentId?page=&limit=` lists one advising student's history. Both require Coordinator or Administrator. Page defaults to 1, limit to 25 (maximum 100); invalid pagination is 400 and an invalid, missing or non-advising student is 404. Entries return student ID, term, action, schedule version, the staff name/GUC email/role snapshots, timestamp and reopening reason.

The browser exposes the global paginated list at **Schedule activity** and a **Schedule activity** section in a selected advising student's staff record. The read endpoints do not add filters, search or export; those belong to Reqs 124-126, built on top of them below.

Both writers exist. Req 81's `processSchedule` appends a `processed` entry and Req 82's `reopenSchedule` appends a `reopened` entry (with the reason), each in the same transaction as its schedule change, so a refused processing or reopening leaves no entry. A processed entry's `scheduleVersion` is the schedule's new `processedVersion` (1, then 2 after a reopen and a second processing); a reopened entry carries the version it reopened.

## Schedule activity filter, search and export (Reqs 124-126; Member 4)

Implemented 2026-11-17 on top of Member 5's Req 123 readers, which were written for this
extension (`readActivities(filter, query, res)` already took the Mongo filter as a parameter).
No new endpoint, model or route: the two existing readers gained optional query parameters, so
every Req 123 call that omits them behaves exactly as before. Both still require Coordinator or
Administrator, unchanged.

- **Req 124, filter** - `action` (`processed` | `reopened`; 400 for anything else) and
  `occurredFrom`/`occurredTo`. A date-only bound (`2026-11-01`, what the date pickers send)
  covers that whole calendar day, read in the server's timezone, so a `occurredTo` of today
  includes today's entries instead of stopping at midnight. A full timestamp is also accepted.
  An unparseable or non-existent date (`2026-11-31`) is 400. The model's existing
  `{ action: 1, occurredAt: -1 }` index serves this directly.
- **Req 125, search** - `q` matches, case-insensitively, against `studentId`, `actorName` or
  `actorEmail` (a `$or`), the three snapshot fields the entry already stores, so no join is
  needed and the history still searches correctly after a staff rename. Capped at 100
  characters (400 beyond that) and regex-escaped, the same rule the slot-change search uses.
- Both are parsed by one `buildQueryFilter(query)` in `scheduleActivity.controller.js` and
  merged into the caller's base filter, so the global list and the per-student list filter and
  search identically; the per-student endpoint keeps its own `student` scope on top.
- **Req 126, export** - client-side, in `pages/scheduleActivity/scheduleActivityExport.js`.
  There is no export endpoint: the CSV is built from the same rows the table shows, with the
  same column labels and date formatting, following the existing `utils/scheduleExport.js`
  download convention (UTF-8 BOM, CRLF, quote-escaped). "Displayed" is read as *everything the
  current filters select*, not just the visible page, so the button walks the pages at the
  readers' maximum limit of 100 and exports the whole filtered set. Exporting nothing is
  refused with a message rather than downloading an empty file.
- **UI** - the filter, search and export controls live in Member 5's reusable
  `ScheduleActivityHistory.jsx`, so the global page and the per-student record both get them
  from one place. Filter state is held in the URL query string next to the existing `page`
  parameter, so a filtered history is shareable and survives a reload; changing any filter
  returns to page 1, and a **Clear filters** button appears only while something is active.

## Specification assumptions

See the historical questions in [verification.md](verification.md) before changing GPA interpretation, study-group semantics, credit-hour derivation, curriculum defaults, or workflow states. Resolve requirements against the workbook and instructor guidance; do not infer that a current implementation settles an ambiguous rule.

## Extra-hours payments, receipts and reports (Reqs 86, 88, 91, 93, 94, 98, 99, 101, 127; Member 9)

Added 2026-11-24. The rules, routes and handover are in [extra-hours-contract.md](extra-hours-contract.md#payment-member-9). Model changes are additive: `ExtraHoursRequest.paymentAttempts` (default empty; older documents work without it), two history actions (`payment_failed`, `payment_cancelled`), and historical payment records. The local gateway model and checkout endpoint were removed on 2026-11-26. No index changed. `GET /api/wallet/me` transactions add `related.reference`.

Screens: the payment section of the student's request page, `/student/extra-hours/:requestId/payment/:paymentId` (Stripe return), `/student/extra-hours/history/:recordId` (receipt or confirmation), and `/staff/extra-hours-financials/:recordId`.

## Member 6 extra-hours integration (2026-11-05)

The current lifecycle, API fields and per-member handoff are in [extra-hours-contract.md](extra-hours-contract.md). Its former phase diary has been consolidated; do not use historical section numbers as an integration contract.

- Models: ExtraHoursRequest (immutable course/hour/price/eligibility snapshot, optimistic version, one unresolved request per student/term), ExtraHoursFinancialRecord (one settlement record per request with original confirmation date and reversal provenance), ExtraHoursInstallmentCharge (real installment-linked line ledger). StudentSchedule entries optionally carry extraHoursRequest ownership; templates remain unchanged.
- Req 72 (changed 2026-11-06): a non-mandatory course is removed in the draft editor and saved through `PUT /api/advising-schedules/:scheduleId`, by any advisor in the advising system or a coordinator. Removing a mandatory course returns 409. The separate `DELETE /api/schedules/advising/...` route was removed so a draft has one write path. Drafts reserve no seats.
- A draft's courses are `selectedCourses` plus any course in `entries` (`draftOfferingIds` in `utils/schedule.js`). Extra-hours eligibility, options and reversal count them that way, and reversal removes the request's courses from both. Every draft write increments `__v`, which extra-hours requests record to detect a changed draft.
- /api/extra-hours: advisor GET /options, POST /requests/preview, POST /requests; scoped staff GET /requests and GET /requests/:id; coordinator PUT /requests/:id/decision; requesting advisor POST /requests/:id/withdraw; own advising-student GET /requests/me (all statuses) and GET /requests/:id (any request status), POST /requests/:id/settlement-choice and GET /financial-records/me.
- Access (changed 2026-11-06): any advisor in the advising system may preview, submit and read extra-hours requests for any active advising student (Req 83 names the Advisor without limiting it; Reqs 50, 53). Only the submitting advisor may withdraw (Req 96). Approval no longer depends on the student's current advisor. An advisor's list without a `student` filter still shows only their own students' requests.
- Member 5 Reqs 84/95 use the existing coordinator request queue and shared detail page. Student request history includes pending, rejected and approved requests, and the student can open only their own request regardless of status; history includes the Coordinator decision and later settlement/reversal events. Failed payments appear as `settlementStatus: "payment_failed"` (2026-11-24).
- A requested course follows the Req 70 rule in `services/courseEligibility.js`, or is a repeated course (latest attempt failed or unattended), priced at EGP 1,000 per hour (Req 83).
- Coordinator/admin GET /financial-records supports Cairo-inclusive dates, status, settlementOption, literal human studentId search and pagination. POST /financial-records/:id/reverse requires reason and current version. Atomic paid refunds credit wallet once; unpaid deferred cancellation changes the linked charge without wallet credit. Both revoke request allowance and only owned draft additions, retain audit, and require a transaction-capable database.
- Approval and settlement choice alone create no active hours or financial charges. Member 9's payment writer does this for Pay Now; Member 8's `extraHoursDeferred.js` does the same for installments (Req 92): `POST /api/extra-hours/requests/:id/deferred-confirmation` saves the record, an outstanding `ExtraHoursInstallmentCharge` linked to the new `Installment` model, the draft courses and the `deferred` status in one transaction. See extra-hours-contract.md. Larger graduation exceptions are verified only by Member 10's recent accepted-plan evidence for the same student and term; absent/mismatched evidence remains unverified. Do not infer success from semester number.
- Screens live in `client/src/pages/extraHours/` (moved 2026-11-06); the student-record tab is `pages/students/StudentExtraHoursSection.jsx`.
- Routes after the redesign: advisor/coordinator extra-hours lists, /new advisor editor, /:requestId record pages; own student requests at /student/extra-hours and financial history at /student/extra-hours/history; staff financial list at /staff/extra-hours-financials. Legacy ?tab=history links redirect. The student's Schedule tab shows the term named by `?academicTermId=` and offers advisors **Request extra hours** on an editable draft.
- The redesigned UI keeps backend contracts, role/resource guards, snapshot/version checks and financial state meanings. The optional useListQuery pageKey extension resets page on filter/search changes without changing existing nonpaginated lists.


### Advisor extra-hours navigation (2026-11-05)

Advisor UI routes now live inside StudentWorkspace: /advisor/students/:studentId/extra-hours, /new and /:requestId. StudentExtraHoursSection passes workspace context into the existing form/detail components. The list sends the fixed Mongo student ID to GET /extra-hours/requests; existing in-system advisor authorization remains authoritative. Details reject a request/student route mismatch before showing actions. AdvisorExtraHoursRedirect preserves old record/notification links by resolving their student through the authorized API. No backend routes or settlement semantics changed.


### Extra-hours dashboard ordering (2026-11-05)

GET /api/extra-hours/requests accepts optional sort=waiting (pending first, then newest; used by the coordinator's requests page), sort=updated (updatedAt descending, _id descending), or sort=created (the unchanged default creation order). Other values return 400. Existing role/assigned-student scope and pagination apply to both. ExtraHoursDashboard uses waiting ordering for its main staff summary and updated ordering for the separate recent-changes list, and server pagination.total for pending counts. No database model, settlement or authorization contract changed. The dashboard uses abortable requests on mount and retry after failure; no polling or real-time socket delivery is claimed.

### 2026-11-06: staff navigation and notification wording

Added UI routes /staff/students/:studentId/extra-hours and /:requestId inside existing staff guards. /admin now hosts the administrator dashboard and is the administrator role home. The existing list/detail APIs continue to enforce roles. New extra-hours notification text resolves the human studentId and name rather than displaying request ObjectIds; saved notifications are not rewritten. Standalone transaction refusal remains HTTP503 without mutations, with a user-oriented message instead of database deployment terminology.

Notification presentation correction (2026-11-06): list and mark-read responses resolve legacy extra_hours notification request IDs to human student IDs in a batched lookup. Recipient filtering remains unchanged; stored history and previously delivered emails are not rewritten. Missing linked records use generic request wording.

2026-11-06 regression correction: advising draft editBlockedReason now refuses non-advising or deactivated students as well as non-draft schedules and expired deadlines. The same check governs serialized canEdit and saveDraft's HTTP409 refusal; read access remains available for history. Covered by current isolated HTTP removal regressions.

## Advising overview, bachelor project & mandatory-course selection (Reqs 59, 60, 63; Member 2)

- **Req 59 overview (`services/advisingOverview.js`, `services/bachelorProject.js`, `services/advisingAllowance.js`):**
  `GET /api/advising-students/:id` (Advisor) and `GET /api/students/:id` (Coordinator/Administrator, for advising students) include `advisingReasons` (probation, >2 failed courses in a season, unattended courses, undeclared major, transfer), system-derived `scheduleStatus`/`workflowStatus`, `creditHourAllowance` (semesters 3–4: 34h, 5–6: 30h, 7: 28h, 8–10: 24h; probation GPA >= 3.70 reduces by 25% rounded up and disables extra-hour increases), and `bachelorProjectEligibility`.
  Bachelor-project eligibility requires a declared CS/DMET major, all active English courses (`AS 102`, `SM 101`, `CPS 402`, `RPW 401`) passed, and all active semester 1–6 core courses for the major plus `MNGT 601` (excluding German `DE 101–404` and electives) attempted with zero unattended/unattempted courses and at most 2 failed courses.
- **Req 60 bachelor project on schedules (`StudentSchedule.bachelorProject`, `advisingSchedules.controller.js`, `advisingCreditHours.js`, `draftValidation.js`):**
  `PUT /api/advising-schedules/:scheduleId/bachelor-project` (`{ season: "Winter" | "Spring", expectedUpdatedAt }`) and `DELETE /api/advising-schedules/:scheduleId/bachelor-project` (`{ expectedUpdatedAt }`) allow Advisors in the advising system and Coordinators to attach/update/remove the bachelor project on an eligible student's editable draft.
  Up to 4 accompanying courses (at most 2 `core` and at most 2 humanities: German `DE*`, Seminar, `MNGT 601`, `HUMA 1001`) are allowed; electives and other course types are excluded. When `bachelorProject` is set, standard course allowance is `0` (`allowed: 0`), and all accompanying courses count as extra hours. `ExtraHoursRequest.eligibility.isBachelorProject` adds a backward-compatible bachelor mode in `extraHoursOptions.js`, `extraHoursEligibility.js`, and `ExtraHoursRequest.js` while leaving non-bachelor extra-hours requests unchanged. `markReadyForReview` (Req 80) permits a valid bachelor-project-only schedule (0 accompanying courses).
- **Req 63 mandatory course priority:**
  `serializeDraft` includes `mandatoryCourses` for the draft's term (respecting `getMandatoryCourseDecisions`). On non-bachelor drafts, `saveDraft` (`PUT /api/advising-schedules/:scheduleId`) refuses (`409`) adding a non-mandatory course while any published mandatory course for that term is unselected, or when selected mandatory courses consume all available credit hours (`allowed + extra`) without settled extra hours. Removing non-mandatory courses (Req 72) and adding mandatory courses remain permitted.

## Mandatory-course removal requests (Reqs 64–69; Member 2 + Req 69)

- **Model (`models/MandatoryCourseRemovalRequest.js`):**
  Ties `student`, `advisor`, `academicTerm`, and `course`, storing immutable snapshots (`studentIdNumber`, `courseCode`, `courseTitle`, `courseCreditHours`, `advisorName`, `advisorEmail`, `mandatoryBasis`, `eligibilitySnapshot`) and `status` (`"pending" | "approved" | "rejected"`), with a partial unique index enforcing at most one `"pending"` request per `(student, course, academicTerm)`.
- **Authority integration (`services/mandatoryCourses.js`):**
  `getMandatoryCourseDecisions(studentId, academicTerm)` checks `"approved"` `MandatoryCourseRemovalRequest` records for `(student, academicTerm)` and clears `isMandatory` (`approvedRemovalId` set) while preserving transcript `basis` (`"failed"` / `"unattended"`) so prerequisites never treat removed/deferred courses as passed.
- **API (`/api/mandatory-removals`, `services/mandatoryRemovals.js`, `controllers/mandatoryRemovals.controller.js`):**
  - `GET /students/:studentId/context?academicTermId=` (in-system Advisor, Coordinator, Administrator): returns terms, summary, per-case eligibility, mandatory courses for the term, and the student's removal requests.
  - `POST /` (assigned in-system Advisor only): validates that `viewer` is the student's assigned advisor (`403` otherwise), `reasonCategory` (`first_makeup`, `second_makeup`, `deferral_over_157`, `deferral_restricted_pair`) and `reason` (1–1000 chars), active advising student, open advising deadline, current mandatory status, `second_makeup` (`1 <= failedCoursesCount <= 2`), and `deferral_over_157` (`completedCreditHours > 157`). Fires post-save `mandatory_removal_submitted` notifications to active Coordinators (Req 120). Viewing (`GET /students/:studentId/context`, `GET /:id`) remains available to any in-system Advisor, Coordinator, or Administrator.
  - `GET /` (Coordinator only): Reqs 65–67 paginated queue ordered pending-first then newest-first, supporting search `q` (student ID, course code with/without space, advisor name or GUC email) and filters (`advisor`, `status`, `submittedDate` or `submittedFrom`/`submittedTo` in `Africa/Cairo` calendar days).
  - `GET /:id` (in-system Advisor, Coordinator, Administrator): Req 68 request detail with populated student/advisor/term/course, stored snapshot, and `canDecide` (`coordinator` on `pending` requests).
  - `PUT /:id/decision` (Coordinator only, Req 69): validates `action` (`"approve" | "reject"`), required trimmed `responseNote` (1–1000 chars), and optional optimistic concurrency `version`. Executes inside one MongoDB transaction (returning `503` without mutating state if transactions are unavailable, `409` on finality/concurrency conflict): updates `status` + `coordinatorDecision` (`decidedBy`, `decision`, `responseNote`, `decidedAt`) and, on approval, atomically pulls any offering of `(course, academicTerm)` from the student's unprocessed advising `"draft"` schedule (`selectedCourses` and `entries`), releasing any assigned slot `assignedCount` (`> 0`) and incrementing draft `__v` without altering `ready_for_student_review` or `processed` schedules. Rejection leaves the course mandatory and the draft untouched. Fires a post-save `mandatory_removal_approved` / `mandatory_removal_rejected` notification to the submitting Advisor via `notifyUser`.

### 2026-11-26 — Rejected exit-exam history

The advisor-only exit-exam options response adds rejectedRequests, ordered by decision date and ID descending, across the student history even if no course remains eligible. existingRequest still means pending/approved, so rejected history never blocks a new eligible request. Existing access guards and approved-plan selection rules are unchanged.


## UI/UX rubric pass contract changes (2026-11-27)

- `GET /api/notifications` accepts `page` (1-based, default 1) with `limit` (1–100, default 50) and returns `{ notifications, unreadCount, page, hasMore }`. Earlier pages repeated page 1, so older history was unreachable (audit D07). Existing callers that send no `page` get the same first page as before.
- Notification list rows for `exit_exam_request` and `MandatoryCourseRemovalRequest` include `relatedStudentId` (looked up in one batch per type), so an advisor's link can open the record inside the student's workspace. Only the recipient's own notifications are listed, so no new data is exposed.
- Extra-hours notifications now store `relatedResource: "extra_hours_request"` and `relatedResourceId`, so the notification can open the request. Older notifications have no link and fall back to the list.
- `PUT /api/terms/:id` returns 404 for a malformed ID instead of a 500 (audit D08).
- The global error handler no longer returns internal messages: an unhandled Mongoose `CastError` is a 400 ("That link or record ID is not valid."), a `ValidationError` is a 400 with only human-written messages, malformed JSON is a 400, and any other unexpected error is a 500 with a fixed message that tells the user to reload and check before retrying. Errors raised with an explicit `statusCode` keep their own message.
- Client CSV exports (schedule activity, My schedule) neutralize spreadsheet formulas through `client/src/utils/csv.js`, matching the server financial export (audit D09).
- Client pages are loaded with `React.lazy` per route (`App.jsx`); `Layout` holds a `Suspense` boundary around the page outlet so navigation chrome stays while a page chunk loads.
- **Course exceptions (legacy override requests), 2026-11-27.** `POST /api/overrides` now validates its input (course and term IDs, `type` in capacity/prerequisite/time_conflict, a reason of 1–1000 characters), checks the course and term exist, and refuses a second pending exception for the same course and term with a 409. `PUT /api/overrides/:id/resolve` approves a plain exception (one with no `offering`/`currentSlot`) by recording the decision and notifying the student (`override_request_approved`); before, every such approval was refused with "does not reference a specific slot". Rejection notifies with `override_request_rejected`. Requests that do carry a session keep the old swap behaviour, and slot changes (`requestKind: "slot_change"`) are unaffected. Override withdrawal messages say "course exception", not "slot-change request".

## Carpooling backend (Sprint 3; Member 2, screens by Member 8, 2026-12-07)

Full contract, statuses, endpoints and notifications: [carpool-contract.md](carpool-contract.md). Router `routes/carpool.routes.js` at `/api/carpool`, students only (`normal_student`, `advising_student`); logic in `controllers/carpool.controller.js` and `services/carpool.js`.

- **Models.** `RideOffer` (a driver's seats on one journey, one day), `RideBooking` (one passenger on one ride: `pending` → `approved`/`rejected`, or `invited` → `approved`/`declined`; `withdrawn`, `cancelled`), `RideRequest` ("I need a ride": `open`/`matched`/`cancelled`). Rides are per day; "repeat weekly until" only creates several rides sharing a `seriesId`. Morning and return journeys are separate (`direction`).
- **Dates and times** are Cairo calendar days (`YYYY-MM-DD` strings) and wall-clock times (`HH:MM`), compared with `cairoNow()` whatever the server's timezone. "Departed" is derived, never stored.
- **Seats.** `RideOffer.seatsTaken` counts approved bookings. It is raised only inside a transaction by a filtered update that fails once the ride is full, so two approvals for the last seat make one a write conflict, and the retried one finds the ride full. Leaving an approved seat lowers it in the same transaction.
- **Database-enforced limits.** One open ride per driver per day and direction; one active booking per passenger per ride; one approved seat per passenger per day and direction; one open or matched post per student per day and direction. `RideBooking.active`/`approvedKey` and `RideRequest.active` are derived in `pre("validate")`, so these collections are written only through `save()`/`create()`/`insertMany()`, never `updateOne`/`updateMany`.
- **Approval side effects** (same transaction): the passenger's other pending/invited bookings for that journey close as `withdrawn`/`matched_elsewhere`, and their open post becomes `matched`. A lost seat (leaving, or the ride cancelled) reopens the post it matched.
- **Privacy.** GUC emails are returned between driver and passenger only once a booking is `approved`; browsing shows names only. A cancelled ride is readable only by its driver and former passengers.
- **Notifications** (`carpool_*` types, after commit, `relatedResource` `carpool_ride`/`carpool_request`) go through `notifyUser`.
- **Timetable matching (Member 8).** `GET /api/carpool/matches?date=&direction=&pickupPoint=` (controller `controllers/carpoolMatching.controller.js`, service `services/carpoolMatching.js`) scores other drivers' open rides on one day against the viewer's `processed` `StudentSchedule` for the term containing that date, fitting rides first. It reuses `buildSessions` (`utils/schedule.js`) and respects biweekly occurrence; a morning ride fits when `departureTime + travel ≤ firstClassStart` and a return ride when `departureTime ≥ lastClassEnd`. Travel is a per-area estimate (`TRAVEL_MINUTES`), since rides store only a departure time. Matching only annotates and sorts; Member 2's booking rules stay authoritative. Shape and statuses: [carpool-contract.md](carpool-contract.md).
- **Student screens (Member 8).** `client/src/pages/carpools/` (Find a ride, My journeys, Drive), the `carpool` workspace in `components/navigation.js` for both student roles under `/student/carpool*`, a Find-a-ride link on `StudentDashboard.jsx`, and `carpool_*` entries in `pages/notificationDestinations.js`.

## Advisor handover assistant (Sprint 3; Member 5, 2026-12-07)

Adds `POST /api/mcp` and `POST /api/students/:id/advisor-handover/questions`, the dependencies `@modelcontextprotocol/sdk` and `zod`, and the shared language-model adapter `services/advisorLanguageModel.js`. No model or index changed. Tools, permissions and the data sent to the provider are described in [advisor-handover.md](advisor-handover.md#member-5-mcp-tools-questions-and-dashboard-2026-12-07).

## Advisor schedule examples (Sprint 3; Member 1 backend, language model and screens by Member 10, 2026-12-10)

`POST /api/advising-schedules/:scheduleId/suggestions`, behind the draft routes' guard (coordinators and advisors in the advising system). It returns verified timetables for an advising draft without changing it: nothing is saved and no seat is reserved. Logic: `services/scheduleSuggestions.js` (`suggestSchedules`); controller `controllers/scheduleSuggestions.controller.js`. No model or index changed. Member 10's language-model layer calls the same service and only explains or ranks its candidates; the model never supplies a slot.

- **Body** (all optional): `preferences` (same items and validation as the student's scheduling preferences; omitted means the student's saved preferences for the draft's term), `fewerCampusDays` (boolean; preferences have no type for it), `addCourses` (boolean, default true), `limit` (1–5, default 3). Unknown fields are 400. A draft that can't be edited (not a draft, inactive or non-advising student, deadline passed) is 409.
- **Course set.** Every example keeps the draft's courses and the term's offered mandatory courses. With `addCourses`, other eligible courses (`eligibleOtherOfferings`, earliest recommended semester first) are added while they fit the Req 59 allowance plus settled extra hours (Req 60 rules with the bachelor project) and leave a clash-free timetable; skipped ones are listed in `courseSet.leftOut` with the reason. All examples share one course set.
- **Groups.** A group is offered only if it meets often enough for the hours (D02) and has a free seat (`assignedCount < maxCapacity`), unless the draft already holds it. The search tries several orders (preferences, fewest campus days, each weekday kept free) and keeps the best examples that leave different days free.
- **Verification.** Each example is run through `validateAdvisingSchedule` on an unsaved copy of the draft; examples with blocking issues are dropped. The validator reads saved seat counts, so the free-seat rule above is what keeps full groups out.
- **Response.** `{ candidates, noFit, courseSet, preferencesUsed, checkedAt }`. Each candidate has `selectedCourses` (offering IDs, for `PUT /:scheduleId`), `entries` (`offeringId` plus the representative `lectureSlot`/`tutorialSlot`/`labSlot` IDs, for the session-assignment route), `courses`, `sessions`, `calendar`, `summary` (campus days, days off, earliest start, latest end), `creditHours`, `preferences` (`met`, `unmet`, `score`), `tradeoffs` (sentences compared with example 1) and `notes` (non-blocking validator issues). When nothing fits, `candidates` is empty and `noFit.reasons` lists `{ code, courseCode, message }`: allowance exceeded, unpublished draft course, a session type with no group, every group full, courses that always clash, or the validator's blocking issues.
- **Applying** an example goes through the existing save and session-assignment endpoints with `expectedUpdatedAt`; they take the seats in a transaction and refuse a group that filled up since the preview.

### AI orchestration & Draft Editor UI (Member 10)

- **Endpoint:** `POST /api/schedule-suggestions/:scheduleId` (`routes/scheduleSuggestions.routes.js`, `controllers/scheduleSuggestions.controller.js`, `services/scheduleSuggestionAssistant.js`) behind `authenticate` + `requireDraftStaff` (`403` otherwise), returning `Cache-Control: no-store`. Also enforces `editBlockedReason` (`409`).
- **Request body:** `{ prompt?: string (<= 500 chars), preferences?: { daysOff?: WEEK_DAYS[], preferFewerDays?: boolean, avoidMorning?: boolean, avoidLate?: boolean, addCourses?: boolean, maxOptions?: 1..5 }, history?: Array<{ role: "user" | "assistant", content: string (<= 1000 chars) }> (up to 10 entries; last 6 forwarded) }`.
- **Preference translation:** Structured flags/days off plus natural-language prompt cues (e.g., *"fewer campus days"*, *"keep Thursday off"*, *"avoid morning"*) are translated into Member 1's `suggestSchedules({ schedule, preferences, fewerCampusDays, addCourses, limit })` inputs, overriding conflicting saved student preferences at top priority while letting Member 1 fall back to saved term preferences when no day/time override is requested.
- **Grounding, Privacy & Graceful Fallback:** PII (`email`, `studentId`, `fullName`, raw `gpa`) and database IDs (`_id`, `offeringId`, `slotId`, Member 1 `candidate.key`) are excluded before calling `services/advisorLanguageModel.js` (`generateJson`). Model replies must reference only server-assigned `optionId`s (`"option-1"`, `"option-2"`, ...); authoritative `courses`, `entries`, `sessions`, `calendar`, `metrics`, `tradeoffs`, `notes`, `courseSet`, and `noFit` constraints come solely from Member 1's output. When OpenRouter returns `503` (missing key, rate limit, timeout, malformed JSON), the endpoint still returns `200` with `previewOnly: true`, `aiAvailable: false`, `aiNotice`, and Member 1's verified options.
- **Client integration:** `client/src/api/scheduleSuggestions.js` and `client/src/pages/advisingDrafts/ScheduleSuggestions.jsx` embedded in editable `DraftEditorPage.jsx` drafts, rendering read-only `<GucCalendar />` previews without mutating state or reserving seats.
