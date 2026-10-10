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
| `GET /` | List templates; optional `academicTermId`, `status`, `major` (`CS`, `DMET`, `none`), and `semester` filters |
| `GET /:id` | Read one template |
| `POST /` | Create a draft/published template from `{ academicTermId, major, semester, groupNumber, entries, status? }` |
| `PUT /:id` | Partially update template fields |

`entries` use `{ offering, lectureSlot, tutorialSlot, labSlot }`; slot references are
embedded slot IDs. The API checks published offerings, term membership, exact
major/semester eligibility, slot existence/type, duplicate course selection, and
overlapping selected sessions. A published group must contain at least one offering.
Updates are rejected with 409 while any `StudentSchedule` is assigned to the group;
students must be reassigned before the template is changed.

## Req 27 follow-up
`unpublishCourseOffering` now blocks when any `processed` or `ready_for_student_review`
StudentSchedule references the offering.

## Final Note to Dev 3A (From Dev 3B)
Hey 3A! Just a quick heads up:
- I have **completely finished** Requirements 30, 31, 32, 33, and 34 on both Backend and Frontend.
- My `CoordinatorDashboard.jsx` handles standard schedule assignments (Req 30), meaning the `PUT /api/schedules/students/:studentId/standard-group` endpoint is live and fully tested.
- It strictly enforces that the group's `semester` and `major` perfectly match the student.
- The `StudentDashboard.jsx` fetches and visualizes schedules, calculates total credits, and handles slot detail modals and swap options.
- **You are good to go** to build the Create/Update Standard Schedule Templates (Reqs 28/29)! The models are rock solid.
