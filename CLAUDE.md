# CLAUDE.md: University Scheduling System (GUC / MET)

> Purpose: give any AI agent or new chat the full project context so it does NOT need to re-read the whole repo.
> Status snapshot: **Requirements 1-4 are DONE and tested end to end.** This includes GUC-only login with no sign-up, email OTP password reset, session-revoking logout, and a role-aware profile UI. The reset code is single-use, bcrypt-hashed, expires after 10 minutes, allows five attempts, and has a 60-second resend cooldown. `/api/auth/me` includes an advising student's populated advisor and every student's latest schedule status. **Requirements 16-21 have administrator frontend screens** for creating/updating academic terms and managing the course catalogue; production build is verified, while database-backed browser verification remains pending. **Step 4 (course catalogue, reqs 18-21) backend** is implemented: curriculum-grounded `Course` model plus admin CRUD with hours, per-major semester overrides and prerequisite integrity (see section 3b); it was verified with an in-memory Mongoose stand-in, not real Mongoose. The all-course/elective seed remains pending. Requirement 128's administrator-only CSV import endpoint, atomic server implementation, and upload screen are present; browser/API verification remains pending (section 3b.6). **Course offerings (reqs 22, 23, 25, 26, 27) are DONE and manually tested end-to-end** against real Course and AcademicTerm data; see section 3c. **Requirements 6-10 have backend and coordinator/administrator frontend implementations** at `/api/students` and `PATCH /api/users/:id/account-status`; Postman verification is pending (sections 3e and 3f). **Requirements 30-34 have backend/frontend implementations** described in section 14; check the listed verification caveats before calling them fully verified. **Advisor-facing advising-student list, search, filters and details (reqs 50-53, Dev 4A) are implemented on the backend** (section 3d); that backend passed import/unit checks but has not yet been run against the database in this environment, and the dedicated frontend page is not built yet.
> Current work by this team: Req 5 notification model/API/inbox UI; Req 57 preference model/API/student page; Req 58 preference summaries plus advisor/coordinator student lookup/detail UI; Req 89 wallet model/API/student page. Reqs 57 and 89 passed Postman checks per user report. Browser checks for Req 57's save/update/persistence flow and the new Req 5 and Req 58 UI are recorded in section 16. A real notification record is not available in the checked database, so individual and bulk read actions still need a populated-data test. Req 58 still has no schedule-drafting editor; preferences are visible from the staff student detail page. We successfully finalized the database seed scripts: `npm run seed:evaluation` now accurately populates the exact evaluation database requirements (10 valid advising students, exactly 5 advisors, and all 75 curriculum courses with accurate prerequisites, course types, and offering seasons). Next up is building the Advising Schedule Editor (Req 62-82).
> Keep this file updated at the end of every step (see "How to maintain this file" at the bottom).

---

## 0. Read this first (the 12 facts that matter most)

1. **Stack:** MERN: MongoDB Atlas + Mongoose 8, Express 4, React + Vite (client), Node ESM (`"type": "module"`, always use `import`/`export`, always include `.js` in relative imports).
2. **Domain:** GUC University scheduling for the MET faculty (CS and DMET majors). 128 functional requirements: **46 in Sprint 1, 82 in Sprint 2**. Graded by an evaluator against a requirements spreadsheet plus a pre-populated "Evaluation DB".
3. **There is no sign-up.** All accounts are pre-seeded. Never add a registration endpoint.
4. **One `users` collection with Mongoose discriminators** (`student`, `advisor`, `coordinator`, `administrator`). The discriminator key is `role`.
5. **Student type is NOT a role.** Students have `role: "student"` plus `studentType: "normal" | "advising"`. Route guards use a derived virtual `permissionRole` (`normal_student`, `advising_student`, `advisor`, `coordinator`, `administrator`). **Decision reviewed and deliberately kept.** Do not merge them.
6. **Auth:** JWT Bearer, payload `{ sub, tv }` (`tv` = `tokenVersion`). Logout increments `tokenVersion`, which invalidates every previously issued token. bcryptjs with 12 rounds.
7. **Deactivation = `isActive: false`**, never delete users (req 10 requires history to be preserved). It also increments `tokenVersion`, revoking existing sessions permanently, including after later reactivation.
8. **`academicStanding` is stored AND derived from `gpa`.** Probation means GPA >= 3.70 (higher GPA = worse on the GUC scale). Derivation runs in a `pre("validate")` hook (covers `save()`/`create()`) and a `findOneAndUpdate` hook. **`updateOne`/`updateMany` on GPA bypass it. Do not change `gpa` that way** (see section 6.3).
9. **Build style: vertical slices.** One feature end to end (schema, route, test) at a time. Do not build all schemas up front.
10. **The seed script wipes the entire `users` collection** (`User.deleteMany({})`). Never run it against anything but a dev DB.
11. **Frontend grading rule:** UX is graded subjectively; navigation must be reversible **without the browser back button** (every page needs its own way back). See section 9.
12. **Staff email domain `@guc.edu.eg`, student email domain `@student.guc.edu.eg`.** Enforced by a Mongoose validator.

---

## 1. Repository layout

Paths below are inside the repo root `university-scheduling-system/`. Files marked **[seen]** were reviewed in detail; **[not reviewed]** exist (per the plan) but their contents were not inspected when this file was written.

### Layout before merging `main`

```
university-scheduling-system/
â”œâ”€â”€ server/
â”‚   â”œâ”€â”€ package.json                      [seen]  scripts: dev, start, seed
â”‚   â”œâ”€â”€ .env                              [seen]  never commit; keys listed in section 7
â”‚   â””â”€â”€ src/
â”‚       â”œâ”€â”€ server.js                     [seen]  loads dotenv, connects DB, then app.listen
â”‚       â”œâ”€â”€ app.js                        [seen]  middleware + route mounting + error handlers
â”‚       â”œâ”€â”€ config/db.js                  [seen]  connectDB()
â”‚       â”œâ”€â”€ models/
â”‚       â”‚   â”œâ”€â”€ User.js                   [seen]  base User + 4 discriminators
â”‚       â”‚   â”œâ”€â”€ PasswordResetOTP.js       [seen]  hashed, expiring, attempt-limited reset codes
â”‚       â”‚   â”œâ”€â”€ AcademicTerm.js           [seen]  validated academic-term model
â”‚       â”‚   â”œâ”€â”€ Course.js                 [seen]  curriculum-grounded course model (hours, per-major semester overrides, validated prerequisites); exports shared constants + `normalizeCourseCode`; req 128 CSV import deferred
â”‚       â”‚   â””â”€â”€ CourseOffering.js         [seen]  course offering with embedded lecture/tutorial/lab slots, virtual `remainingCapacity`; reqs 22, 23, 25, 26, 27
â”‚       â”œâ”€â”€ controllers/
â”‚       â”‚   â”œâ”€â”€ health.controller.js      [not reviewed]  (needs `import mongoose from "mongoose"`)
â”‚       â”‚   â”œâ”€â”€ auth.controller.js        [seen]  login, logout, forgot/reset password, enriched getMe
â”‚       â”‚   â”œâ”€â”€ courses.controller.js     [seen]  admin CRUD for the course catalogue (reqs 18-21)
â”‚       â”‚   â”œâ”€â”€ offerings.controller.js   [seen]  create/list/get/update/delete/publish/unpublish for course offerings (reqs 22, 23, 25, 26, 27)
â”‚       â”‚   â”œâ”€â”€ advisingStudents.controller.js [seen]  `listAdvisingStudents` (reqs 50-52: list, `?q=` search, combinable filters) and `getAdvisingStudent` (req 53: details); Dev 4A
â”‚       â”‚   â”œâ”€â”€ students.controller.js         [new]   Req 6-9 coordinator/admin student directory list/search/filters/details
â”‚       â”‚   â””â”€â”€ users.controller.js            [new]   Req 10 administrator account activation/deactivation
â”‚       â”œâ”€â”€ utils/
â”‚       â”‚   â””â”€â”€ workflowStatus.js         [seen]  `deriveWorkflowStatus({ schedule, pendingOverrides })` and `deriveScheduleStatus(schedule)`; derived, never stored (Dev 4A)
â”‚       â”œâ”€â”€ services/
â”‚       â”‚   â”œâ”€â”€ courseLookup.js           [seen]  single-seam wrapper (`findCourseById`) around `Course.findById`; includes an `isValidObjectId` guard so a malformed id returns null (404) instead of throwing a CastError (500)
â”‚       â”‚   â””â”€â”€ email.service.js          [seen]  SMTP/JSON delivery for password-reset codes
â”‚       â”œâ”€â”€ middleware/
â”‚       â”‚   â”œâ”€â”€ auth.js                   [seen]  authenticate, requireRole, requireAdvisorInSystem
â”‚       â”‚   â””â”€â”€ errorHandler.js           [not reviewed]  exports errorHandler, notFound
â”‚       â”œâ”€â”€ routes/
â”‚       â”‚   â”œâ”€â”€ health.routes.js          [not reviewed]  GET /api/health
â”‚       â”‚   â”œâ”€â”€ auth.routes.js            [seen]  /api/auth/*
â”‚       â”‚   â”œâ”€â”€ courses.routes.js         [not reviewed]  /api/courses/* (administrator guard; mounted in app.js)
â”‚       â”‚   â”œâ”€â”€ offerings.routes.js       [seen]  /api/offerings/* (administrator guard; mounted in app.js)
â”‚       â”‚   â”œâ”€â”€ advisingStudents.routes.js [seen] /api/advising-students/* (advisor guard + `requireAdvisorInSystem`; mounted in app.js)
â”‚       â”‚   â”œâ”€â”€ students.routes.js         [new]   /api/students* (coordinator/administrator guard)
â”‚       â”‚   â””â”€â”€ users.routes.js            [new]   PATCH /api/users/:id/account-status (administrator guard)
â”‚       â””â”€â”€ seed/seed.js                  [seen]  `npm run seed`
â””â”€â”€ client/
    â””â”€â”€ src/                              [seen]  role-aware React SPA
        â”œâ”€â”€ auth/                         AuthContext + protected/public route guards
        â”œâ”€â”€ api/axiosClient.js            shared API client and Bearer interceptor
        â”œâ”€â”€ pages/                        login, reset, profile, health, role dashboards
        â””â”€â”€ components/                   responsive application shell and sidebar
```

### Current layout after merging `main`

```text
university-scheduling-system/
├── server/
│   ├── package.json                      [seen]  scripts: dev, start, seed
│   ├── .env                              [seen]  never commit; keys listed in section 7
│   └── src/
│       ├── server.js                     [seen]  loads dotenv, connects DB, then app.listen
│       ├── app.js                        [seen]  middleware + route mounting + error handlers
│       ├── config/db.js                  [seen]  connectDB()
│       ├── config/mailer.js              [seen]  SMTP or Ethereal test email transport
│       ├── models/
│       │   ├── User.js                   [seen]  base User + 4 discriminators
│       │   ├── PasswordResetOTP.js       [seen]  hashed, expiring, attempt-limited reset codes
│       │   ├── AcademicTerm.js           [seen]  validated academic-term model
│       │   ├── Course.js                 [seen]  curriculum-grounded course model (hours, per-major semester overrides, validated prerequisites); exports shared constants + `normalizeCourseCode`
│       │   ├── CourseOffering.js         [seen]  course offering with embedded lecture/tutorial/lab slots, virtual `remainingCapacity`; reqs 22, 23, 25, 26, 27
│       │   ├── ScheduleGroup.js          [seen]  standard schedule template/group schema (reqs 28-30; shared with Dev 3B assignment)
│       │   ├── StudentSchedule.js        [seen]  per-student schedule and group assignment reference (Dev 3B)
│       │   └── Notification.js           [seen]  per-recipient in-app notifications
│       ├── controllers/
│       │   ├── health.controller.js      [not reviewed]  (needs `import mongoose from "mongoose"`)
│       │   ├── auth.controller.js        [seen]  login, logout, forgot/reset password, enriched getMe
│       │   ├── courses.controller.js     [seen]  admin CRUD and CSV import for the course catalogue (reqs 18-21, 128)
│       │   ├── offerings.controller.js   [seen]  create/list/get/update/delete/publish/unpublish for course offerings (reqs 22, 23, 25, 26, 27)
│       │   ├── scheduleGroups.controller.js [new] coordinator list/detail/create/update for standard templates (reqs 28-29)
│       │   ├── advisingStudents.controller.js [seen]  `listAdvisingStudents` (reqs 50-52: list, `?q=` search, combinable filters) and `getAdvisingStudent` (req 53: details); Dev 4A
│       │   ├── students.controller.js         [seen]  Req 6-9 coordinator/admin directory; reqs 14-15 assignment and own-advisor endpoints
│       │   ├── advisors.controller.js         [seen]  Req 11-12 coordinator advisor lookup/add/remove
│       │   ├── notifications.controller.js   [seen]  Req 5 authenticated inbox and read-state endpoints
│       │   └── users.controller.js            [new]   Req 10 administrator account activation/deactivation
│       ├── utils/
│       │   ├── workflowStatus.js         [seen]  `deriveWorkflowStatus({ schedule, pendingOverrides })` and `deriveScheduleStatus(schedule)`; derived, never stored (Dev 4A)
│       │   ├── scheduleConflicts.js      [new] shared overlapping-session check for standard templates
│       │   └── notifyUser.js              [seen]  in-app notification + email attempt helper
│       ├── services/
│       │   ├── courseLookup.js           [seen]  single-seam wrapper (`findCourseById`) around `Course.findById`; includes an `isValidObjectId` guard so a malformed id returns null (404) instead of throwing a CastError (500)
│       │   ├── courseCsvImport.js        [new]   CSV parsing, row validation, prerequisite graph validation and transactional all-or-nothing import (req 128)
│       │   └── email.service.js          [seen]  SMTP/JSON delivery for password-reset codes
│       ├── middleware/
│       │   ├── auth.js                   [seen]  authenticate, requireRole, requireAdvisorInSystem
│       │   └── errorHandler.js           [seen]  exports errorHandler, notFound; honors standard parser error status codes
│       ├── routes/
│       │   ├── health.routes.js          [not reviewed]  GET /api/health
│       │   ├── auth.routes.js            [seen]  /api/auth/*
│       │   ├── courses.routes.js         [seen]  /api/courses/* including CSV import (administrator guard; mounted in app.js)
│       │   ├── offerings.routes.js       [seen]  /api/offerings/* (administrator guard; mounted in app.js)
│       │   ├── scheduleGroups.routes.js  [new] /api/schedule-groups/* (coordinator guard; Req 28-29)
│       │   ├── advisingStudents.routes.js [seen] /api/advising-students/* (advisor guard + `requireAdvisorInSystem`; mounted in app.js)
│       │   ├── students.routes.js         [seen]  /api/students* directory, advisor assignment, and own-advisor routes
│       │   ├── advisors.routes.js         [seen]  /api/advisors* (coordinator guard)
│       │   ├── notifications.routes.js    [seen]  /api/notifications* (authenticated user-scoped inbox)
│       │   └── users.routes.js            [new]   PATCH /api/users/:id/account-status (administrator guard)
│       └── seed/seed.js                  [seen]  `npm run seed`
└── client/
    └── src/                              [seen]  role-aware React SPA
        ├── auth/                         AuthContext + protected/public route guards
        ├── api/axiosClient.js            shared API client and Bearer interceptor
        ├── pages/                        login, reset, profile, health, role dashboards, academic terms, course catalogue, course CSV import, student directory and details
        │   ├── AcademicTermsPage.jsx     [new] administrator create/update term UI (reqs 16-17)
        │   ├── CourseCatalogPage.jsx     [new] administrator catalogue/search/details/CRUD UI (reqs 18-21)
        │   ├── ScheduleGroupsPage.jsx    [new] coordinator standard-template list/create/update UI (reqs 28-29)
        │   ├── ScheduleGroupsPage.css    [new] responsive schedule-template styles
        │   ├── CourseCsvImportPage.jsx   [new] administrator CSV upload, row-level errors, and import result UI (req 128)
        │   └── AdminPages.css            [new] shared administrator resource-page styles
        └── components/                   responsive application shell and sidebar
```

