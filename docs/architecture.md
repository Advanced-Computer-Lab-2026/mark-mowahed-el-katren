# Architecture and integration contracts

Reviewed against selected current source on 2026-11-03. Source models/controllers define exact current fields and behavior; this document preserves integration constraints and decisions. This review is not runtime verification. Historical evidence is in [verification.md](verification.md).

## Structure

- React/Vite SPA in `client/`; routes in `client/src/App.jsx`, authentication in `client/src/auth/`, shared API client in `client/src/api/axiosClient.js`.
- Express ESM API in `server/src/`; `app.js` mounts routes, controllers implement operations, models define persistence, services/utilities contain shared behavior.
- MongoDB connection uses `MONGO_URI`; never hard-code a developer database into utilities.
- Frontend foundations: `styles/tokens.css`, `base.css`, `motion.css`, `components/Layout.jsx`, `Sidebar.jsx`, `navigation.js`, `GucCalendar.jsx`, and the shared controls in `components/ui/`. Rules and usage are in [design/README.md](../design/README.md).
- Client routing contract: `ProtectedRoute` renders a no-access page in place for a wrong role, and the catch-all route renders a not-found page, so the address is kept. Signed-out visitors go to `/login`. These are conveniences; authorization remains on the backend. Consolidated routes must redirect their old addresses.
- Student records: `/staff/students` (coordinator, administrator) and `/advisor/students` (advisor) share `pages/students/`. Each has `/:studentId` plus `/schedule`, `/history` and `/preferences` sections. `getStudentArea` in `studentsShared.js` picks `/api/students` or `/api/advising-students`. The old `/staff/student-preferences`, `/staff/student-schedules` and `/staff/academic-history` addresses redirect there by role.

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

## Scheduling contract (consolidated team agreement)

# Schema Agreement - ScheduleGroup (3B → 3A)

Dev 3B has created the models below so Dev 3A can build Reqs 28/29 (create/update
standard schedule templates) against the same shape that Reqs 30–34 consume.

Files: `server/src/models/ScheduleGroup.js`, `server/src/models/StudentSchedule.js`,
helpers in `server/src/utils/schedule.js`.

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
each slot's `assignedCount` (blocked when a slot is full).

## 3B endpoints (all under `/api/schedules`)
| Req | Method + path | Roles |
|---|---|---|
| 30 | `PUT /students/:studentId/standard-group` body `{ scheduleGroupId }` | coordinator |
| 31 | `GET /me`, `GET /students/:studentId` (`?academicTermId=`) | students (own), advisor (own advisees), coordinator, administrator |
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



## Other shared feature boundaries

- Workflow labels are derived in `utils/workflowStatus.js`; do not store a parallel manually editable status on User.
- Notifications are recipient-scoped. Preferences are student/term-scoped and deadline-bound.
- Academic history combines transcripts, current schedules and the catalogue. Transcript PDF export and schedule export are separate features.
- Wallet reads and transaction history do not establish completion of payment/refund workflows.
- Auth password-reset mail uses `services/email.service.js`; advisor notifications also use the separate mailer path. Verify each transport rather than assuming all development mail is delivered externally.
- Published offerings, capacity, prerequisites, and server authorization remain backend responsibilities even when the UI explains them.

## Specification assumptions

See the historical questions in [verification.md](verification.md) before changing GPA interpretation, study-group semantics, credit-hour derivation, curriculum defaults, or workflow states. Resolve requirements against the workbook and instructor guidance; do not infer that a current implementation settles an ambiguous rule.

## Member 6 extra-hours integration (2026-11-05)

Implemented contracts are detailed in [extra-hours-contract.md](extra-hours-contract.md), sections 11-16. The original Phase 0 proposals in that document are historical where later implementation sections supersede them.

- Models: ExtraHoursRequest (immutable course/hour/price/eligibility snapshot, optimistic version, one unresolved request per student/term), ExtraHoursFinancialRecord (one settlement record per request with original confirmation date and reversal provenance), ExtraHoursInstallmentCharge (real installment-linked line ledger). StudentSchedule entries optionally carry extraHoursRequest ownership; templates remain unchanged.
- Req 72: DELETE /api/schedules/advising/:studentId/courses/:offeringId requires academicTermId and accepts version. Only assigned in-system advisor/coordinator may remove a nonmandatory draft course. Drafts currently reserve no seats.
- /api/extra-hours: advisor GET /options, POST /requests/preview, POST /requests; scoped staff GET /requests and GET /requests/:id; coordinator PUT /requests/:id/decision; requesting assigned advisor POST /requests/:id/withdraw; own advising-student GET /requests/me, POST /requests/:id/settlement-choice and GET /financial-records/me.
- Coordinator/admin GET /financial-records supports Cairo-inclusive dates, status, settlementOption, literal human studentId search and pagination. POST /financial-records/:id/reverse requires reason and current version. Atomic paid refunds credit wallet once; unpaid deferred cancellation changes the linked charge without wallet credit. Both revoke request allowance and only owned draft additions, retain audit, and require a transaction-capable database.
- Approval and settlement choice alone create no active hours or financial charges. Members 8/9 must atomically write genuine settlement records, installment lines and activation/ownership. Larger graduation exceptions require a real trusted academic assessment; default evidence remains unverified. Do not infer success from semester number.
- Routes after the redesign: advisor/coordinator extra-hours lists, /new advisor editor, /:requestId record pages; own student requests at /student/extra-hours and financial history at /student/extra-hours/history; staff financial list at /staff/extra-hours-financials. Legacy ?tab=history links redirect. Req 72 now lives in the shared student's Schedule section; legacy staff schedule addresses redirect with term context intact.
- The redesigned UI keeps backend contracts, role/resource guards, snapshot/version checks and financial state meanings. The optional useListQuery pageKey extension resets page on filter/search changes without changing existing nonpaginated lists.


### Advisor extra-hours navigation (2026-11-05)

Advisor UI routes now live inside StudentWorkspace: /advisor/students/:studentId/extra-hours, /new and /:requestId. StudentExtraHoursSection passes workspace context into the existing form/detail components. The list sends the fixed Mongo student ID to GET /extra-hours/requests; existing assigned-advisor authorization remains authoritative. Details reject a request/student route mismatch before showing actions. AdvisorExtraHoursRedirect preserves old record/notification links by resolving their student through the authorized API. No backend routes or settlement semantics changed.


### Extra-hours dashboard ordering (2026-11-05)

GET /api/extra-hours/requests accepts optional sort=updated (updatedAt descending, _id descending), or sort=created (the unchanged default creation order). Other values return 400. Existing role/assigned-student scope and pagination apply to both. ExtraHoursDashboard uses updated ordering for staff summaries, and server pagination.total for pending counts. No database model, settlement or authorization contract changed. Refresh uses abortable requests on mount, focus, visibility and a 30-second visible-page interval; no real-time socket delivery is claimed.


### 2026-11-06: staff navigation and notification wording

Added UI routes /staff/students/:studentId/extra-hours and /:requestId inside existing staff guards. /admin now hosts the administrator dashboard and is the administrator role home. The existing list/detail APIs continue to enforce roles. New extra-hours notification text resolves the human studentId and name rather than displaying request ObjectIds; saved notifications are not rewritten. Standalone transaction refusal remains HTTP503 without mutations, with a user-oriented message instead of database deployment terminology.

Notification presentation correction (2026-11-06): list and mark-read responses resolve legacy extra_hours notification request IDs to human student IDs in a batched lookup. Recipient filtering remains unchanged; stored history and previously delivered emails are not rewritten. Missing linked records use generic request wording.