New files for Req 5, 57, 58 and 89 are listed in section 16.

Notes:
- The original planning doc said `scripts/seed.js`; the **actual** location is `server/src/seed/seed.js` (from `package.json`: `"seed": "node src/seed/seed.js"`). Seed imports use `../config/db.js` and `../models/User.js`.
- File naming convention: `<resource>.controller.js`, `<resource>.routes.js`, models are PascalCase (`User.js`). (When files were uploaded to chat they appeared as `auth_controller.js` etc.; that is only the upload renaming.)
- `docs/schema-agreement.md` records the course-offering schema decisions in detail: the original 5-field Course assumption, how it was superseded once the real `Course.js` was shared, the resolved majorScope-vs-eligibleGroups question, and the two known gaps listed in section 3c.3 below.

### package.json (server)
- Name `university-scheduling-server`, `"type": "module"`, main `src/server.js`.
- Scripts: `dev` = `node --watch src/server.js`, `start` = `node src/server.js`, `seed` = `node src/seed/seed.js`.
- Dependencies: bcryptjs ^2.4.3, cors ^2.8.5, dotenv ^16.4.5, express ^4.19.2, jsonwebtoken ^9.0.2, mongoose ^8.5.0, morgan ^1.10.0, and nodemailer ^10.0.14. Mongoose supplies the MongoDB driver; there is no separate direct `mongodb` dependency.
- The development server uses Node's built-in watch mode, so no separate watcher dependency is required.

---

## 2. Architecture

- **Three tier:** React SPA, then Express REST API (`/api/<resource>`), then MongoDB through Mongoose.
- **Vertical slices:** build one end-to-end feature at a time. Each later step may add fields to existing schemas.
- **Collections that exist today:** `users`, `passwordresetotps`, `academicterms`, `courses`, `courseofferings`, `notifications`, `schedulingpreferences`, `wallettransactions`, `transcripts`, and schedule-related collections. **Planned:** activityhistory.
- **RBAC:** `requireRole(...permissionRoles)` after `authenticate`. For list/search routes, a scoped-query helper must restrict what a given role can see (planned for the directory step).
- **Security stack:** JWT (Bearer header, not cookies), bcryptjs (12 rounds), Mongoose validation (Joi optional), and Nodemailer. Password-reset mail uses configured SMTP; without SMTP, non-production development uses Nodemailer's JSON transport and logs the code locally. Production refuses to send unless email delivery is configured.
- **Why one collection + discriminators** (alternatives rejected): per-role collections (login would query 4 collections, email uniqueness not global, history polymorphic); flat optional fields (no per-role validation); `users` + `studentprofiles` (directory search needs `$lookup`). Discriminators give one query surface, per-role required fields, and global email uniqueness.
- **Why `studentType` is a data field, not a role:** both student types share nearly the same schema; type is filtered together with other student fields (reqs 4, 6, 8); the spec does not say it changes per term; keeps the door open if it does. Req 6 lists both types together ("all GUC students"), so one `role: "student"` query returns both.
- **Why store gpa AND academicStanding:** the Evaluation DB lists academic standing as a field the evaluator reads; req 8 filters on it; Mongoose virtuals cannot be used in queries. A stored derived field is filterable/indexable.
- **Why slots are embedded subdocuments on CourseOffering, not a separate collection:** req 22 treats lecture/tutorial/lab groups as owned by one offering and always fetched together with it (req 23: "select an offering to view all of its details and slots"). `remainingCapacity` is a virtual (`maxCapacity - assignedCount`), never stored, so it can never drift from reality â€” matching the spec's "system-calculated remaining capacity" wording.
- **Express app wiring (`app.js`):** CORS (`origin: CLIENT_ORIGIN || http://localhost:5173`, `credentials: true`; credentials are unnecessary for Bearer-token auth but harmless), `express.json()`, and `morgan` (`combined` in production, `dev` otherwise). Routes currently include `/api/health`, `/api/auth`, `/api/terms`, `/api/courses`, `/api/offerings`, `/api/schedules`, `/api/overrides`, `/api/advising-students`, `/api/students`, `/api/users`, `/api/notifications`, `/api/preferences`, and `/api/wallet`. Then `notFound`, then `errorHandler` (must stay last). New routers get mounted here under `/api/<resource>`.
- **Server and seed startup (`server.js`, `seed/seed.js`):** both load dotenv and set public DNS servers for Windows SRV lookup failures with `mongodb+srv://` URIs before calling `connectDB()`. The server then listens on `PORT || 5000`; on failure it logs and exits. The seed still deletes the entire `users` collection, so use it only against a development database.
- **DB connect (`config/db.js`):** `connectDB()` throws if `MONGO_URI` is unset, registers connected/error/disconnected log listeners, then calls `mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 })` so an unreachable database fails promptly with an error.

---

## 3. Data model: `users` collection (`server/src/models/User.js`)

Exports: `default User` (base model), named `Student`, `Advisor`, `Coordinator`, `Administrator`, plus `PROBATION_GPA_THRESHOLD = 3.7` and `deriveAcademicStanding(gpa)`.

### 3.1 Base schema (all users)

| Field | Type | Default | Rules / notes |
|---|---|---|---|
| `fullName` | String | req | trim, 2 to 120 chars |
| `email` | String | req | unique, lowercase, trim; regex `^[^\s@]+@[^\s@]+\.[^\s@]+$`; domain validator (below) |
| `passwordHash` | String | req | **`select: false`**: queries must `.select("+passwordHash")` to read it; stripped from `toJSON` |
| `role` | discriminator key | n/a | Managed by Mongoose (`discriminatorKey: "role"`); values `student`, `advisor`, `coordinator`, `administrator`. **Not declared as a schema field** (an earlier duplicate declaration with `immutable` was removed) |
| `isActive` | Boolean | `true` | `false` blocks login and every authenticated request (403) |
| `deactivatedAt` | Date | `null` | audit |
| `deactivatedBy` | ObjectId ref User | `null` | audit |
| `tokenVersion` | Number | `0` | min 0; incremented on logout |
| `lastLoginAt` | Date | `null` | set on login via `updateOne` |
| `createdAt`/`updatedAt` | Date | auto | `timestamps: true` |

**Email domain validator:** must match the regex AND: if the user is a student (`this.role === "student"` or `this.constructor?.modelName === "Student"`) the email must end in `@student.guc.edu.eg`; otherwise it must end in `@guc.edu.eg`. A student address cannot pass the staff check because the character before `guc` in `@student.guc.edu.eg` is `.`, not `@`.

**`toJSON` options:** `virtuals: true` (so `permissionRole` is included), transform deletes `passwordHash`, `__v`, and `id`. Anything returned with `user.toJSON()` is therefore safe to send to the client.

**Virtual `permissionRole`:** non-students return their `role`; students return `advising_student` if `studentType === "advising"`, `normal_student` if `"normal"`, else `null`.

**Methods/statics:** `user.verifyPassword(plain)` returns a Promise<boolean> (false if no hash loaded); `User.hashPassword(plain)` is `bcrypt.hash(plain, 12)`.

### 3.2 Student discriminator (`role: "student"`)

| Field | Type | Default | Rules / notes |
|---|---|---|---|
| `studentId` | String | none | trim, regex `^\d{2}-\d{4,5}$` (e.g. `64-12345`; the spec says "XX-XXXX" but its example is 5 digits), unique + sparse |
| `studentType` | String | req | enum `normal`, `advising` |
| `faculty` | String | `"MET"` | required, enum `["MET"]` |
| `major` | String | `null` | enum `CS`, `DMET`, or null (major is declared at semester 5; null before) |
| `currentSemester` | Number | req | integer 1 to 10 |
| `walletBalance` | Number | `0` | minimum 0 EGP; rounded to 2 decimal places; read by Req 89 |
| `gpa` | Number | req | 0.7 to 5.0; setter rounds to 2 decimals |
| `academicStanding` | String | req | enum `Probation`, `Good Academic Standing`; **derived**, do not set manually |
| `isTransfer` | Boolean | `false` | advising reason (req 59) |
| `transferNote` | String | none | trim, max 500; **not in the original plan, optional extra** |
| `advisor` | ObjectId ref User | `null` | current assigned advisor (should be an active advisor) |
| `advisorHistory` | `[{advisor, assignedAt, unassignedAt, assignedBy}]` | `[]` | embedded, `_id: false`; `advisor`, `assignedAt`, `assignedBy` required; `unassignedAt` default null |

`walletBalance` is stored on the Student discriminator for Requirement 89 (EGP). Transaction history is stored in the `wallettransactions` collection.

**Hooks on `studentSchema`:**
- `pre("validate")`: if `gpa` is a finite number, set `academicStanding = deriveAcademicStanding(gpa)`. Runs on `save()` and `create()`.
- `pre("findOneAndUpdate")`: if the update contains `gpa` (top-level or in `$set`), round to 2 decimals and set `academicStanding` accordingly (also covers `findByIdAndUpdate`).
- **Not covered:** `updateOne`, `updateMany`, `replaceOne`, `bulkWrite`, and manual edits in Atlas. See 6.3.

### 3.3 Advisor discriminator (`role: "advisor"`)

| Field | Type | Default | Notes |
|---|---|---|---|
| `inAdvisingSystem` | Boolean | `false` | false until a Coordinator adds the advisor (req 11); advisor routes should additionally require `true` |
| `addedAt` / `addedBy` | Date / ObjectId(User) | null | audit for req 11 |
| `removedAt` / `removedBy` | Date / ObjectId(User) | null | audit for req 12 |

Advisor `role` never changes. Add/remove are symmetric toggles on an existing account. Removal never touches `isActive` and never deletes history (req 12). Default (unconfirmed): removal is blocked while the advisor still has assigned students.

### 3.4 Coordinator and Administrator
No extra fields yet (`new mongoose.Schema()`).

### 3.5 Derived-field summary
`academicStanding` derives from `gpa`: **Probation iff gpa >= 3.7**, else Good Academic Standing. Boundary seed data: 3.69 is Good, 3.70 is Probation.

---

## 3b. Data model: `courses` collection (`server/src/models/Course.js`) and `/api/courses`

Requirements 18-21. Exports: `default Course`; named `COURSE_TYPES`, `FACULTIES`, `MAJORS` (`CS`, `DMET`), `MAJOR_SCOPES`, `OFFERING_SEASONS`, `HOUR_FIELDS`, `COURSE_CODE_PATTERN`, and `normalizeCourseCode(value)` (returns `"CSEN 102"` for `"csen102"`, or `null` for anything that is not a course code). The controller imports these so the model and API cannot drift apart.

### 3b.1 Schema

| Field | Type | Default | Rules / notes |
|---|---|---|---|
| `codePrefix` | String | none | required, trim, uppercase, `^[A-Z]{2,5}$`. **No default on purpose** (a missing prefix must fail, not become `CSEN`) |
| `codeNumber` | String | none | required, `^\d{3,4}$` |
| `canonicalCode` | String | derived | **unique**; the `pre("validate")` hook always sets it to `"<PREFIX> <NUMBER>"`; must match `^[A-Z]{2,5} \d{3,4}$`. The only unique index besides `_id` |
| `title` | String | req | trim, 2 to 220 chars. The API also accepts `name` as an alias on input |
| `courseType` | String | req | enum `core`, `elective`, `huma` (lowercase). Req 18's "course type" |
| `faculty` | String | `"MET"` | required, enum `["MET"]` |
| `majorScope` | String | `"BOTH"` | enum `CS`, `DMET`, `BOTH`. Req 18's "faculty/major". **Enforced on course offerings too** â€” see 3c.1 |
| `recommendedSemester` | Number | req | integer 1 to 10. Default semester for every major in scope |
| `majorSemesterOverrides` | single nested `{ CS?, DMET? }` | `undefined` | each integer 1 to 10; a key is only allowed if `majorScope` includes that major. Exists because **`DMET 502` is semester 5 for DMET and semester 7 for CS** |
| `offeringSeason` | String | `"Any"` | enum `Winter`, `Spring`, `Summer`, `Any`. **Checked against the academic term's season when a course offering is created or updated** â€” see 3c.1 |
| `lectureHours` / `tutorialHours` / `labHours` | Number | `0` | integer 0 to 20. Sheet rule: 2 hours = 1 lecture/tutorial/lab (drives the group counts in req 22). Odd values exist (PHYS 101 has 3 lecture hours) |
| `creditHours` | Number | derived | **always `lectureHours + tutorialHours + labHours`** (set in the hook); min 1. Req 18-20's "credit hours". Never set independently |
| `prerequisites` | `[String]` | `[]` | canonical codes only; hook normalizes (`DMET603` becomes `DMET 603`) and de-duplicates; a course may not list itself |
| `isActive` | Boolean | `true` | **Not yet checked when creating a course offering** â€” see 3c.3 |
| `createdAt`/`updatedAt` | Date | auto | `timestamps: true` |

Method: `course.recommendedSemesterFor(major)` returns the override for that major if present, else `recommendedSemester`; returns `null` if the course is not offered to that major.

**Removed in the Step 4 revision:** `courseFamily` (overlapped `courseType` and could contradict it), `isElectivePlaceholder`, and the `codePrefix` default. Documents saved before the revision may still carry the old fields in Atlas; Mongoose ignores them.

### 3b.2 Endpoints (all under `/api/courses`, administrator only)

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/` | `200 { courses }` sorted by `canonicalCode` | n/a |
| GET | `/:id` | `200 { course }` | `404` unknown or malformed id |
| POST | `/import` | `200 { message, createdCount, updatedCount, createdCodes, updatedCodes }` | `415` unsupported content type, `422` CSV/row errors, `409` concurrent catalogue change, `503` transactions unavailable |
| POST | `/` | `201 { message, course }` | `400` validation, `409` duplicate `canonicalCode` |
| PUT | `/:id` | `200 { message, course }` (partial update; empty body returns 200 "No course fields were provided for update.") | `400`, `404`, `409` |
| DELETE | `/:id` | `200 { message, course }` | `404`, `409` while another course lists it as a prerequisite |

**Create body:** `code` (`"CSEN 102"`, `"csen102"`) **or** `codePrefix` + `codeNumber` (if both styles are sent they must agree, else 400); `title` (or `name`); `courseType`; `recommendedSemester`; at least one of `lectureHours`/`tutorialHours`/`labHours`. Optional: `majorScope`, `faculty`, `offeringSeason` (case-insensitive), `majorSemesterOverrides`, `prerequisites` (array or comma-separated string), `isActive`, and `creditHours` (accepted only if it equals the sum of the three hour fields).

**Update:** every field optional. A missing half of the code falls back to the stored value (the prefix or number can change alone); omitted hour fields keep their stored value; `majorSemesterOverrides: null` clears the override.

**CSV import (`POST /import`):** send the raw UTF-8 CSV request body with `Content-Type: text/csv` or `application/csv` (maximum 2 MB and 2,000 course rows). Required columns are course code, name, credit hours, course type, faculty/major, recommended semester, offering season, and prerequisites. Header aliases are accepted; faculty and major may be separate columns, or combined as values such as `MET/CS`. Optional lecture/tutorial/lab hour columns must be supplied together and sum to credit hours. Without them, credit hours up to 20 are represented as lecture hours with zero tutorial/lab hours. Prerequisites may be separated by semicolon, pipe, or comma inside a quoted CSV cell; `X`, `none`, and blank mean no prerequisites. Existing codes are matched by normalized `canonicalCode`; CSV fields overwrite their corresponding values, while fields absent from the CSV (such as `isActive` and semester overrides) are preserved on updates.

### 3b.3 Controller behaviour worth knowing
- **Strict parsing, no coercion:** `recommendedSemester` rejects `true`, `null`, `""`, `2.5`; `isActive` accepts only booleans or `"true"`/`"false"`.
- **Prerequisite integrity:** each prerequisite must already exist, must not be the course itself, and must not create a loop (A needs B needs C needs A). The check re-runs on update when prerequisites or the code change.
- **Req 128 CSV import:** validates headers and every row before writing, then checks the prospective catalogue prerequisite graph so rows can refer to other rows in the same file. Any row error returns `422` with `row`, `field`, and `message` entries and leaves the catalogue unchanged. Valid rows are saved in one MongoDB transaction; new codes are created and matching codes updated. MongoDB transactions require a replica set or sharded cluster.
- **Safe delete/recode:** deleting a course, or changing its code, is blocked (409, with the dependents listed) while another course lists it as a prerequisite. **TODO (offerings step), not yet done:** also block while the course has course offerings (so an offering is never left pointing at a deleted course).
- **Error mapping (`toHttpError`, local to the controller):** `ValidationError` becomes 400; a duplicate key on `canonicalCode` becomes 409; **any other duplicate-key error is logged and left as a server error** instead of being mislabelled as "code already exists". Malformed ids return 404, not a 500 `CastError`. The shared `errorHandler.js` also preserves standard parser status codes such as 413.

### 3b.4 Caveats and history
- **The "409 on every course after CSEN 102" incident:** the controller returned 409 for any duplicate-key error. A stale unique index (e.g. on an old `code` field) was the leading theory, but `db.courses.getIndexes()` showed only `_id_` and `canonicalCode_1`, and the problem stopped after the database was inspected in MongoDB Compass. **The root cause was never conclusively identified** (other suspects: a leftover `code` in the request body, which used to override prefix/number silently, or mongosh and the app pointing at different databases). The fixes above make a recurrence self-diagnosing.
- **Index hygiene:** Mongoose creates indexes the schema declares but never drops old ones. After changing a unique field, run `db.courses.getIndexes()`; the expected result is exactly `_id_` and `canonicalCode_1`. `Course.syncIndexes()` drops anything not in the schema, so use it on a dev DB only.
- **Old test documents:** courses created before the revision have no hour fields, so editing them fails validation (`creditHours` min 1). Drop the `courses` collection instead of migrating test data.
- **Insertion order:** prerequisites must exist before the course that needs them, so the course seed must insert in dependency order. The Req 128 importer validates the prospective catalogue first, allowing prerequisite references to later rows in the same file.
- **`X` is not accepted** as a prerequisite by the CRUD API (the sheet uses it for "none"); the CSV importer maps it to an empty prerequisite list, and the seed must drop it.
- **Unverified against real Mongoose** (the stand-in harness emulates them): clearing `majorSemesterOverrides` via `course.majorSemesterOverrides = undefined`, `this.invalidate()` inside `pre("validate")`, and `error.keyPattern` being present on E11000.

### 3b.5 Manual test checklist (Postman, administrator token)
1. Create `CSEN 102` (2/2/2, expect `creditHours: 6`), then `MATH 103` (4/4/0, expect 8): both 201.
2. Re-send `code: "csen102"`: 409.
3. Create a course with `prerequisites: ["DMET603"]` after `DMET 603` exists: stored as `DMET 603`.
4. Delete a course that another course requires: 409 with the dependents named; delete a leaf course: 200.
5. Create `DMET 502` with `recommendedSemester: 5` and `majorSemesterOverrides: { "CS": 7 }`, then `PUT` `{ "majorSemesterOverrides": null }`: field disappears.
6. Send `creditHours: 9` with hours summing to 4: 400. Also try a loop (`PUT` a prerequisite that already depends on the course): 400.

### 3b.6 Requirement 128 CSV import

`POST /api/courses/import` accepts raw CSV text in a `text/csv` or `application/csv` request body. It is administrator-only. The service parses quoted CSV fields, validates all row values, resolves prerequisites against both existing and uploaded courses, and commits creates/updates inside one MongoDB transaction. Invalid files return `422` row errors and do not write any courses. Transaction support is required for the all-or-nothing guarantee. The endpoint, service, and administrator client UI are implemented. The UI is at `/admin/courses/import`, linked from the course catalogue and administrator sidebar; it sends raw CSV text, displays server row/field errors, and shows created/updated counts and codes on success. A downloadable CSV template is included. UI/API/browser verification remains pending.

Manual verification checklist (not yet run; perform in the browser after the client is running):
1. Import a valid file containing two new courses where the first lists the second as a prerequisite: both are created and the forward reference is accepted.
2. Import the same file again with changed titles: no new documents are created and both existing records are updated.
3. Include duplicate normalized codes, an invalid enum/value, an unknown prerequisite, and a prerequisite cycle; each returns row-level errors and leaves all course documents unchanged.
4. Try missing headers, malformed quoted CSV, unsupported content type, and an oversized body; receive clear 4xx responses.
5. Send the request as a non-administrator; it is denied by the existing course router guard.
6. In the browser as an administrator, open `/admin/courses/import`, download the template, import a valid CSV, then submit an invalid row and verify row-level errors are shown and the catalogue is unchanged.

---

## 3c. Data model: `courseofferings` collection (`server/src/models/CourseOffering.js`) and `/api/offerings`

Requirements 22, 23, 25, 26, 27. Exports: `default CourseOffering`. Implemented against the real `Course` and `AcademicTerm` models once both merged; originally built against a mock `Course` shape while `Course.js` did not yet exist (see `docs/schema-agreement.md` for that history).

### 3c.1 Schema

| Field | Type | Default | Rules / notes |
|---|---|---|---|
| `course` | ObjectId ref `Course` | required | looked up through `services/courseLookup.js`, not `Course.findById` directly (see 3c.4) |
| `academicTerm` | ObjectId ref `AcademicTerm` | required | the course's `offeringSeason` must be `"Any"` or match this term's `season`, checked on create and on update if either changes |
| `instructors` | `[ObjectId ref User]` | `[]` | every id must resolve to a user whose `role` is `advisor`, `coordinator`, or `administrator`; a malformed or non-matching id in the array returns a 400 naming the exact index (e.g. `instructorIds[2] is not a valid id.`) rather than a generic "not found" |
| `eligibleGroups` | `[{major, semester}]` | `[]` | `semester` 1 to 10; `major` is `"CS"`, `"DMET"`, or `null`. **Must match the course's `majorScope`** unless the course's `majorScope` is `"BOTH"` (resolved with 2A â€” see 3c.3); violating this returns a 400 naming the offending group, its major, and the course's actual `majorScope` |
| `isPublished` | Boolean | `false` | req 27 |
| `publishedAt` | Date | `null` | set to `now` on publish, cleared to `null` on unpublish |
| `publishedBy` | ObjectId ref `User` | `null` | set/cleared alongside `publishedAt` |
| `slots` | `[subdocument]` | `[]` | see table below; schema requires at least one slot |
| `createdBy` | ObjectId ref `User` | `null` | |
| `createdAt`/`updatedAt` | Date | auto | `timestamps: true` |

**Slot subdocument:**

| Field | Type | Notes |
|---|---|---|
| `type` | String | enum `lecture`, `tutorial`, `lab` |
| `groupNumber` | String | |
| `day` | String | enum `Saturday`...`Thursday` |
| `startTime` / `endTime` | String | `HH:MM` 24-hour; `startTime` must be before `endTime` |
| `room` | String | |
| `maxCapacity` | Number | integer, min 1 |
| `assignedCount` | Number | default 0; **never settable by the client**, even if sent in a request body â€” always server-derived |
| `remainingCapacity` | virtual | `maxCapacity - assignedCount`; **never stored**, so it cannot drift from the real values (matches the spec's "system-calculated" wording) |

Unique index on `{course, academicTerm}` â€” one offering per course per term.

### 3c.2 Endpoints (all under `/api/offerings`, administrator only)

| Method | Path | Success | Notes |
|---|---|---|---|
| POST | `/` | `201 { message, offering }` | req 22. Validates slot shapes, then checks every pair of slots in the request for a clash (same day + overlapping time + (same type/groupNumber or same room)), then checks those same slots against every slot already saved on other offerings in the same term (same day + overlapping time + (same room or a shared instructor)), before saving |
| GET | `/?academicTermId=` | `200 { offerings }` | req 23. `.populate("course")` and `.populate("instructors")` |
| GET | `/:id` | `200 { offering }` | req 23. `.populate("course")`, `.populate("academicTerm")`, `.populate("instructors")`; slots come along automatically as embedded subdocuments |
| PUT | `/:id` | `200 { message, offering }` | req 25. Partial update; empty body returns the offering unchanged. Re-runs the season check (if `academicTermId` changes), the majorScope check (if `eligibleGroups` changes), and clash detection — both within-offering and against every other offering in the term — if `slots` changes |
| DELETE | `/:id` | `204` | req 26. Deletes the whole offering; blocked (400) if any slot has `assignedCount > 0` |
| DELETE | `/:id/slots/:slotId` | `200 { message, offering }` | req 26. Deletes one slot; blocked (400) if that slot has `assignedCount > 0`, or if it is the offering's only remaining slot (schema requires at least one) |
| PUT | `/:id/publish` | `200 { message, offering }` | req 27. Sets `isPublished: true`, `publishedAt`, `publishedBy`. No "already published" guard â€” republishing just re-stamps the timestamp/author (treated as idempotent, not an error) |
| PUT | `/:id/unpublish` | `200 { message, offering }` | req 27. Clears all three fields. **Always succeeds today â€” see 3c.3** |

Every single-id lookup (`AcademicTerm.findById`, `CourseOffering.findById`, the `course` lookup via `courseLookup.js`) and the instructor-array lookup (`User.find({_id: {$in: instructorIds}})`) is guarded with `mongoose.isValidObjectId(...)` before querying, so a malformed id returns a clean 404/400 instead of an uncaught `CastError` (500). See 3c.4.

### 3c.3 Known gaps (relevant to whoever builds Schedules, reqs 28-30)

- **Cross-offering clash detection — resolved 2026-10-11.** `assertNoCrossOfferingClashes` in `offerings.controller.js` now checks every slot being created/updated against every slot already saved on every OTHER offering in the same academic term: same day, overlapping time window, and (same room OR a shared instructor between the two offerings). Runs right after the existing within-offering `assertNoInternalClashes` check, on both `createCourseOffering` and `updateCourseOffering` (only when `slots` is part of the update). Known remaining edge case: a term-only move (`academicTermId` changed on update without also resending `slots`) does not re-check the offering's existing, now-relocated slots against the new term's other offerings — out of scope for this fix, see 11.13.
- **Unpublish does not check for active/processed schedules.** Req 27 says unpublishing should be blocked if it would invalidate an active or processed schedule. This can't be enforced because the `Schedule` model (reqs 28-30) does not exist yet. A `TODO` comment sits in `unpublishCourseOffering` (`offerings.controller.js`) exactly where the check needs to go, describing what it should do once `Schedule` exists: query for any schedule referencing this offering's slots, filter to "active"/"processed" status, and return 400 naming the blocker if found. **Decision: deliberately deferred (Option A), not a missed requirement** â€” see `docs/schema-agreement.md`.
- **`course.isActive` is not checked when creating an offering.** Nothing currently stops an offering from being created against a retired/inactive course. Not in the original requirement text; flagged as a sensible future addition, not yet built.
- **`majorScope` vs `eligibleGroups` â€” resolved, not a gap.** Confirmed with 2A: if a course's `majorScope` is `"CS"` or `"DMET"`, every `eligibleGroups` entry on its offerings must match; `"BOTH"` allows either. Enforced in `offerings.controller.js` on both create and update.

### 3c.4 Controller behaviour worth knowing

- **`course` is never fetched with `Course.findById` directly** inside the offerings controller â€” it goes through `findCourseById` in `services/courseLookup.js`. This was originally a swap-point while `Course.js` didn't exist (returning a mock); it is now a thin real wrapper, but is kept as the single seam so any future change to how courses are looked up only touches one file.
- **Validation order is cheapest-and-most-fundamental first:** presence checks on ids, before any database query, before the more detailed slot-shape/clash/majorScope checks â€” so a malformed request fails fast without wasted queries.
- **A `PUT` with a `slots` array is a full replace, not a patch.** Any existing slot not referenced by `_id` in the new array is treated as a removal (and is blocked if that slot has `assignedCount > 0`). There is currently no "add one slot without resending the others" endpoint shape.
- **`assignedCount` is always server-controlled.** Even if a client sends it in a request body, it is ignored; only the value already on the stored document is ever used or carried over during an update.

### 3c.5 Manual test checklist (Postman, administrator token) â€” all verified passing

1. Create a course offering for a real course + real term with one slot: 201, `remainingCapacity` correctly shown as `maxCapacity`.
2. Repeat with a malformed `courseId` (e.g. `"not-a-real-id"`): clean 404 "Course not found.", not a 500.
3. `GET /offerings?academicTermId=...`: offering appears with `course` as a fully populated object (title, canonicalCode, etc.), not a bare id.
4. `GET /offerings/:id`: same, plus `academicTerm` fully populated.
5. `PUT /offerings/:id` setting `eligibleGroups` to a major matching the course's `majorScope` (or the course is `"BOTH"`): 200, group saved.
6. Create a `majorScope: "DMET"` course, make an offering for it, then `PUT` an `eligibleGroups` entry with `major: "CS"`: 400, naming the mismatch.
7. `DELETE /offerings/:id/slots/:slotId` on an offering's only slot: 400, telling you to delete the whole offering instead.
8. `DELETE /offerings/:id` on that same offering: 204.
9. `PUT /offerings/:id/publish` then `PUT /offerings/:id/unpublish`: `isPublished` toggles correctly; `publishedAt`/`publishedBy` set then cleared.

---

## 3d. Advising students (advisor view): `/api/advising-students` (Dev 4A)

Requirements 50, 51, 52, 53. **No new collection and no new stored fields**: everything shown is read from `users` (advising students), `studentschedules` and `overriderequests`, and the workflow values are derived on every request. Files: `controllers/advisingStudents.controller.js`, `routes/advisingStudents.routes.js`, `utils/workflowStatus.js`, mounted in `app.js` as `/api/advising-students`.

### 3d.1 Access
All routes use `authenticate`, `requireRole("advisor")` and `requireAdvisorInSystem`. **Any advisor in the advising system can see every advising student, including students assigned to other advisors** (spec: reqs 50-53). Normal students are never exposed: the queries are always scoped to `studentType: "advising"`. Inactive advising students are **included** (`isActive: false` is returned); the spec says "all advising students". Coordinators and administrators get 403 here (their student directory is reqs 6-9, not built yet).

### 3d.2 Endpoints

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/` | `200 { students: [row] }` sorted by `studentId` | `400` invalid query value, `401`, `403` |
| GET | `/:id` | `200 { student }` | `404` malformed id, unknown id, or id of a non-advising student; `401`, `403` |

**List query parameters** (all optional; they combine with each other and with `q`; omitting one clears it; a repeated or non-string value such as `?major=CS&major=DMET` is a 400):

| Param | Req | Values | Notes |
|---|---|---|---|
| `q` | 51 | text, max 100 chars | case-insensitive partial match on `studentId`, `fullName` or `email`; trimmed, blank means no search; regex characters are escaped |
| `advisor` | 52 | `me`, `none`, or an advisor id | `me` is the "My assigned students" shortcut; `none` = unassigned; a malformed id is 400 |
| `major` | 52 | `CS`, `DMET`, `none` | `none` = undeclared (`major: null`) |
| `reason` | 52 | `probation`, `transfer`, `undeclared_major` | see 3d.3 |
| `scheduleStatus` | 52 | `not_started`, `draft`, `ready_for_student_review`, `processed` | from the student's latest `StudentSchedule` |
| `pendingRequestType` | 52 | `capacity`, `prerequisite`, `time_conflict` | from pending `OverrideRequest`s (`OVERRIDE_TYPES` is now exported from `OverrideRequest.js` so the filter cannot drift from the model) |

An invalid enum value returns `400` with the allowed values listed. `advisor`, `major` and `reason` are applied in the student query; `scheduleStatus` and `pendingRequestType` come from other collections, so they are applied to the built rows (fine at this scale).

**List row:** `_id`, `studentId`, `fullName`, `email`, `major`, `currentSemester`, `isActive`, `advisor` (`{ _id, fullName, email }` or `null`), `advisingReasons` (array of labels), `scheduleStatus`, `pendingRequestTypes`, `workflowStatus`, `blockingStep`, `lastUpdatedAt`.

**Details (`/:id`):** the list row plus `gpa`, `academicStanding`, `faculty`, `isTransfer`, `transferNote`, `schedule` (`{ _id, status, academicTerm: { academicYear, season }, courseCount, readyForReviewAt, updatedAt }` or `null`) and `pendingRequests` (`[{ _id, type, reason, course: { canonicalCode, title }, createdAt }]`). Later requirements (54 academic history, 57 preferences, 59 allowance and bachelor-project eligibility, 61 mandatory candidates) add their own sections to this response.

### 3d.3 Derived values
- **Advising reasons (derived, not stored):** Probation = `academicStanding === "Probation"`; Transfer = `isTransfer`; Undeclared major = `major` is null; Unattended courses = latest transcript outcome is unattended; More than two failed courses in a season = more than two `failed` entries on one transcript term. The last two filter as `reason=unattended` and `reason=failed_season`.
- **Workflow status and blocking step** (`utils/workflowStatus.js`, derived on every request, never stored on `User`): any pending override gives **Change Request Pending** (blocking step: advisor decision on the override request); otherwise no schedule gives **Not Started**; schedule `draft` gives **Draft**; `ready_for_student_review` gives **Ready for Student Review**; `processed` gives **Processed** (blocking step "None"). **Not derivable yet (Sprint 2 data):** Pending Approval, Awaiting Payment Choice, Deferred to Next Installment, Ready to Process, Reopened. Extend `deriveWorkflowStatus` when those models exist.
- **Latest schedule** = the student's `StudentSchedule` with the newest `updatedAt` (one per student per term).
- **`lastUpdatedAt`** = the latest of the student's own `updatedAt`, their latest schedule's `updatedAt` and their pending overrides' `updatedAt`. **Assumption:** falling back to the student's `updatedAt` when there is no schedule or request is not in the spec.

### 3d.4 Known gaps
- **Frontend not built.** Needs an advising-students page (table, search box, filters, "My assigned students" button) and a details page with its own way back to the list; see section 9 rules. It also needs the same dev token-paste input the other dashboards use until a login page exists.
- **`reason=transfer` returns nothing against the current seed** (no seeded student has `isTransfer: true`).
- **`scheduleStatus` and `pendingRequestType` show only `not_started`/empty against the current seed** unless a `StudentSchedule` or `OverrideRequest` is created for a student.
- **Not run against the database by the author:** verified by syntax check, app import and a unit check of the status derivation only (the dev machine could not reach Atlas; see section 7). Run the checklist in 3d.5.

### 3d.5 Manual test checklist (Postman, advisor token: `ahmed.advisor@guc.edu.eg` / `Password123!`)
1. `GET /api/advising-students`: 10 students sorted by `studentId`, including ones assigned to other advisors; Lina Hossam has `advisor: null`; Seif and Ziad have `isActive: false`.
2. `?q=nora`: Nora Nabil only; `?q=64-123`: Nora and Karim; `?q=zzz`: empty; `?q=%20`: all 10; `?q=.*`: empty, no crash; 101-character `q`: 400.
3. `?advisor=me`: Nora, Adam; `?advisor=none`: Lina; `?advisor=abc`: 400.
4. `?major=none`: Nora, Karim, Farah; `?major=CS`: Yassin, Adam, Seif, Ziad; `?major=Math`: 400 listing allowed values.
5. `?reason=probation`: Karim, Maya, Jana, Ziad; `?reason=undeclared_major&advisor=me`: Nora (combined); `?reason=probation&q=a`: combined with search.
6. `?scheduleStatus=not_started`: everyone until schedules exist.
7. `GET /:id` for Karim (use `_id`, not `studentId`): 200, advisor Mariam (opened by Ahmed), `advisingReasons: ["Probation"]`, `workflowStatus: "Not Started"`, `schedule: null`, `pendingRequests: []`.
8. `GET /abc`: 404; a valid but unknown id: 404; the `_id` of a normal student: 404.
9. Guards: no Authorization header gives 401; a student token gives 403; `laila.advisor@guc.edu.eg` (not in the advising system) gives 403 "This advisor is not in the advising system."; coordinator token gives 403.
10. Create a pending `POST /api/overrides` as an advising student with an assigned advisor, then re-open that student with the advisor token: `pendingRequests` has one item and `workflowStatus` is `Change Request Pending`; `?pendingRequestType=capacity` includes them.

---

## 3e. Student directory (coordinator/admin): `/api/students` (Reqs 6-9 backend)

`GET /api/students` is protected by `authenticate` and `requireRole("coordinator", "administrator")`. It returns both student types, sorted by student ID, with full name, email, student ID, student type, major, current semester, assigned advisor (name/email/id or null), academic standing, account activity, workflow status, blocking step and `lastUpdatedAt`. No new fields or collections are stored; workflow values are derived from `StudentSchedule` and pending `OverrideRequest` records.

Optional query parameters implement Reqs 7-8 and combine with AND semantics: `q` searches student ID, full name and email (case-insensitive substring; special regex characters are escaped; max 100 characters); `studentType=normal|advising`; `advisor=<ObjectId>|none`; `major=CS|DMET|none`; `currentSemester=1..10`; `academicStanding=Probation|Good Academic Standing`; `workflowStatus=<valid status>`; `blockingStep=<exact derived label>`; and `accountStatus=active|inactive`. Blank parameters are ignored. Repeated/non-string parameters, invalid enum values, malformed advisor IDs, invalid semesters, and overlong values return 400. Workflow filter accepts the full statuses in the requirements, while only statuses derivable from current schedule/request data can currently match rows. Workflow and blocking-step filters run after row derivation; student fields and text search are applied in the database query.

For advising students, the existing derivation produces Not Started, Draft, Ready for Student Review, Change Request Pending or Processed from available records. For normal students, no schedule means Not Started; an existing standard schedule means Schedule Assigned. Swap Request Open, Swap Completed, Swap Withdrawn and Swap Expired require the later swap-request data model, which does not exist yet.

`lastUpdatedAt` is the latest of the selected schedule's `updatedAt` and any pending override request's `updatedAt`. It is `null` when neither workflow record exists. General student account `updatedAt` is intentionally excluded so profile changes do not make workflow activity look newer.

`GET /api/students/:id` implements the backend data retrieval for Req 9. It accepts a student document ObjectId, supports either student type, and returns the directory row plus faculty, GPA, transfer details, deactivation time, populated `advisorHistory` (advisor and assigning-staff name/email, assignment and unassignment timestamps), latest schedule summary (including term and standard group where applicable), scheduling preference summary, and pending override request summaries. Malformed and unknown IDs both return 404. The same coordinator/administrator guard applies. The coordinator/administrator directory and detail screens are implemented in the client at `/staff/students` and `/staff/students/:studentId` (see section 9.4).

Files: `controllers/students.controller.js`, `routes/students.routes.js`, `utils/workflowStatus.js`, mounted in `app.js`. Postman checks for list/search/filters/details, both allowed roles, denied roles, both student types, and status/timestamp derivation are pending.

## 3f. Account activation and deactivation (Req 10)

`PATCH /api/users/:id/account-status` is restricted to administrators and accepts `{ "isActive": true|false }`. It only updates the existing user document, preserving schedule, academic and other history. Deactivation records `deactivatedAt` and `deactivatedBy` and increments `tokenVersion`, so previously issued tokens stay invalid even after reactivation. Reactivation clears the deactivation audit fields. The handler rejects non-boolean values, malformed/unknown IDs, self-deactivation, and deactivation of the last active administrator. The response returns the updated user through `toJSON()` (password hash excluded). Repeating the current status is idempotent. Postman verification is pending.

Files: `controllers/users.controller.js`, `routes/users.routes.js`, mounted in `app.js` as `/api/users`.

## 3g. Advisor management and student advisor view (Reqs 11-15)

Backend implementation is in `controllers/advisors.controller.js`, `controllers/students.controller.js`, `routes/advisors.routes.js`, `routes/students.routes.js`, and `utils/notifyUser.js`; `/api/advisors` and `/api/notifications` are mounted in `app.js`. Coordinator advisor-management routes require `authenticate` and `requireRole("coordinator")`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/advisors` | List advisor accounts with membership status |
| GET | `/api/advisors/lookup?email=` | Validate a GUC staff email and find an existing advisor account; returns name, status and assigned-student count |
| POST | `/api/advisors` | Add an existing active advisor account to the advising system by `{ "email": "..." }`; no account is created |
| POST | `/api/advisors/remove` | Remove an advisor by `{ "email": "..." }`; blocked while assigned students remain |
| PUT | `/api/students/:id/advisor` | Assign/reassign an advising student by `{ "advisorId": "<advisor ObjectId>" }` |
| GET | `/api/students/advising` | Coordinator list of advising students and populated advisor history |
| GET | `/api/students/me/advisor` | Advising student reads their own assigned advisor's name, email and assignment time |
| GET | `/api/auth/me` | Existing self-profile route also returns the student's populated advisor name/email |

Assignment/reassignment updates only the student's current advisor and `advisorHistory`: the previous open history entry is closed with `unassignedAt`, and a new entry records advisor, `assignedAt` and `assignedBy`. It does not update schedule, requests or plans. The coordinator/admin student detail response (`GET /api/students/:id`) includes populated advisor history for verification. The coordinator-facing UI is described in section 9.3.

Adding/removing an advisor creates an in-app notification and attempts an email to that advisor. Assignment/reassignment creates in-app notifications and attempts email to both the new advisor and student. `notifyUser` reports mail outcome in the action response; a mail failure is logged and does not undo the saved change. With `NODE_ENV=development` and no `SMTP_HOST`, `config/mailer.js` uses an Ethereal test inbox and returns preview URLs; this does not deliver to real GUC inboxes. Real delivery requires valid SMTP configuration in `server/.env`.

**Verification snapshot:** Postman responses have confirmed advisor assignment/reassignment, populated history (including closed and open entries), in-app notifications, successful Ethereal email preview generation for reassignment, and Req 15 advisor name/email visibility to the advising student. Actual SMTP inbox delivery is not verified. Removal while an advisor has assigned students returns 409 by team policy; reassign those students first.

## 4. Auth system

### 4.1 Endpoints (all under `/api/auth`)

| Method | Path | Guards | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/login` | none | `{ email, password }` (strings) | `200 { token, user }` | `400` missing/non-string credentials, empty password, or non-GUC email; `401` unknown email or wrong password; `403` correct password but `isActive=false` |
| POST | `/forgot-password` | none | `{ email }` | `200 { message }` with the same generic response for an active, unknown, or deactivated account | `400` invalid/non-GUC email; unexpected server errors only |
| POST | `/reset-password` | none | `{ email, code, newPassword }` | `200 { message: "Password reset successfully. You can now sign in." }` | `400` invalid email/code, expired/used/exhausted code, or password-policy failure |
| POST | `/logout` | `authenticate` | none | `200 { message: "Logged out successfully." }` | 401/403 from `authenticate` |
| GET | `/me` | `authenticate` | none | `200 { user }`; students also receive `scheduleStatus` and `scheduleStatusLabel`, and advising students receive populated advisor name/email when assigned | 401/403 from `authenticate`; 404 only if the authenticated user disappears between middleware and controller |

`user` in responses is `user.toJSON()` (no `passwordHash`, `__v`, or `id`; **includes `_id`, `role`, `permissionRole`**, and the role-specific fields).

### 4.2 Login flow (`auth.controller.js`)
1. Validate body types. 2. Normalize email (`trim().toLowerCase()`). 3. `User.findOne({ email }).select("+passwordHash")`. 4. **Always run exactly one bcrypt compare**: if the user does not exist, compare against a module-level `DUMMY_HASH` (`bcrypt.hashSync("not-a-real-password", 12)`, computed once at import, ~250 ms startup cost) so response time does not reveal whether an email exists. 5. Wrong/unknown gives the same 401 message. 6. Only after the password is verified: if `!isActive` then 403 (so deactivation status is only revealed to someone with the credentials). 7. Sign JWT `{ sub: user._id.toString(), tv: user.tokenVersion }` with `JWT_SECRET`, `expiresIn: process.env.JWT_EXPIRES_IN || "1d"`. 8. `User.updateOne({_id}, {$set:{lastLoginAt}})` (skips validation so a bad record cannot block login) and mirror it in memory. 9. Return `{ token, user: user.toJSON() }`.

`getJwtSecret()` throws a 500-tagged Error (`error.statusCode = 500`) if `JWT_SECRET` is missing.

### 4.3 Password-reset flow (`PasswordResetOTP.js`, `email.service.js`)
- `POST /forgot-password` accepts only `@guc.edu.eg` and `@student.guc.edu.eg` addresses. It always gives the same success message for validly formatted active, unknown, and deactivated accounts to reduce account enumeration.
- An active user receives a cryptographically generated six-digit code. Only its bcrypt hash is stored. A code expires after 10 minutes, starts with five attempts, is single-use, and has a 60-second resend cooldown. Issuing a new code consumes every older unused code for that user.
- A failed delivery removes the just-created reset record. In non-production without `SMTP_HOST`, Nodemailer's JSON transport is used and the development-only code is logged. In production without mail configuration, the mail service throws a 503-tagged error; the controller removes the unusable code and retains the generic anti-enumeration response.
- `POST /reset-password` requires 8-128 characters containing uppercase, lowercase, a number, and a special character. Wrong codes decrement `attemptsRemaining`; the fifth failure consumes the record. Successful consumption is conditional/atomic, updates the password hash, increments `tokenVersion` to revoke existing sessions, and consumes any remaining codes.
- `expiresAt` has a MongoDB TTL index for eventual cleanup. Authorization never depends on TTL cleanup timing because queries also require a future `expiresAt`, `consumedAt: null`, and attempts remaining.

### 4.4 Logout
`User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } })`. Every token issued earlier (all devices) becomes invalid because `authenticate` compares `payload.tv` against the stored `tokenVersion`.

### 4.5 Profile (`GET /me`)
- Reloads the authenticated user rather than trusting a client-supplied id, so a user can only view their own profile.
- Populates `advisor` with only `fullName` and `email`.
- For students, fetches the latest `StudentSchedule` by `updatedAt` and adds a stable machine value (`scheduleStatus`) plus a human-readable `scheduleStatusLabel`. When no schedule exists, normal students show `Not assigned` and advising students show `Not started`.

### 4.6 Middleware (`middleware/auth.js`)
- **`authenticate`:** `Authorization: Bearer <token>` (regex `^Bearer\s+(.+)$`, case-insensitive) else `401 "Authentication required."`. Missing `JWT_SECRET` goes to `next(error)` with status 500. `jwt.verify` failure gives `401 "Invalid or expired token."`. Payload must be an object with string `sub` and integer `tv`, else the same 401. Loads `User.findById(sub)` (as the base model, so the correct discriminator document is returned); missing user or `tokenVersion !== tv` gives 401; then `!isActive` gives `403 "This account is deactivated."`. On success sets `req.user` (a full Mongoose document) and calls `next()`. Since account deactivation also increments `tokenVersion`, bearer tokens issued before deactivation now fail with 401; the 403 inactive-account branch remains a guard for any inactive account with a current token version.
- **`requireRole(...allowedRoles)`:** compares `req.user.permissionRole` against the allowed list; `403 "You do not have permission to do this."` if not present. **Pass permission roles** (`"normal_student"`, `"advising_student"`, `"advisor"`, `"coordinator"`, `"administrator"`), not DB `role` values.
- **`requireAdvisorInSystem`:** requires `req.user.role === "advisor"` and `inAdvisingSystem === true`, else `403 "This advisor is not in the advising system."`. Use it after `authenticate` on advisor-only routes.

### 4.7 Standard route-guard patterns
```js
router.get("/x", authenticate, requireRole("coordinator", "administrator"), handler);
router.get("/y", authenticate, requireRole("advisor"), requireAdvisorInSystem, handler);
router.get("/z", authenticate, requireRole("advising_student"), handler);
```

### 4.8 JWT details
- Payload: `{ sub: "<userId string>", tv: <int>, iat, exp }`. Lifetime from `JWT_EXPIRES_IN` (currently `10d` in `.env`; recommended `1d` to `2d`).
- Client stores the token under `localStorage.auth_token`; the shared Axios interceptor sends `Authorization: Bearer <token>`. No cookies.

### 4.9 Frontend authentication/profile implementation
- `AuthProvider` restores a stored session through `/auth/me`, exposes login/logout/profile refresh, and clears rejected sessions. `ProtectedRoute` handles session loading, authentication, and role checks; `PublicOnlyRoute` keeps authenticated users out of the login screen.
- `/login` has GUC-domain validation, accessible error/status feedback, password visibility control, and role-aware redirects. There is no sign-up UI.
- `/forgot-password` is a three-state flow: request code, enter code/new password, and success. It includes a resend countdown, six-digit input constraints, live password-policy checks, confirmation matching, and routes back to sign-in.
- `/profile` displays common account fields for every role. Student profiles additionally show student ID, student type, major, current semester, academic standing, schedule status, and the assigned advisor for advising students.
- The responsive application shell and sidebar are generated from `permissionRole`; unauthorized role routes redirect to `/profile`. Logout calls the backend, clears the local session even if that request fails, and shows a one-time confirmation on the login screen.

---

## 5. Seed data (`npm run seed`, file `server/src/seed/seed.js`)

- Connects, **deletes ALL documents in `users`**, recreates everything, disconnects. Other collections untouched.
- Shared dev password for **every** account: **`Password123!`**
- Recommended (may not be applied yet): first lines of `seed()` should throw if `NODE_ENV === "production"`.
- Output counts: 10 advising students, 2 normal students, 6 advisors, 1 coordinator, 1 administrator.

### Staff
| Name | Email | Role | Notes |
|---|---|---|---|
| Mina Coordinator | mina.coordinator@guc.edu.eg | coordinator | |
| Nadia Administrator | nadia.admin@guc.edu.eg | administrator | |
| Ahmed Advisor | ahmed.advisor@guc.edu.eg | advisor | index 0, inAdvisingSystem true |
| Mariam Advisor | mariam.advisor@guc.edu.eg | advisor | index 1, true |
| Omar Advisor | omar.advisor@guc.edu.eg | advisor | index 2, true |
| Salma Advisor | salma.advisor@guc.edu.eg | advisor | index 3, true |
| Youssef Advisor | youssef.advisor@guc.edu.eg | advisor | index 4, true |
| Laila Advisor | laila.advisor@guc.edu.eg | advisor | index 5, **inAdvisingSystem false** (to demo req 11); no students assigned |

Advisors in the system get `addedAt = now`, `addedBy = coordinator`.

### Advising students (`studentType: "advising"`, faculty MET)
| Name | Email | Student ID | Sem | Major | GPA | Standing (derived) | Active | Advisor idx |
|---|---|---|---|---|---|---|---|---|
| Nora Nabil | nora.nabil@student.guc.edu.eg | 64-12345 | 3 | null | 3.42 | Good | yes | 0 (Ahmed) |
| Karim Samir | karim.samir@student.guc.edu.eg | 64-12346 | 3 | null | 3.71 | Probation | yes | 1 (Mariam) |
| Farah Tarek | farah.tarek@student.guc.edu.eg | 65-22341 | 4 | null | 2.85 | Good | yes | 2 (Omar) |
| Yassin Adel | yassin.adel@student.guc.edu.eg | 65-22342 | 5 | CS | 3.69 | Good (boundary) | yes | 3 (Salma) |
| Maya Hany | maya.hany@student.guc.edu.eg | 66-32341 | 5 | DMET | 3.70 | Probation (boundary) | yes | 4 (Youssef) |
| Adam Fady | adam.fady@student.guc.edu.eg | 66-32342 | 6 | CS | 3.15 | Good | yes | 0 |
| Jana Wael | jana.wael@student.guc.edu.eg | 67-42341 | 7 | DMET | 3.92 | Probation | yes | 1 |
| Seif Ashraf | seif.ashraf@student.guc.edu.eg | 67-42342 | 8 | CS | 3.28 | Good | **no** | 2 |
| Lina Hossam | lina.hossam@student.guc.edu.eg | 68-52341 | 9 | DMET | 3.61 | Good | yes | **none** (to demo req 14) |
| Ziad Mostafa | ziad.mostafa@student.guc.edu.eg | 68-52342 | 10 | CS | 3.75 | Probation | **no** | 4 |

Students with an advisor get `advisorHistory: [{ advisor, assignedAt: now, assignedBy: coordinator }]`. Inactive students get `deactivatedAt = now`, `deactivatedBy = administrator`.

### Normal students (`studentType: "normal"`)
| Name | Email | Student ID | Sem | Major | GPA |
|---|---|---|---|---|---|
| Nora Normal | nora.normal@student.guc.edu.eg | 69-62341 | 3 | null | 2.95 |
| Hassan Normal | hassan.normal@student.guc.edu.eg | 69-62342 | 6 | CS | 3.55 |

Quick login tests: coordinator, advising student (`permissionRole` should be `advising_student`), inactive (Seif/Ziad give 403 with the right password, 401 with the wrong one).

**Not yet seeded:** courses, electives, academic terms, or course offerings. These were created manually through Postman during course-offering testing (see 3c.5) rather than via a seed script. A real course/term seed is still the remaining part of Step 4 (see roadmap).

---

## 6. Design decisions, rationale, and known caveats

### 6.1 Decisions made and reviewed (do not reverse without a strong reason)
| Decision | Rationale |
|---|---|
| Full user schema now (not minimal-and-grow) | Evaluation DB fixes required fields; adding required fields later invalidates seed data and tests |
| Single `users` collection + discriminators | See section 2 |
| `studentType` data field + `permissionRole` virtual | Req 4/6/8 treat student type as a filterable attribute alongside other student fields; "all students" stays one query |
| Stored + derived `academicStanding` | Evaluation DB reads it; req 8 filters it; virtuals cannot be queried |
| `isActive` flag for deactivation/enrollment status | Req 10 forbids deleting history; Evaluation DB "enrollment status (active/inactive)" mapped to it |
| `currentSemester` also serves as "study group" | Evaluation DB says "study group (1st, 2nd, 3rd, 4th semester, etc.)" |
| `tokenVersion` for logout | Simple stateless revocation; logout signs out all devices |
| `advisorHistory` embedded in the student | Small array; updated atomically with `advisor`; needed for audit (req 14, 123) |
| `updateOne` (not `save()`) for `lastLoginAt` and logout | Skips validation so an invalid legacy record can never block auth |
| Dummy-hash bcrypt compare on unknown email | Equalizes timing to avoid account enumeration |
| 403 for deactivated only after the password is verified | Does not reveal account status to someone without credentials |
| `remainingCapacity` as a virtual on offering slots, never stored | Matches spec's "system-calculated"; cannot drift from `maxCapacity`/`assignedCount` |
| `eligibleGroups.major` must match the course's `majorScope` (unless `"BOTH"`) | Confirmed decision between 2A and 2B; prevents, e.g., a CS-only course having a DMET eligible group |
| Unpublish does not yet check for active/processed schedules | Deliberately deferred: the `Schedule` model (reqs 28-30) doesn't exist yet. `TODO` left in code, documented in `docs/schema-agreement.md` |

An external "brutal honesty" review once suggested merging `studentType` into role and removing stored standing. **Both suggestions were re-checked against the spec and rejected as wrong.** Do not re-propose them without new evidence.

### 6.2 Defaults chosen by the team that are NOT in the spec
- Last active administrator cannot be deactivated; a user cannot deactivate themselves.
- Advisor removal blocked while the advisor has assigned students.
- `lastLoginAt` and `transferNote` fields.
- `creditHours` equals the curriculum's Total Hours (the only per-course hours figure on the sheet). English/German courses list a single figure ("2 Hours"/"4 Hours") and are stored as `lectureHours`.
- Elective/Seminar `xxxx` rows are degree-plan slots, not catalogue courses; they are never stored in `courses`.
- Per-major semesters are modelled as a default `recommendedSemester` plus an optional `majorSemesterOverrides` map (only `DMET 502` needs it today).
- An offering update that would silently drop a slot with `assignedCount > 0` is blocked, the same as an explicit delete â€” not explicitly in the spec for req 25, but added as a direct consequence of the req 26 rule so `PUT` can't be used to bypass it.

### 6.3 Known gap: `academicStanding` can go stale
Only `save()`/`create()` and `findOneAndUpdate`/`findByIdAndUpdate` keep standing in sync. `Student.updateOne(...)`/`updateMany(...)` with `gpa`, `bulkWrite`, `replaceOne`, edits through the base `User` model, and manual Atlas edits do **not**. Currently harmless: nothing in the code edits GPA (the seed uses `create`). **Rule for agents: change GPA only via `student.gpa = x; await student.save()` or `Student.findOneAndUpdate(...)` using the `Student` model.** A fix (register the same hook for `["findOneAndUpdate","updateOne","updateMany"]` via one shared function) was designed but deliberately deferred; apply it if any feature starts editing GPA with `updateOne`/`updateMany`.

---

## 7. Environment (`server/.env`, never commit, never paste real values into chats)

| Key | Purpose | Notes |
|---|---|---|
| `PORT` | API port | `5001` in the current development setup (`5000` code fallback) |
| `CLIENT_ORIGIN` | CORS origin | `http://localhost:5173` |
| `MONGO_URI` | Atlas connection | must include `/university_scheduling` before the `?`; password was leaked in an earlier chat and **must be rotated** (confirm done) |
| `JWT_SECRET` | JWT signing | required, else login throws 500 |
| `JWT_EXPIRES_IN` | token lifetime | currently `10d` (recommended shorter, `1d` to `2d`) |
| `SMTP_HOST` | SMTP server hostname | optional in development; required for real delivery and effectively required in production |
| `SMTP_PORT` | SMTP server port | defaults to `587` |
| `SMTP_SECURE` | TLS mode | set to the string `true` for implicit TLS (commonly port 465); otherwise false |
| `SMTP_USER` / `SMTP_PASS` | SMTP credentials | auth is attached only when `SMTP_USER` is present; keep both secret |
| `MAIL_FROM` | sender identity | defaults to `GUC Scheduling <no-reply@guc.edu.eg>` |

Client variable: `VITE_API_URL` overrides the shared Axios base URL; it defaults to `http://localhost:5000/api`. Only variables prefixed with `VITE_` are exposed to the browser, so never put mail, JWT, or database secrets there.

**Atlas on some Windows networks (known issue, seen on a phone hotspot):** a `mongodb+srv://` URI needs both an SRV and a TXT DNS lookup. Node's default resolver can fail SRV with `querySrv ECONNREFUSED`; `dns.setServers` in `server.js` and `seed/seed.js` fixes SRV, but TXT lookups may still be blocked or time out. If that happens, use the standard `mongodb://host1,host2,host3/university_scheduling?...` connection string from Atlas, which avoids DNS lookups. Also add your current IP under Atlas Network Access (it may change between networks).

Hygiene: the server `.env` is saved with Windows CRLF line endings (works with dotenv; use LF if odd trailing-`\r` bugs appear). Confirm `.env` files are in `.gitignore`. With no `SMTP_HOST`, development uses JSON transport and prints the reset code to the server console for local testing; it does not send a real email. Configure SMTP to verify actual inbox delivery before production deployment.

Commands (from `server/`): `npm run dev` (Node watch mode), `npm start`, `npm run seed`.

---

## 8. Requirements reference

### 8.1 Stakeholders (5)
Normal Student, Advising Student, Advisor, Coordinator, Administrator. Staff emails `@guc.edu.eg`; student emails `@student.guc.edu.eg`; only active accounts may log in; no sign-up.

### 8.2 Spreadsheet structure
Sheets: **Functional Requirements** (columns: Req No., Depends on, As a [stakeholder], I should be able to [action], Extra comments / advising rules you MUST follow, Sprint, Marks), **Non-functional Requirements** (grading rubric), **MET and DMET Curriculum**, **Evaluation DB**.

### 8.3 Sprint 1 requirements (46) and implementation status
Legend: DONE = implemented and tested; PART = partially; blank = not started.

| Req | Depends | Who | Action (short) | Marks | Status |
|---|---|---|---|---|---|
| 1 | n/a | all | Log in with GUC email + password | 5 | DONE |
| 2 | 1 | all | Reset password via OTP emailed to GUC email | 5 | DONE (SMTP-ready; development JSON transport verified end to end) |
| 3 | 1 | all | Log out | 5 | DONE |
| 4 | 1 | all | View own profile (students also: ID, type, major, semester, standing, assigned advisor, schedule status) | 5 | DONE (`GET /me` is self-only, populates advisor name/email, and returns the latest schedule status; complete responsive UI) |
| 5 | 1 | all | View in-app notifications, mark read | 5 | PART (recipient-scoped inbox UI, unread filter, individual/bulk mark-read controls, and advisor add/remove event creation implemented; browser empty states checked, but no notification records exist in the checked DB to exercise read actions; Postman verification pending) |
| 6 | 1 | Coord/Admin | List all students + workflow status (full name, email, student ID, type, major, semester, advisor, workflow status, blocking step, last update) | 4 | PART (backend and frontend implemented; browser/API verification pending, see 3e and 9.4) |
| 7 | 6 | Coord/Admin | Search student by ID, full name or email | 4 | PART (backend search and frontend form implemented; browser/API verification pending, see 3e and 9.4) |
| 8 | 6 | Coord/Admin | Filter by student type, advisor, major, semester, academic standing, workflow status, blocking step, account status | 4 | PART (backend filters and frontend controls implemented; browser/API verification pending, see 3e and 9.4) |
| 9 | 6,7 | Coord/Admin | Select a student from results to open details | 4 | PART (backend and frontend implemented at `/staff/students/:studentId`; browser/API verification pending, see 9.4) |
| 10 | 9 | Admin | Activate/deactivate user account (no history deletion) | 2 | PART (backend and administrator-only student detail action implemented; browser/API verification pending, see 3f and 9.4) |
| 11 | 1 | Coord | Add advisor by GUC email | 2 | PART (backend lookup/add endpoints implemented and exercised; coordinator UI `/coordinator/advisors` implemented, browser verification pending; see 3g and 9.3) |
| 12 | 1 | Coord | Remove advisor from advising system by email | 2 | PART (backend remove endpoint implemented; blocked while students remain assigned; same coordinator UI `/coordinator/advisors`, browser verification pending; see 3g and 9.3) |
| 13 | "11, 12" (cell is a corrupted date, `2026-11-12`) | Advisor | Receive email when added/removed | 2 | PART (email + in-app notification helper implemented; Ethereal preview observed for reassignment, but add/remove email preview and real SMTP delivery remain unverified; see 3g) |
| 14 | 11 | Coord | Assign/reassign advisor to advising student (history preserved) | 2 | PART (backend assignment tested in Postman; populated history shows closed previous and open current assignment; coordinator UI `/coordinator/advisor-assignments` implemented; preservation with non-empty schedule/requests/plans and browser verification pending; see 3g and 9.3) |
| 15 | 14 | Advising Student | View assigned advisor's name + email | 2 | DONE (advising student verified the assigned advisor name/email in Postman; client page `/student/advisor` implemented, browser verification pending; see 3g and 9.3) |
| 16 | 1 | Admin | Create academic term (registration + advising-season dates) | 2 | DONE (admin-only backend and administrator UI; database-backed browser verification pending) |
| 17 | 16 | Admin | Update academic term | 2 | DONE (admin-only backend and administrator UI; database-backed browser verification pending) |
| 18 | 1 | Admin | Create course in catalogue | 2 | DONE (admin-only backend and administrator form; validates curriculum fields and derives credit hours; see 3b) |
| 19 | 1 | Admin | View catalogue + course details | 2 | DONE (admin-only list/search/details UI backed by list/detail endpoints) |
| 20 | 19 | Admin | Update course | 2 | DONE (admin-only editor; backend re-validates prerequisites and code changes) |
| 21 | 19 | Admin | Delete course | 2 | DONE (admin-only UI with confirmation; backend blocks prerequisite dependents) |
| 128 | 18 | Admin | Bulk import courses from CSV | 2 | PART (administrator-only server and client upload UI implemented; browser/API verification pending; see 3b.6) |
| 22 | 16,18 | Admin | Create course offering with lecture/tutorial/lab slots | 2 | DONE (admin-only create; validates slot shapes; blocks same-room/instructor timetable clashes within the offering; enforces `eligibleGroups.major` against the course's `majorScope`; checks the course's `offeringSeason` against the term's `season`; tested end-to-end against real Course/AcademicTerm data â€” see 3c) |
| 23 | 1 | Admin | View offerings for a term, open one | 2 | DONE (admin-only list-by-term and get-one; both populate `course`/`academicTerm`/`instructors`; tested end-to-end â€” see 3c) |
| 25 | 23 | Admin | Update offering or a slot | 2 | DONE (admin-only; re-runs the season check, majorScope check, and clash detection as relevant fields change; blocks shrinking a slot's capacity below its `assignedCount`; blocks dropping an assigned slot via update â€” see 3c) |
| 26 | 23 | Admin | Delete offering or a slot | 2 | DONE (admin-only; delete whole offering or one slot; blocked while the affected slot(s) have `assignedCount > 0`; blocks deleting an offering's last remaining slot â€” see 3c) |
| 27 | 16,26 | Admin | Publish/unpublish offerings for a term | 2 | DONE (admin-only; sets/clears `isPublished`, `publishedAt`, `publishedBy`. **Known gap:** unpublish does not yet block on active/processed schedules â€” see 3c.3) |
| 28 | 26 | Coord | Create standard schedule template (normal students) by major, semester, study group | 2 | PART (coordinator-only backend and `/coordinator/schedule-groups` UI; validates published offerings, term, eligibility, slot references and clashes; Postman/browser verification pending) |
| 29 | 27 | Coord | Update standard template | 2 | PART (coordinator-only partial update API and UI; blocks edits while students are assigned; Postman/browser verification pending) |
| 30 | 27 | Coord | Assign/reassign normal students to a standard group | 2 | |
| 31 | 1 | all | View weekly schedule (course code/name, lecture/tutorial/lab times + locations) | 5 | |
| 32 | 30 | Students | View registered courses, credit hours, total | 2 | |
| 33 | 30 | Students | Select registered course to see slot details | 2 | |
| 34 | 30,31 | Normal Student | View eligible destination groups + weekly schedules for whole-schedule swap (read only in Sprint 1) | 2 | |
| 49 | 30 | Students | Download/print processed schedule | 2 | |
| 50 | 1 | Advisor | View list of advising students | 2 | PART (backend DONE: any advisor in the advising system lists all advising students with assigned advisor, workflow status, blocking step and last update; frontend not built; see 3d) |
| 51 | 49 | Advisor | Search advising student by ID/name/email | 2 | PART (backend DONE: `?q=`; frontend not built; see 3d) |
| 52 | 49 | Advisor | Filter by advisor, major, advising reason, schedule status, pending-request type | 2 | PART (backend DONE, combinable, "my students" via `advisor=me`; reasons now include probation, transfer, undeclared major, unattended, and more than two failed courses in a season; frontend not built; see 3d) |
| 53 | 49,50,51 | Advisor | Open an advising student's details | 2 | PART (backend DONE: profile, advisor, reasons, schedule, pending requests; later reqs 54-61 add sections; frontend not built; see 3d) |
| 54 | 1 | Adv Student/Advisor/Coord | Academic history: completed (with grades), current, remaining courses | 3 | PART (advising-student API and page, plus advisor/coordinator/administrator staff page; API checked against seeded Nora/Karim/Farah transcripts; browser click-through not run in this session) |
| 55 | 53 | same | Pick attended academic year, view transcript | 3 | PART (year query on `/api/academic-history`; attended years only; API year filter checked) |
| 56 | 54 | same | Download transcript as PDF | 3 | PART (`pdfkit` download for the selected year, or all attended years when none is selected; API returned a `%PDF` body) |
| 57 | 31 | Advising Student | Submit/update scheduling preferences before advising deadline | 2 | PART (backend and advising-student page implemented; Postman checked per user report; browser save, edit, ranking, note, all six preference types, reload persistence, and restoration of test data verified; requires a term with an open advising deadline) |
| 58 | 52,56 | Advisor/Coord | View submitted preferences while drafting schedule | 2 | PART (staff student lookup/search and details UI displays the preference summary for advisor/coordinator; verified against DB with Nora's saved preference and Karim's empty state; no draft schedule editor/API exists, so preferences are not yet embedded in an editing workflow; Postman verification pending) |
| 61 | 53 | Advisor/Coord | View failed + unattended courses as mandatory-course candidates | 2 | PART (staff academic-history detail lists latest failed and unattended courses that were not later passed; API checked for Karim and Farah) |
| 89 | 1 | Advising Student | View wallet balance + transaction history | 2 | PART (advising-student API and wallet page implemented; Postman checked per user report; browser page and local read request showed 0 EGP and no transactions; payment/refund transaction creation belongs to later requirements) |
| 128 | 18 | Admin | Bulk import courses from CSV | 2 | PART (administrator-only server and client upload UI implemented; browser/API verification pending; see 3b.6) |

(Req 24 "duplicate offerings from a previous term" is Sprint 2.)

### 8.4 Sprint 2 requirements (82), grouped
- **Normal-student swaps:** 35 submit swap request, 36 view open eligible, 37 complete swap, 38 view mine, 39 withdraw. Swap = whole-schedule group-for-group exchange; statuses Schedule Assigned, Swap Request Open, Swap Completed, Swap Withdrawn, Swap Expired.
- **Slot-change requests (advising students):** 40 submit, 41 view, 42 withdraw; 43 to 46 list/search/filter/open (Advisor/Coord); 47 compare alternatives/seats/clashes; 48 approve/reject.
- **Advising schedule building:** 24 duplicate offerings from a previous Winter/Spring/Summer term; 59 advising reason + allowance + bachelor-project eligibility; 60 add bachelor project (Winter or Spring); 62 create open draft; 63 pick mandatory courses; 64 to 69 mandatory-course removal request/approval flow; 70 to 72 other eligible courses add/remove; 73 credit-hour counters; 74 save draft; 75 to 78 assign/change/remove slots; 79 validation issues; 80 mark Ready for Student Review; 81 process; 82 reopen with reason.
- **Extra credit hours + payments:** 83 request extra hours; 84 to 87 coordinator list/search/filter/decide; 88 student views approved request; 90 pay now vs add to next installment; 91 wallet or third-party gateway; 92 confirm deferral; 93 retry failed payment; 94 receipt/confirmation; 95 status/decision history; 96 withdraw; 97 student payment history; 98 to 101 financial records list/search/filter/open; 102 refund/cancel deferred charge; 127 export financial records.
- **Graduation plans / exit exams:** 103 to 107 create/update/delete/save-draft/submit plan; 108 request exit exam (exactly one remaining failed course that cannot be repeated); 109 decide exit exam; 110 to 113 view/filter/search/accept-reject plans; 114 student views accepted plan; 115 student views exit-exam status.
- **Integrations / notifications:** 116 OAuth third-party calendar sync; 117 schedule/swap/review/slot-change notifications; 118 warning email after 2 consecutive probation semesters; 119 to 121 advisor/coordinator notifications + advising-deadline reminders.
- **Dashboard / audit:** 122 coordinator pending-work dashboard; 123 history of schedule processing/reopening (shows staff role, so `role` must stay truthful); 124 filter; 125 search; 126 export.

### 8.5 Spec business rules to remember
- **Probation:** on the GUC scale, GPA **>= 3.70**. Probation students get **25% fewer hours than a normal student's allowance (decimals rounded up)** and **cannot receive extra hours** (req 59, 83). Open question: whether rounding applies to the allowance or the reduction.
- **Standard allowances (req 59):** 34 hrs for semesters 3-4, 30 for 5-6, 28 for 7, 24 from semester 8 onward. Max 34 total hours for non-probation students (req 83).
- **Advising reasons (req 59):** probation; more than two failed courses in a season; unattended courses; undeclared CS/DMET major; transfer from another major/university.
- **Bachelor-project eligibility:** all courses from semesters 1-6 complete plus all English courses including RPW; one or two failed courses from semesters 1-6 are still eligible if all English courses (including RPW) are complete.
- **Extra hours (req 83):** non-graduating-within-one-year students may add at most 3 hours above allowance; graduating within one year may add up to the 34-hour maximum. **Pricing:** repeated-course hours EGP 1,000 each; new-course hours EGP 800 each.
- **Workflow status is calculated automatically** from draft, pending approvals, settlement decision and processing actions; never manually selected by an advisor. Advising-student statuses: Not Started, Draft, Ready for Student Review, Change Request Pending, Pending Approval, Awaiting Payment Choice, Deferred to Next Installment, Ready to Process, Processed, Reopened. (Workflow status, blocking step, last update time, schedule status should be **derived from schedule data in later steps, not stored on `User`**.)
- **Deactivation** (req 10) never deletes academic, scheduling, or audit history.
- **Advisor reassignment** (req 14) preserves advisor history; advisor removal (req 12) preserves history.
- **Profile (req 4):** each user may view only their own profile.

### 8.6 Evaluation DB (data contract: must exist before evaluation)
- 10 advising students with: student ID, full name, GPA, faculty (MET), major (CS or DMET), academic standing (Probation or Good Academic Standing), study group (1st, 2nd, 3rd, 4th semester...), enrollment status (active/inactive)
- All CS and DMET courses
- 10 existing electives
- 5 existing advisors
- 1 existing coordinator
- 1 existing administrator

Current seed covers students/advisors/coordinator/admin. **Courses, electives, academic terms, and course offerings are not seeded yet** (the catalogue CRUD and offering CRUD both exist and are tested; the course seed is the remaining part of Step 4 and must insert in prerequisite order). Note: the seed has 6 advisors (5 active in system + 1 for demoing req 11); the evaluation needs at least 5. Some seed advising students have `major: null` (semesters 3 and 4); the Evaluation DB says major is CS or DMET, so consider whether evaluator-facing students should all have majors (open item).

### 8.7 Curriculum sheet (for the course-catalogue/CSV step)
Sheet "MET and DMET Curriculum". Per semester blocks (1st to 6th+, then majors). Columns: Course Code (prefix and number in separate cells, e.g. `CSEN | 102`), Course Title, Lecture Hours, Tutorial Hours, Lab Hours, Total Hours (some are `=SUM(...)` formulas), Prerequisite 1/2/3 (`X` means none). Note on sheet: 2 hours = 1 lecture. Quirks to clean when importing:
- `CHEMp`/`CHEMt` and `PHYSp`/`PHYSt` (p = lab practical, t = theory/tutorial) are uppercased by the schema to `CHEMP 102`, `CHEMT 102`, `PHYSP 301`, `PHYST 301`. They validate but read awkwardly; with lecture/tutorial/lab hours on the model they could be merged into one `CHEM 102` / `PHYS 301` course (open question 12).
- **`DMET 502` appears twice with the same code** (verified by script over 75 parsed course rows): semester 5 under "For DMET Major" (its Total Hours cell says `0`, but 2+2+2 = 6, a typo) and semester 7 under "For CSEN Major" (Total 6). Store one document with `recommendedSemester: 5` and `majorSemesterOverrides: { CS: 7 }`, and always derive total hours from the three components. `CSEN 502` (Theory of Computation) is CS-only, semester 5.
- **9 of 75 rows are elective/seminar placeholders** (prefix `CSEN/ DMET` or `DMET/ CSEN`, number `xxxx`: Elective I, Elective II, Seminar). They fail the course-code rules by design and are degree-plan slots; real electives (the Evaluation DB's 10) are ordinary `courseType: elective` courses with real codes.
- `DMET 703` lists the prerequisite `DMET603` (no space); the API normalizes it to `DMET 603`. Code cells can carry trailing spaces (`CSEN ` on CSEN 703).
- English (`AS 102`, `SM 101`, `CPS 402`, `RPW 401`) and German (`DE 101` to `DE 404`) courses give one figure ("2 Hours"/"4 Hours") and have no semester block; they need an assumed `recommendedSemester` (sheet says "usually semesters 1-4") and are stored with that figure as `lectureHours`.
- No 8th semester block listed (bachelor project is default semester 8 for non-advising students).
- Prerequisite cells use `X` as null.

### 8.8 Grading rubric (Non-functional, Sprint 3: out of 100)
- **UX (60):** Information Architecture 20 (sensible layout, little whitespace, no random buttons, correct menus); Feedback & Responsiveness 5; **Navigation is Reversible 5 (do NOT rely on the browser back button; 1 mark lost per non-reversible page)**; Learnability 5; Visibility 5; Efficiency 5; Design for Errors 10; Satisfaction 5.
- **UI (20):** UI elements symmetric/consistent 10; looks professional 10.
- **Smooth app flow (20):** up to 20 marks lost, 1 per previously completed requirement that no longer works. **Never break working earlier features.**
- UI/UX grading is subjective (assigned product manager).

---

## 9. Frontend notes
- Vite + React Router SPA with a shared Axios client. `api/axiosClient.js` defaults to `http://localhost:5000/api`, honors `VITE_API_URL`, and attaches the token from `localStorage.auth_token`.
- Implemented public pages: login, forgot/reset password, and health. Implemented protected pages: profile, student/advisor/coordinator dashboards, advising-student scheduling preferences and wallet, authenticated notification inbox, and advisor/coordinator/administrator lookup and detail pages for advising-student preferences; administrators also have course and academic-term pages.
- `AuthContext` owns session restoration, login, logout, and profile refresh. Route guards and the sidebar key off `user.permissionRole`, never raw user input or a pasted token.
- The responsive application shell provides reversible in-app navigation, mobile sidebar handling, loading states, and inline success/error feedback. New pages must preserve those patterns and must not rely on the browser back button.
- Dev ports: client `5173`, API `5001` in the current environment.

### 9.1 Frontend Design System & UI Consistency
The frontend uses a strict, lightweight **Notion-style** design system. To maintain visual consistency and achieve high marks on the UX/UI rubric, **you MUST use the predefined CSS variables and classes.** Do not hardcode HEX colors, custom border radii, or ad-hoc margins in individual components.

**Location of Design System Files:**
1. **`client/src/styles/tokens.css`**: The ultimate source of truth for the theme. It defines semantic variables for colors (`--bg-canvas`, `--text-primary`, `--border-subtle`), spacing (`--space-1` to `--space-6`), border-radius, and typography.
2. **`client/src/styles/base.css`**: Defines the global resets and shared utility classes. 

**Rules for Frontend Development:**
- **Colors:** Never use raw colors (e.g., `#fff` or `blue`). Always use the CSS variables from `tokens.css` (e.g., `var(--bg-surface)`, `var(--text-secondary)`, `var(--accent)`).
- **Cards & Layouts:** Use the `.card` class for any floating container or widget. It automatically applies the correct surface background, subtle border, and shadow.
- **Buttons:** Always use `.btn` coupled with `.btn-primary` (for primary actions) or `.btn-outline-primary` (for secondary). Do not write custom button CSS.
- **Badges:** Use `.badge` combined with `.badge-success`, `.badge-warning`, or `.badge-accent` for tags, statuses, or labels.
- **Spacing:** Use `var(--space-X)` for margins and padding instead of arbitrary pixel values like `15px`.
- **Calendar/Scheduling Colors:** Use `--session-lecture` (blue), `--session-tutorial` (brown), and `--session-lab` (green) to keep course blocks visually consistent across all dashboards.

### 9.2 Administrator course and term pages
- `/admin/courses` is the administrator-only course catalogue: searchable/filterable list, fetched course details, and create/update/delete actions.
- `/admin/courses/import` is the administrator-only CSV import screen linked from the catalogue and sidebar. It submits raw CSV, displays row-level server errors, and reports created/updated codes on success; browser verification is pending.
- `/admin/terms` is the administrator-only academic-term list and create/update form for registration, term, teaching, advising, and whole-schedule-swap dates.
- Administrator navigation and role-home redirect expose both pages; page navigation is in-app and reversible without browser history.
- These screens use the shared Axios client and display server validation/authorization errors inline. The client production build passes; live database-backed interaction still needs browser verification.

---

### 9.3 Advisor management pages (Reqs 11-15)
- `/coordinator/advisors` (`pages/ManageAdvisorsPage.jsx`, coordinator only): GUC email field with debounced `GET /api/advisors/lookup` that shows the advisor's full name, status and assigned-student count; Add (`POST /api/advisors`) or Remove (`POST /api/advisors/remove`, with confirmation, disabled while students are assigned) depending on status; table of all advisors whose rows fill in the email.
- `/coordinator/advisor-assignments` (`pages/AssignAdvisorsPage.jsx`, coordinator only): searchable advising-student table (`GET /api/students/advising`), detail panel with current advisor, dropdown of active in-system advisors (`GET /api/advisors`), Assign/Reassign (`PUT /api/students/:id/advisor`, confirmation on reassignment) and the advisor history timeline.
- `/student/advisor` (`pages/MyAdvisorPage.jsx`, advising students only): assigned advisor's name, `mailto:` GUC email and assignment date from `GET /api/students/me/advisor`, or an empty state.
- Sidebar entries: coordinator "Manage advisors" and "Assign advisors"; advising student "My advisor". Header titles are registered in `Layout.jsx`.
- Styling reuses `AdminPages.css` (page header, panels, forms, tables) plus `pages/AdvisorPages.css` for the person card, history timeline and `.alert-warning` (shown when an action saved but its notification email failed). Ethereal preview links are intentionally not shown in the UI.
- The client production build passes and the endpoints were checked with the seeded accounts; the pages themselves still need browser verification.

### 9.4 Student directory and student account controls (Reqs 6-10)
- `/staff/students` is available to coordinators and administrators. `/staff/students/:studentId` opens the selected student's details. Both routes use the existing role-aware `ProtectedRoute`; the directory link appears in the coordinator and administrator sidebars.
- `StudentDirectoryPage.jsx` calls `GET /api/students` with URL-backed query parameters for `q`, `studentType`, `advisor`, `major`, `currentSemester`, `academicStanding`, `workflowStatus`, `blockingStep`, and `accountStatus`. Search and filters are applied together; Clear all removes them. Advisor and blocking-step options are derived from the unfiltered list. The table shows the Req 6 fields plus academic standing and account activity.
- Selecting a row opens `StudentDetailsPage.jsx`, which loads `GET /api/students/:id`; its back link preserves the list's search and filter query. It displays profile/academic details, derived workflow, schedule and pending override summary, current advisor and advisor history.
- The account section is visible on student details. Only administrators see Activate/Deactivate. The control confirms the action, calls `PATCH /api/users/:id/account-status`, and updates the visible state with inline feedback. It only exposes status controls for student accounts reached through this directory; no separate staff-account directory is included.
- Styling is in `StudentDirectory.css` and uses `tokens.css`, shared `.card`, `.table`, `.badge`, `.btn`, `AdminPages.css`, and `AdvisorPages.css` conventions. Loading, error, empty, responsive table, focus, and confirmation states are included. The build and browser/API verification for Reqs 6-10 are pending.

## 10. Roadmap (vertical slices)

| Step | Scope | Reqs | Status |
|---|---|---|---|
| 1 | Scaffold: server, client, Atlas connection, `/api/health` | n/a | DONE |
| 2 | User model, login, logout, enriched self-only `/me`, role-aware auth/profile UI, seed | 1, 3, 4, 10 (partial) | **DONE, tested end to end across all five permission roles** |
| 3 | OTP password reset: `models/PasswordResetOTP.js`, `POST /forgot-password`, `POST /reset-password`, SMTP/JSON Nodemailer transport, hashed/expiring/single-use/attempt-limited codes, and session revocation after reset | 2 | **DONE, tested end to end** (real SMTP credentials remain deployment configuration) |
| 4 | Course catalogue: curriculum-grounded model and admin CRUD, plus requirement 128 CSV import | 18-21, 128 | CRUD backend and administrator frontend implemented; live catalogue UI/API verification pending. Requirement 128 server import and administrator upload UI implemented with row-level error display and transactional all-or-nothing writes; browser/API verification pending (section 3b.6). **Remaining:** browser verification and seed all CS/DMET courses + 10 electives from the curriculum in prerequisite order (Evaluation DB) |
| 4b | Academic terms: `models/AcademicTerm.js`, admin CRUD | 16-17 | Backend DONE, manually tested; administrator frontend DONE (production build passes, live UI/API verification pending) |
| 2B | Course offerings: model, CRUD, clash detection (within-offering only), majorScope enforcement, publish/unpublish | 22, 23, 25, 26, 27 | **DONE, tested end-to-end against real Course/AcademicTerm data (see 3c.5 for the full Postman checklist, all passing).** Two documented gaps remain for later steps: cross-offering clash detection (needs a shared lookup once schedules/more offerings exist) and the unpublish-vs-active-schedule guard (needs the Schedule model from reqs 28-30). Both have `TODO`s in code and are written up in `docs/schema-agreement.md` |
| 4A | Advising students (advisor view): `/api/advising-students` list, search, combinable filters, details; workflow status derived from schedules + overrides | 50-53 | **Backend DONE (see 3d, checklist 3d.5); frontend pending.** Transcript reasons `unattended` and `failed_season` are now included. Remaining: advising-students page + details page, and Sprint 2 workflow statuses |
| 5 | Notifications collection + list/mark read (use `notifications` collection, not User fields) | 5 | Backend APIs, advisor add/remove event creation, and inbox UI implemented at `/notifications`; browser empty/unread states checked; populated read-action and Postman verification pending |
| 5A | Advising student scheduling preferences, ranked by priority and editable before the term advising deadline | 57 | Backend and advising-student page implemented; Postman checked per user report; browser create/update/ranking/note/persistence flow verified against the DB; original record restored |
| 5B | Expose submitted preferences to advisor/coordinator during schedule preparation | 58 | Backend detail responses and staff student-search/details UI implemented at `/staff/student-preferences`; advisor and coordinator browser checks verified saved and empty preference states; schedule editor/API not present, so not integrated into draft editing; Postman verification pending |
| 5C | Advising student wallet balance and transaction history | 89 | Backend and student page implemented; Postman checked successfully per user report; transactions are read-only until payment requirements |
| 6 | Student directory and account controls: list, search, filters, details, student activate/deactivate | 6-10 | **Backend and frontend implemented** at `/staff/students`; browser/API verification pending (sections 3e, 3f, 9.4). |
| 7 | Advisor management: add/remove advisor by email, assign/reassign (writes `advisorHistory`), email on add/remove, student sees advisor | 11-15 | **Backend implemented; partial Postman verification recorded in 3g.** Coordinator advisor-management UI remains; verify add/remove email previews and real SMTP delivery, and req 14 preservation with existing schedule/requests/plans before marking remaining requirements complete. Req 15 is confirmed. |
| 8+ (tentative) | Standard schedule templates and assignment (28-30 — **can now build directly on the offerings from Step 2B**); schedule viewing (31-34, 49); advisor lists, transcripts, preferences, mandatory candidates, wallet (50-58, 61, 89); then Sprint 2 | | Req 28-29 backend and coordinator UI implemented; Postman and browser verification pending. |

Per-step checklist pattern: schema/model change, controller, route, mount in `app.js`, seed additions, manual Postman test, update this file.

---

## 11. Open questions / assumptions awaiting confirmation (ask the TA)
1. Student ID format: `^\d{2}-\d{4,5}$` assumed (sheet says "XX-XXXX" but example `64-12345`).
2. GPA scale 0.7 to 5.0: min/max range is an assumption (the 3.70 probation threshold IS in the spec).
3. Probation rounding (req 59): "25% less hours ... rounded up": is the allowance rounded or the reduction?
4. Req 118 "consecutive semesters": do Summer terms count?
5. "Study group" in the Evaluation DB assumed = `currentSemester` (supported by the spec wording, unconfirmed).
6. Advisor removal blocked while advisor has assigned students (team default).
7. "Enrollment status" assumed = `isActive` (single flag).
8. Whether Evaluation-DB advising students must all have a `major` (seed has some null at semesters 3 and 4).
9. Is `creditHours` = the curriculum's Total Hours (lecture + tutorial + lab)? Assumed yes; it is the only per-course hours figure on the sheet.
10. English/German courses give one figure and no semester: stored as `lectureHours`; which `recommendedSemester` should each get?
11. `DMET 502` is semester 5 for DMET and 7 for CS. Is a default semester plus `majorSemesterOverrides` acceptable to the evaluator, or is a single `recommendedSemester` per course expected?
12. Should `CHEMp`/`CHEMt` and `PHYSp`/`PHYSt` stay as four separate catalogue courses (current sheet reading) or be merged into `CHEM 102` and `PHYS 301` now that hours are modelled?
13. **Resolved 2026-10-11.** Req 25's "must not create a timetable conflict" is enforced across every offering in a term, not just within one offering's own slots — see 3c.3. A conflict is same day + overlapping time + (same room OR a shared instructor between the two offerings).

14. Reqs 50-53: should inactive advising students appear in the advisor's list? Currently yes (returned with `isActive: false`), because the spec says "all advising students".
15. Req 52 advising reasons "more than two failed courses in a season" and "unattended courses" are derived from `transcripts` (`reason=failed_season` and `reason=unattended`). They only match students who have those transcript outcomes.
16. Req 6/50 workflow statuses beyond Not Started, Draft, Ready for Student Review, Change Request Pending and Processed (Pending Approval, Awaiting Payment Choice, Deferred to Next Installment, Ready to Process, Reopened) depend on Sprint 2 models; `deriveWorkflowStatus` must be extended then.

Other spec quirks: req 13's "Depends on" cell is a corrupted date; reqs 35-37 (swaps) are Sprint 2, only the read-only view (req 34) is Sprint 1.

---

## 12. Conventions for agents editing this repo

- **Language/style:** ESM, 4-space indent, double quotes, semicolons, `async/await`. Relative imports must end in `.js`.
- **Controllers:** `export async function name(req, res, next)` with `try { ... } catch (error) { return next(error); }`. Respond JSON. Error body shape: `{ message: "..." }`. For controlled server errors set `error.statusCode`. Controllers that write to the DB map Mongoose errors with a local `toHttpError(error)` (see `courses.controller.js`) until `errorHandler.js` is confirmed to do it.
- **Validation:** validate and type-check `req.body` explicitly (as in `login`); never trust client-provided role/permission fields.
- **Queries:** use the right model (`Student` for student-specific updates). Use `.select("+passwordHash")` only when verifying passwords. Never return raw documents containing `passwordHash`; use `toJSON()`.
- **Any single-document lookup by id should be guarded with `mongoose.isValidObjectId(id)` before querying**, so a malformed id resolves to "not found" instead of throwing an uncaught `CastError` (500). See `services/courseLookup.js` and `offerings.controller.js` for the pattern.
- **Do not:** add sign-up, delete users, store plaintext secrets, change GPA with `updateOne`/`updateMany`, declare `role` as a schema field, merge `studentType` into `role`, set `creditHours` independently of the three hour fields, give `codePrefix` a default, re-add `courseFamily`/`isElectivePlaceholder`, store `xxxx` elective placeholders in `courses`, or let a client set `assignedCount` on a slot directly.
- **When adding a new router:** create `routes/<x>.routes.js` + `controllers/<x>.controller.js`, mount in `app.js` as `app.use("/api/<x>", xRoutes)` above `notFound`/`errorHandler`.
- **Seed:** when you add fields, update `seed.js` so evaluator-facing data stays valid; keep it repeatable.
- **Testing:** there is no committed automated test suite yet. Requirements 1-4 were verified through direct API checks plus browser testing against the seed data. Passing auth matrix: valid login for normal student, advising student, advisor, coordinator, and administrator; invalid domain 400; wrong password 401; inactive account 403; `/me` rejects invalid/stale tokens; self-only profile fields; populated advising-student advisor; latest/no-schedule labels; logout invalidates the old token; forgot-password uses a generic response; wrong OTP and reused OTP are rejected; a valid OTP changes the password and invalidates earlier sessions. The changed password was restored after testing and temporary codes were consumed. The production client build and server syntax checks pass; client and server dependency audits report zero vulnerabilities. Step 4 (course catalogue) checklist: section 3b.5. Step 2B (course offerings) checklist: section 3c.5.
- **Never** commit `.env`. **Never** paste real secrets or connection strings into chats.
- **Keep your own `CLAUDE.md`/notes local** (e.g. via `.git/info/exclude`) if you're using a different file than this shared one for your own working notes, to avoid merge conflicts on this file between teammates.
- **ALWAYS CHECK IF A TASK IS ALREADY DONE BEFORE IMPLEMENTING IT**: Different developers (1A, 2B, 3B, etc.) are working in parallel and merging in waves. Before scaffolding new files or models, verify if your assigned tasks have already been completed or partially scaffolded in the latest pull.

---

## 13. How to maintain this file
At the end of each step update: (1) the layout tree, (2) the data model tables (new fields/collections), (3) the endpoint tables, (4) requirement status in 8.3, (5) seed contents in section 5, (6) roadmap status in section 10, (7) open questions in section 11. Keep it factual; mark anything not verified as such.

---

## 14. Recent Work by Dev 3B (Tasks 30-34 - Override & Schedule Views)

Dev 3B has successfully built and merged the full stack implementation of Requirements 30-34 (Schedules & Overrides).

### Backend Implementation
1. **Model:** Created `OverrideRequest.js` (student, course, academicTerm, type [capacity/prerequisite/time_conflict], status, reason, advisor).
2. **Controllers & Routes:** Created `overrides.controller.js` and `overrides.routes.js`.
   - `POST /api/overrides`: Submits an override request. Validates that the requesting student has an assigned advisor.
   - `GET /api/overrides/advisor`: Fetches pending overrides assigned to the logged-in advisor.
   - `PUT /api/overrides/:id/resolve`: Approves or rejects the override.
3. **Data Seeding:** Created `server/src/seed/seed-courses.js` which populates `AcademicTerm`, `Course`, `CourseOffering`, `ScheduleGroup`, and `StudentSchedule` with complex schema validations allowing us to test scheduling logic end-to-end via Postman.

### Frontend Implementation
1. **UI/UX Design:** Implemented beautiful, "Notion-inspired" light, calm, document-like aesthetics across the dashboard using `base.css` and `tokens.css`.
   - Utilized specific AI skills during creation: `taste-skill`, `ui-ux-pro-max-skill`, and `awesome-design-md`.
2. **Student Dashboard (`StudentDashboard.jsx`):** Fetches actual data from `GET /api/schedules/me` and maps it to a beautiful timeline view. Highlights any conflicts.
3. **Advisor Dashboard (`AdvisorDashboard.jsx`):** Fetches real pending overrides from `GET /api/overrides/advisor`. Allows one-click resolution via `PUT` requests to the backend.
4. **Authentication integration (supersedes the old temporary token UI):** The application now has a complete login flow. `AuthProvider` owns `localStorage.auth_token`, the shared Axios client attaches the Bearer token, and protected/role-aware routes restore and validate sessions through `/api/auth/me`. Users never paste tokens into dashboard fields.
5. **Final Audit & Completion (Reqs 30-34):**
   - **Req 30 (Assign to Group):** Implemented via `PUT /api/schedules/students/:studentId/standard-group` on the backend, and visually on a newly created `CoordinatorDashboard.jsx`. Tested successfully with atomic capacity limits and group mismatch validation.
   - **Req 31 (Weekly Schedule):** 100% complete. Uses `GET /api/schedules/me` and maps all slots onto a custom GUC calendar grid (`GucCalendar.jsx`) that accurately handles multi-slot courses (e.g. 4 credit hour Math = 2 full lectures, 3 credit hours = 1 full lecture + 1 bi-weekly lecture). Supported by dynamic dummy generation in `seed-courses.js`.
   - **Req 32 (Credit Hours):** 100% complete. Fetches `GET /api/schedules/me/courses`, calculates sum, and dynamically injects `totalCreditHours` into the Registration Status sidebar on the Student Dashboard.
   - **Req 33 (Course Details):** 100% complete. Clicking any course block on the calendar opens a dynamic modal fetching `GET /api/schedules/me/courses/:offeringId` to list exact room/time details. Successfully handles arrays of sessions for multi-lecture/multi-tutorial courses and correctly labels Bi-weekly sessions.
   - **Req 34 (Swap Options):** 100% complete. The Student Dashboard has a "View Swap Options" button which fetches `GET /api/schedules/me/swap-options` and renders the alternative schedules strictly filtered by identical course-loads.

---

## 15. Recent Work by Dev 4A (Reqs 50-53: Advising Students, Advisor View)

Backend implemented, reviewed by import and unit checks, **not yet run against the database in the author's environment** (Atlas was unreachable, see section 7). Full detail, endpoints, derived-value rules and the Postman checklist are in **section 3d**.

### Backend Implementation
1. **Controller:** `advisingStudents.controller.js` with `listAdvisingStudents` (reqs 50-52) and `getAdvisingStudent` (req 53). Search (`q`) and filters (`advisor`, `major`, `reason`, `scheduleStatus`, `pendingRequestType`) are query parameters on the same `GET /` endpoint and combine freely. Invalid values return 400 with the allowed values; malformed ids return 404 (guarded with `mongoose.isValidObjectId`).
2. **Routes:** `advisingStudents.routes.js` behind `authenticate`, `requireRole("advisor")`, `requireAdvisorInSystem`; mounted in `app.js` as `/api/advising-students`.
3. **Derivation:** `utils/workflowStatus.js` derives workflow status, blocking step and schedule status from `StudentSchedule` and pending `OverrideRequest`s. Nothing new is stored on `User`.
4. **Small edits to other files:** `export` added to `OVERRIDE_TYPES` in `OverrideRequest.js` (Dev 3B's file, so the filter values cannot drift from the model; tell Dev 3B when merging). `config/db.js` now passes `serverSelectionTimeoutMS: 10000`; `server.js` sets public DNS servers (see section 2 and section 7).

### Frontend Implementation
Not started. Planned: an advising-students page (table, search, filters, "My assigned students"), a details page with its own back link to the list, a route and sidebar link, using only `tokens.css`/`base.css` classes (section 9.1), and the shared AuthProvider/session flow described in section 4. `AdvisorDashboard.jsx` (overrides, Dev 3B) is left untouched.

### Remaining
Frontend for reqs 50-53; add the two missing advising reasons once req 54 transcripts exist; extend `deriveWorkflowStatus` with Sprint 2 states; run the 3d.5 checklist and fix anything it finds.

## 16. Current user work (Requirements 5, 57, 58 and 89)

These implementations are present in the current `mokh` branch. No automated test suite has been run for these features. Per user report, Requirements 57 and 89 passed Postman checks. Reqs 5 and 58 still need Postman verification. Browser/database checks for Req 57 saved and reloaded a temporary second preference (including ranked order and note), covered all six preference types, then restored the original Nora preference to Preferred Day: Monday with a blank note. This exposed and fixed a UI payload bug: the page had sent fields invalid for the selected preference type; the UI now serializes only the fields allowed for that type. Req 5 inbox UI was checked as Nora and Ahmed, including All and Unread empty states; both accounts currently have no notification records, so mark-one/read-all persistence could not be exercised. Req 58 staff lookup/search and detail display were checked against the connected DB as an advisor and coordinator: Nora's saved preference rendered, and Karim's no-preference empty state rendered. A shared staff route initially matched the advisor guard for coordinators; routes were consolidated under a combined role guard and coordinator access then passed. The staff page uses existing detail APIs; no draft schedule editor exists yet. Req 89's browser page and local read request previously showed a 0 EGP balance and no transactions for the test student. Client production builds pass; no data was seeded or deleted during the recent UI checks.

### Requirement 5: In-app notifications
- Model: `server/src/models/Notification.js`, stored in `notifications`. Fields include recipient, type, title, message, optional related resource/id, `readAt`, and timestamps.
- Endpoints: `GET /api/notifications` (optional `unreadOnly=true`, `limit` 1-100); `GET /api/notifications/unread-count`; `PATCH /api/notifications/:id/read`; `PATCH /api/notifications/read-all`. All roles authenticate; queries and writes are scoped to `req.user._id`.
- Controller/route: `server/src/controllers/notifications.controller.js`, `server/src/routes/notifications.routes.js`; mounted in `server/src/app.js`.
- The advisor add/remove flows create in-app notifications through `utils/notifyUser.js`; notification rows are not seeded.
- UI: `client/src/pages/NotificationsPage.jsx` and `.css`, protected route `/notifications`, available to all authenticated roles. Includes all/unread filtering, unread count, refresh, individual mark-read and mark-all-read controls.
- Status: API and inbox UI implemented. Browser empty/unread states were verified for student and advisor accounts, but no notification records existed to test read mutations. Postman verification remains pending. Other notification event types belong to later requirements.

### Requirement 57: Advising student scheduling preferences
- Model: `server/src/models/SchedulingPreference.js`, one record per advising student and term. Ranked items support preferred/avoided days and time ranges, preferred group numbers, desired days off, and an optional note.
- Endpoints under `/api/preferences`, restricted to `advising_student`: `GET /terms`, `GET /me?academicTermId=...`, and `PUT /me`. The PUT validates ranks and preference values and rejects changes after `AcademicTerm.advisingDeadline`.
- UI: `client/src/pages/SchedulingPreferencesPage.jsx` and `.css`, protected route `/student/preferences`, advising-student sidebar link. Terms are selected in the UI; rankings can be reordered and saved.
- Controller/route: `server/src/controllers/schedulingPreferences.controller.js`, `server/src/routes/schedulingPreferences.routes.js`; mounted in `app.js`.
- Status: backend and UI implemented; Postman checked per user report. Browser/database save and update flow verified for all six preference types, priority order, note, and reload persistence; test data restored to its original state. The endpoint requires an academic term with a future advising deadline to submit/update successfully.

### Requirement 58: Staff visibility of submitted preferences
- `GET /api/advising-students/:id` (advisor in advising system) and `GET /api/students/:id` (coordinator/administrator) include `student.schedulingPreferences` for advising students. An optional `academicTermId` selects the term; otherwise the schedule term is used, falling back to the most recently updated preference.
- The summary returns the term, preferences sorted by priority, note, `submittedAt`, and `updatedAt`. A student with no matching preference returns `null`.
- Shared lookup: `server/src/services/schedulingPreferenceLookup.js`. Controllers: `server/src/controllers/advisingStudents.controller.js` and `server/src/controllers/students.controller.js`.
- UI: `client/src/pages/StaffPreferencesPage.jsx` and `.css`, routes `/staff/student-preferences` and `/staff/student-preferences/:studentId`; advisor, coordinator and administrator navigation can open the advising-student search/list and detail preference summary. This uses `/api/advising-students` for advisors and `/api/students?studentType=advising` for coordinator/admin, then their corresponding detail APIs.
- Status: advisor and coordinator browser checks verified search/list, a populated preference summary and the no-preference state against the database. Postman verification is pending. No advisor draft schedule editor or advising schedule create/update API exists yet, so the summary is not embedded in schedule drafting.

### Requirement 89: Advising student wallet
- `walletBalance` is a Student discriminator field, defaults to 0, is non-negative and rounded to cents. `server/src/models/WalletTransaction.js` defines refund-credit/payment-debit history with amount, date, related request/payment, and resulting balance.
- `GET /api/wallet/me?page=1&limit=25` is restricted to the signed-in advising student; `limit` is 1-100. It returns EGP balance, transactions and pagination.
- UI: `client/src/pages/WalletPage.jsx` and `.css`, protected route `/student/wallet`, advising-student sidebar link.
- Controller/route: `server/src/controllers/wallet.controller.js`, `server/src/routes/wallet.routes.js`; mounted in `app.js`.
- Status: read API and UI implemented; Postman checked per user report. Local browser rendering and the read API returned a 0 EGP balance with no transactions for the tested student. This requirement adds no transaction-creation endpoint; payment and refund workflows belong to later requirements. A new/seeded student defaults to a 0 EGP balance and empty history until transactions exist.

## 17. Academic history (Requirements 54, 55, 56, 61)

- Model: `server/src/models/Transcript.js`, one document per advising student and academic term in `transcripts`. Each entry is `passed` (grade 0.7-4.0), `failed` (grade 5.0), or `unattended` (no grade).
- Derivation: `server/src/services/academicHistory.js`. Completed courses are the latest passed attempt. Current courses come from `StudentSchedule` and are excluded once passed. Remaining courses are active non-elective catalogue courses in the student's major (`BOTH` only when the major is undeclared) that are neither passed nor current.
- Endpoints under `/api/academic-history`: `GET /me` and `GET /me/pdf` for `advising_student`; `GET /students/:id` and `GET /students/:id/pdf` for an advisor in the advising system, a coordinator, or an administrator. Optional `academicYear` (`YYYY/YYYY`) limits the transcript. Staff JSON includes `mandatoryCandidates` (latest failed or unattended outcome that was not later passed). Students do not receive that list.
- PDF: `server/src/services/transcriptPdf.js` via `pdfkit`.
- Seed: `npm run seed:transcripts` from `server/`. It does not wipe users or the catalogue. It needs courses from `npm run seed:courses`. Sample rows: Nora passed courses across 2024/2025 and 2025/2026, Karim has three failed courses in one term, Farah has one unattended course.
- UI: advising students use `/student/history`. Advisors, coordinators, and administrators use `/staff/academic-history` and `/staff/academic-history/:studentId`, with a link back to the list. The staff detail page shows mandatory candidates.
- Advisor list filters `reason=unattended` and `reason=failed_season` now use transcript data.
- Status: API checks against the seeded database passed for the student, advisor, coordinator, normal-student denial, and out-of-system advisor denial, including year filtering and PDF bytes. Browser click-through was not run in this session.

