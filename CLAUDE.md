# CLAUDE.md: University Scheduling System (GUC / MET)

> Purpose: give any AI agent or new chat the full project context so it does NOT need to re-read the whole repo.
> Status snapshot: **Step 1 (scaffold) and Step 2 (users, login, logout, /me, seed) are DONE and manually tested.** **Step 4 (course catalogue, reqs 18-21) is implemented**: curriculum-grounded `Course` model plus admin CRUD with hours, per-major semester overrides and prerequisite integrity (see section 3b). It was verified against an in-memory stand-in for Mongoose, not real Mongoose; items marked *unverified* in section 3b still need a Postman check. The course seed (all CS/DMET courses + 10 electives) and requirement 128 (CSV import) are still pending. Everything else remains not started.
> Keep this file updated at the end of every step (see "How to maintain this file" at the bottom).

---

## 0. Read this first (the 12 facts that matter most)

1. **Stack:** MERN: MongoDB Atlas + Mongoose 8, Express 4, React + Vite (client), Node ESM (`"type": "module"`, always use `import`/`export`, always include `.js` in relative imports).
2. **Domain:** GUC University scheduling for the MET faculty (CS and DMET majors). 128 functional requirements: **46 in Sprint 1, 82 in Sprint 2**. Graded by an evaluator against a requirements spreadsheet plus a pre-populated "Evaluation DB".
3. **There is no sign-up.** All accounts are pre-seeded. Never add a registration endpoint.
4. **One `users` collection with Mongoose discriminators** (`student`, `advisor`, `coordinator`, `administrator`). The discriminator key is `role`.
5. **Student type is NOT a role.** Students have `role: "student"` plus `studentType: "normal" | "advising"`. Route guards use a derived virtual `permissionRole` (`normal_student`, `advising_student`, `advisor`, `coordinator`, `administrator`). **Decision reviewed and deliberately kept.** Do not merge them.
6. **Auth:** JWT Bearer, payload `{ sub, tv }` (`tv` = `tokenVersion`). Logout increments `tokenVersion`, which invalidates every previously issued token. bcryptjs with 12 rounds.
7. **Deactivation = `isActive: false`**, never delete users (req 10 requires history to be preserved).
8. **`academicStanding` is stored AND derived from `gpa`.** Probation means GPA >= 3.70 (higher GPA = worse on the GUC scale). Derivation runs in a `pre("validate")` hook (covers `save()`/`create()`) and a `findOneAndUpdate` hook. **`updateOne`/`updateMany` on GPA bypass it. Do not change `gpa` that way** (see section 6.3).
9. **Build style: vertical slices.** One feature end to end (schema, route, test) at a time. Do not build all schemas up front.
10. **The seed script wipes the entire `users` collection** (`User.deleteMany({})`). Never run it against anything but a dev DB.
11. **Frontend grading rule:** UX is graded subjectively; navigation must be reversible **without the browser back button** (every page needs its own way back). See section 9.
12. **Staff email domain `@guc.edu.eg`, student email domain `@student.guc.edu.eg`.** Enforced by a Mongoose validator.

---

## 1. Repository layout

Paths below are inside the repo root `university-scheduling-system/`. Files marked **[seen]** were reviewed in detail; **[not reviewed]** exist (per the plan) but their contents were not inspected when this file was written.

```
university-scheduling-system/
├── server/
│   ├── package.json                      [seen]  scripts: dev, start, seed
│   ├── .env                              [seen]  never commit; keys listed in section 7
│   └── src/
│       ├── server.js                     [seen]  loads dotenv, connects DB, then app.listen
│       ├── app.js                        [seen]  middleware + route mounting + error handlers
│       ├── config/db.js                  [seen]  connectDB()
│       ├── models/
│       │   ├── User.js                   [seen]  base User + 4 discriminators
│       │   ├── AcademicTerm.js           [seen]  validated academic-term model
│       │   └── Course.js                 [seen]  curriculum-grounded course model (hours, per-major semester overrides, validated prerequisites); exports shared constants + `normalizeCourseCode`; req 128 CSV import deferred
│       ├── controllers/
│       │   ├── health.controller.js      [not reviewed]  (needs `import mongoose from "mongoose"`)
│       │   ├── auth.controller.js        [seen]  login, logout, getMe
│       │   └── courses.controller.js     [seen]  admin CRUD for the course catalogue (reqs 18-21)
│       ├── middleware/
│       │   ├── auth.js                   [seen]  authenticate, requireRole, requireAdvisorInSystem
│       │   └── errorHandler.js           [not reviewed]  exports errorHandler, notFound
│       ├── routes/
│       │   ├── health.routes.js          [not reviewed]  GET /api/health
│       │   ├── auth.routes.js            [seen]  /api/auth/*
│       │   └── courses.routes.js         [not reviewed]  /api/courses/* (administrator guard; mounted in app.js)
│       └── seed/seed.js                  [seen]  `npm run seed`
└── client/
    └── src/                              [not reviewed]  main.jsx, App.jsx, index.css,
        ├── api/axiosClient.js                            api/axiosClient.js, pages/HealthCheck.jsx,
        ├── pages/HealthCheck.jsx                         components/ (empty)
        └── components/
```

Notes:
- The original planning doc said `scripts/seed.js`; the **actual** location is `server/src/seed/seed.js` (from `package.json`: `"seed": "node src/seed/seed.js"`). Seed imports use `../config/db.js` and `../models/User.js`.
- File naming convention: `<resource>.controller.js`, `<resource>.routes.js`, models are PascalCase (`User.js`). (When files were uploaded to chat they appeared as `auth_controller.js` etc.; that is only the upload renaming.)

### package.json (server)
- Name `university-scheduling-server`, `"type": "module"`, main `src/server.js`.
- Scripts: `dev` = `nodemon src/server.js`, `start` = `node src/server.js`, `seed` = `node src/seed/seed.js`.
- Dependencies: bcryptjs ^2.4.3, cors ^2.8.5, dotenv ^16.4.5, express ^4.19.2, jsonwebtoken ^9.0.2, mongoose ^8.5.0, morgan ^1.10.0, nodemailer ^6.9.14, and **`mongodb ^7.6.0` (unnecessary; Mongoose bundles its own driver; recommended to `npm uninstall mongodb`, unconfirmed whether done)**.
- devDependencies: nodemon ^3.1.4.

---

## 2. Architecture

- **Three tier:** React SPA, then Express REST API (`/api/<resource>`), then MongoDB through Mongoose.
- **Vertical slices:** build one end-to-end feature at a time. Each later step may add fields to existing schemas.
- **Collections that exist today:** `users`, `academicterms`, `courses`. **Planned:** courseofferings (groups/slots embedded), schedules, transcripts, preferences, notifications, wallettransactions, otps, activityhistory.
- **RBAC:** `requireRole(...permissionRoles)` after `authenticate`. For list/search routes, a scoped-query helper must restrict what a given role can see (planned for the directory step).
- **Security stack:** JWT (Bearer header, not cookies), bcryptjs (12 rounds), Mongoose validation (Joi optional), Nodemailer (Ethereal in dev; never email real `@guc.edu.eg` addresses from dev).
- **Why one collection + discriminators** (alternatives rejected): per-role collections (login would query 4 collections, email uniqueness not global, history polymorphic); flat optional fields (no per-role validation); `users` + `studentprofiles` (directory search needs `$lookup`). Discriminators give one query surface, per-role required fields, and global email uniqueness.
- **Why `studentType` is a data field, not a role:** both student types share nearly the same schema; type is filtered together with other student fields (reqs 4, 6, 8); the spec does not say it changes per term; keeps the door open if it does. Req 6 lists both types together ("all GUC students"), so one `role: "student"` query returns both.
- **Why store gpa AND academicStanding:** the Evaluation DB lists academic standing as a field the evaluator reads; req 8 filters on it; Mongoose virtuals cannot be used in queries. A stored derived field is filterable/indexable.
- **Express app wiring (`app.js`):** CORS (`origin: CLIENT_ORIGIN || http://localhost:5173`, `credentials: true`; credentials is unnecessary since Bearer tokens are used, harmless), `express.json()`, `morgan` (`combined` in production, `dev` otherwise). Routes: `/api/health`, `/api/auth`. Then `notFound`, then `errorHandler` (must stay last). New routers get mounted here under `/api/<resource>`.
- **Server start (`server.js`):** `import "dotenv/config"`, `await connectDB()` then `app.listen(PORT || 5000)`; on failure logs and `process.exit(1)`.
- **DB connect (`config/db.js`):** `connectDB()` throws if `MONGO_URI` is unset, registers connected/error/disconnected log listeners, then `mongoose.connect(uri)`.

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
| `gpa` | Number | req | 0.7 to 5.0; setter rounds to 2 decimals |
| `academicStanding` | String | req | enum `Probation`, `Good Academic Standing`; **derived**, do not set manually |
| `isTransfer` | Boolean | `false` | advising reason (req 59) |
| `transferNote` | String | none | trim, max 500; **not in the original plan, optional extra** |
| `advisor` | ObjectId ref User | `null` | current assigned advisor (should be an active advisor) |
| `advisorHistory` | `[{advisor, assignedAt, unassignedAt, assignedBy}]` | `[]` | embedded, `_id: false`; `advisor`, `assignedAt`, `assignedBy` required; `unassignedAt` default null |

**Planned later (not present yet):** `walletBalance` (req 89, advising students, EGP).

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
| `majorScope` | String | `"BOTH"` | enum `CS`, `DMET`, `BOTH`. Req 18's "faculty/major" |
| `recommendedSemester` | Number | req | integer 1 to 10. Default semester for every major in scope |
| `majorSemesterOverrides` | single nested `{ CS?, DMET? }` | `undefined` | each integer 1 to 10; a key is only allowed if `majorScope` includes that major. Exists because **`DMET 502` is semester 5 for DMET and semester 7 for CS** |
| `offeringSeason` | String | `"Any"` | enum `Winter`, `Spring`, `Summer`, `Any` |
| `lectureHours` / `tutorialHours` / `labHours` | Number | `0` | integer 0 to 20. Sheet rule: 2 hours = 1 lecture/tutorial/lab (drives the group counts in req 22). Odd values exist (PHYS 101 has 3 lecture hours) |
| `creditHours` | Number | derived | **always `lectureHours + tutorialHours + labHours`** (set in the hook); min 1. Req 18-20's "credit hours". Never set independently |
| `prerequisites` | `[String]` | `[]` | canonical codes only; hook normalizes (`DMET603` becomes `DMET 603`) and de-duplicates; a course may not list itself |
| `isActive` | Boolean | `true` | |
| `createdAt`/`updatedAt` | Date | auto | `timestamps: true` |

Method: `course.recommendedSemesterFor(major)` returns the override for that major if present, else `recommendedSemester`; returns `null` if the course is not offered to that major.

**Removed in the Step 4 revision:** `courseFamily` (overlapped `courseType` and could contradict it), `isElectivePlaceholder`, and the `codePrefix` default. Documents saved before the revision may still carry the old fields in Atlas; Mongoose ignores them.

### 3b.2 Endpoints (all under `/api/courses`, administrator only; route file not reviewed)

| Method | Path | Success | Errors |
|---|---|---|---|
| GET | `/` | `200 { courses }` sorted by `canonicalCode` | n/a |
| GET | `/:id` | `200 { course }` | `404` unknown or malformed id |
| POST | `/` | `201 { message, course }` | `400` validation, `409` duplicate `canonicalCode` |
| PUT | `/:id` | `200 { message, course }` (partial update; empty body returns 200 "No course fields were provided for update.") | `400`, `404`, `409` |
| DELETE | `/:id` | `200 { message, course }` | `404`, `409` while another course lists it as a prerequisite |

**Create body:** `code` (`"CSEN 102"`, `"csen102"`) **or** `codePrefix` + `codeNumber` (if both styles are sent they must agree, else 400); `title` (or `name`); `courseType`; `recommendedSemester`; at least one of `lectureHours`/`tutorialHours`/`labHours`. Optional: `majorScope`, `faculty`, `offeringSeason` (case-insensitive), `majorSemesterOverrides`, `prerequisites` (array or comma-separated string), `isActive`, and `creditHours` (accepted only if it equals the sum of the three hour fields).

**Update:** every field optional. A missing half of the code falls back to the stored value (the prefix or number can change alone); omitted hour fields keep their stored value; `majorSemesterOverrides: null` clears the override.

### 3b.3 Controller behaviour worth knowing
- **Strict parsing, no coercion:** `recommendedSemester` rejects `true`, `null`, `""`, `2.5`; `isActive` accepts only booleans or `"true"`/`"false"`.
- **Prerequisite integrity:** each prerequisite must already exist, must not be the course itself, and must not create a loop (A needs B needs C needs A). The check re-runs on update when prerequisites or the code change.
- **Safe delete/recode:** deleting a course, or changing its code, is blocked (409, with the dependents listed) while another course lists it as a prerequisite. **TODO (offerings step):** also block while the course has course offerings.
- **Error mapping (`toHttpError`, local to the controller):** `ValidationError` becomes 400; a duplicate key on `canonicalCode` becomes 409; **any other duplicate-key error is logged and left as a server error** instead of being mislabelled as "code already exists". Malformed ids return 404, not a 500 `CastError`. `errorHandler.js` was not reviewed, so this keeps status codes correct either way.

### 3b.4 Caveats and history
- **The "409 on every course after CSEN 102" incident:** the controller returned 409 for any duplicate-key error. A stale unique index (e.g. on an old `code` field) was the leading theory, but `db.courses.getIndexes()` showed only `_id_` and `canonicalCode_1`, and the problem stopped after the database was inspected in MongoDB Compass. **The root cause was never conclusively identified** (other suspects: a leftover `code` in the request body, which used to override prefix/number silently, or mongosh and the app pointing at different databases). The fixes above make a recurrence self-diagnosing.
- **Index hygiene:** Mongoose creates indexes the schema declares but never drops old ones. After changing a unique field, run `db.courses.getIndexes()`; the expected result is exactly `_id_` and `canonicalCode_1`. `Course.syncIndexes()` drops anything not in the schema, so use it on a dev DB only.
- **Old test documents:** courses created before the revision have no hour fields, so editing them fails validation (`creditHours` min 1). Drop the `courses` collection instead of migrating test data.
- **Insertion order:** prerequisites must exist before the course that needs them, so the course seed must insert in dependency order. Req 128 (all-or-nothing CSV import) will need a two-pass validation rather than reusing this per-row check.
- **`X` is not accepted** as a prerequisite by the API (the sheet uses it for "none"); importers and the seed must drop it.
- **Unverified against real Mongoose** (the stand-in harness emulates them): clearing `majorSemesterOverrides` via `course.majorSemesterOverrides = undefined`, `this.invalidate()` inside `pre("validate")`, and `error.keyPattern` being present on E11000.

### 3b.5 Manual test checklist (Postman, administrator token)
1. Create `CSEN 102` (2/2/2, expect `creditHours: 6`), then `MATH 103` (4/4/0, expect 8): both 201.
2. Re-send `code: "csen102"`: 409.
3. Create a course with `prerequisites: ["DMET603"]` after `DMET 603` exists: stored as `DMET 603`.
4. Delete a course that another course requires: 409 with the dependents named; delete a leaf course: 200.
5. Create `DMET 502` with `recommendedSemester: 5` and `majorSemesterOverrides: { "CS": 7 }`, then `PUT` `{ "majorSemesterOverrides": null }`: field disappears.
6. Send `creditHours: 9` with hours summing to 4: 400. Also try a loop (`PUT` a prerequisite that already depends on the course): 400.

---

## 4. Auth system

### 4.1 Endpoints (all under `/api/auth`)

| Method | Path | Guards | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/login` | none | `{ email, password }` (strings) | `200 { token, user }` | `400` missing/non-string email or empty password ("Email and password are required."); `401` unknown email or wrong password ("Invalid email or password."); `403` correct password but `isActive=false` ("This account is deactivated.") |
| POST | `/logout` | `authenticate` | none | `200 { message: "Logged out successfully." }` | 401/403 from `authenticate` |
| GET | `/me` | `authenticate` | none | `200 { user }` | 401/403 from `authenticate` |

`user` in responses is `user.toJSON()` (no `passwordHash`, `__v`, or `id`; **includes `_id`, `role`, `permissionRole`**, and the role-specific fields).

### 4.2 Login flow (`auth.controller.js`)
1. Validate body types. 2. Normalize email (`trim().toLowerCase()`). 3. `User.findOne({ email }).select("+passwordHash")`. 4. **Always run exactly one bcrypt compare**: if the user does not exist, compare against a module-level `DUMMY_HASH` (`bcrypt.hashSync("not-a-real-password", 12)`, computed once at import, ~250 ms startup cost) so response time does not reveal whether an email exists. 5. Wrong/unknown gives the same 401 message. 6. Only after the password is verified: if `!isActive` then 403 (so deactivation status is only revealed to someone with the credentials). 7. Sign JWT `{ sub: user._id.toString(), tv: user.tokenVersion }` with `JWT_SECRET`, `expiresIn: process.env.JWT_EXPIRES_IN || "1d"`. 8. `User.updateOne({_id}, {$set:{lastLoginAt}})` (skips validation so a bad record cannot block login) and mirror it in memory. 9. Return `{ token, user: user.toJSON() }`.

`getJwtSecret()` throws a 500-tagged Error (`error.statusCode = 500`) if `JWT_SECRET` is missing.

### 4.3 Logout
`User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } })`. Every token issued earlier (all devices) becomes invalid because `authenticate` compares `payload.tv` against the stored `tokenVersion`.

### 4.4 Middleware (`middleware/auth.js`)
- **`authenticate`:** `Authorization: Bearer <token>` (regex `^Bearer\s+(.+)$`, case-insensitive) else `401 "Authentication required."`. Missing `JWT_SECRET` goes to `next(error)` with status 500. `jwt.verify` failure gives `401 "Invalid or expired token."`. Payload must be an object with string `sub` and integer `tv`, else the same 401. Loads `User.findById(sub)` (as the base model, so the correct discriminator document is returned); missing user or `tokenVersion !== tv` gives 401; then `!isActive` gives `403 "This account is deactivated."`. On success sets `req.user` (a full Mongoose document) and calls `next()`. Note ordering: stale token (401) is checked before deactivation (403).
- **`requireRole(...allowedRoles)`:** compares `req.user.permissionRole` against the allowed list; `403 "You do not have permission to do this."` if not present. **Pass permission roles** (`"normal_student"`, `"advising_student"`, `"advisor"`, `"coordinator"`, `"administrator"`), not DB `role` values.
- **`requireAdvisorInSystem`:** requires `req.user.role === "advisor"` and `inAdvisingSystem === true`, else `403 "This advisor is not in the advising system."`. Use it after `authenticate` on advisor-only routes.

### 4.5 Standard route-guard patterns
```js
router.get("/x", authenticate, requireRole("coordinator", "administrator"), handler);
router.get("/y", authenticate, requireRole("advisor"), requireAdvisorInSystem, handler);
router.get("/z", authenticate, requireRole("advising_student"), handler);
```

### 4.6 JWT details
- Payload: `{ sub: "<userId string>", tv: <int>, iat, exp }`. Lifetime from `JWT_EXPIRES_IN` (currently `10d` in `.env`; recommended `1d` to `2d`).
- Client stores the token and sends `Authorization: Bearer <token>`. No cookies.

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

An external "brutal honesty" review once suggested merging `studentType` into role and removing stored standing. **Both suggestions were re-checked against the spec and rejected as wrong.** Do not re-propose them without new evidence.

### 6.2 Defaults chosen by the team that are NOT in the spec
- Last active administrator cannot be deactivated; a user cannot deactivate themselves.
- Advisor removal blocked while the advisor has assigned students.
- `lastLoginAt` and `transferNote` fields.
- `creditHours` equals the curriculum's Total Hours (the only per-course hours figure on the sheet). English/German courses list a single figure ("2 Hours"/"4 Hours") and are stored as `lectureHours`.
- Elective/Seminar `xxxx` rows are degree-plan slots, not catalogue courses; they are never stored in `courses`.
- Per-major semesters are modelled as a default `recommendedSemester` plus an optional `majorSemesterOverrides` map (only `DMET 502` needs it today).

### 6.3 Known gap: `academicStanding` can go stale
Only `save()`/`create()` and `findOneAndUpdate`/`findByIdAndUpdate` keep standing in sync. `Student.updateOne(...)`/`updateMany(...)` with `gpa`, `bulkWrite`, `replaceOne`, edits through the base `User` model, and manual Atlas edits do **not**. Currently harmless: nothing in the code edits GPA (the seed uses `create`). **Rule for agents: change GPA only via `student.gpa = x; await student.save()` or `Student.findOneAndUpdate(...)` using the `Student` model.** A fix (register the same hook for `["findOneAndUpdate","updateOne","updateMany"]` via one shared function) was designed but deliberately deferred; apply it if any feature starts editing GPA with `updateOne`/`updateMany`.

---

## 7. Environment (`server/.env`, never commit, never paste real values into chats)

| Key | Purpose | Notes |
|---|---|---|
| `PORT` | API port | `5000` |
| `CLIENT_ORIGIN` | CORS origin | `http://localhost:5173` |
| `MONGO_URI` | Atlas connection | must include `/university_scheduling` before the `?`; password was leaked in an earlier chat and **must be rotated** (confirm done) |
| `JWT_SECRET` | JWT signing | required, else login throws 500 |
| `JWT_EXPIRES_IN` | token lifetime | currently `10d` (recommended shorter, `1d` to `2d`) |

Hygiene: file is saved with Windows CRLF line endings (works with dotenv; use LF if odd trailing-`\r` bugs appear). Confirm `.env` is in `.gitignore`. Nodemailer/Ethereal credentials will be added in the OTP step.

Commands (from `server/`): `npm run dev` (nodemon), `npm start`, `npm run seed`.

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
| 2 | 1 | all | Reset password via OTP emailed to GUC email | 5 | next (Step 3) |
| 3 | 1 | all | Log out | 5 | DONE |
| 4 | 1 | all | View own profile (students also: ID, type, major, semester, standing, assigned advisor, schedule status) | 5 | PART (`GET /me` returns the user doc; schedule status absent until schedules exist; own profile only) |
| 5 | 1 | all | View in-app notifications, mark read | 5 | Step 4 |
| 6 | 1 | Coord/Admin | List all students + workflow status (full name, email, student ID, type, major, semester, advisor, workflow status, blocking step, last update) | 4 | |
| 7 | 6 | Coord/Admin | Search student by ID, full name or email | 4 | |
| 8 | 6 | Coord/Admin | Filter by student type, advisor, major, semester, academic standing, workflow status, blocking step, account status | 4 | |
| 9 | 6,7 | Coord/Admin | Select a student from results to open details | 4 | |
| 10 | 9 | Admin | Activate/deactivate user account (no history deletion) | 2 | PART (login/authenticate already enforce `isActive`; no admin endpoint yet) |
| 11 | 1 | Coord | Add advisor by GUC email | 2 | |
| 12 | 1 | Coord | Remove advisor from advising system by email | 2 | |
| 13 | "11, 12" (cell is a corrupted date, `2026-11-12`) | Advisor | Receive email when added/removed | 2 | |
| 14 | 11 | Coord | Assign/reassign advisor to advising student (history preserved) | 2 | |
| 15 | 14 | Advising Student | View assigned advisor's name + email | 2 | |
| 16 | 1 | Admin | Create academic term (registration + advising-season dates) | 2 | DONE (admin-only create endpoint + validation) |
| 17 | 16 | Admin | Update academic term | 2 | DONE (admin-only update endpoint + validation) |
| 18 | 1 | Admin | Create course in catalogue | 2 | DONE (admin-only create; code, name, credit hours, type, faculty/major, recommended semester, season, prerequisites validated; see 3b) |
| 19 | 1 | Admin | View catalogue + course details | 2 | DONE (admin-only list + view endpoints; responses include `creditHours`) |
| 20 | 19 | Admin | Update course | 2 | DONE (admin-only partial update; re-validates prerequisites; blocks recoding a course that is a prerequisite) |
| 21 | 19 | Admin | Delete course | 2 | DONE (admin-only delete; blocked while another course lists it as a prerequisite) |
| 128 | 18 | Admin | Bulk import courses from CSV | 2 | |
| 22 | 16,18 | Admin | Create course offering with lecture/tutorial/lab slots | 2 | |
| 23 | 1 | Admin | View offerings for a term, open one | 2 | |
| 25 | 23 | Admin | Update offering or a slot | 2 | |
| 26 | 23 | Admin | Delete offering or a slot | 2 | |
| 27 | 16,26 | Admin | Publish/unpublish offerings for a term | 2 | |
| 28 | 26 | Coord | Create standard schedule template (normal students) by major, semester, study group | 2 | |
| 29 | 27 | Coord | Update standard template | 2 | |
| 30 | 27 | Coord | Assign/reassign normal students to a standard group | 2 | |
| 31 | 1 | all | View weekly schedule (course code/name, lecture/tutorial/lab times + locations) | 5 | |
| 32 | 30 | Students | View registered courses, credit hours, total | 2 | |
| 33 | 30 | Students | Select registered course to see slot details | 2 | |
| 34 | 30,31 | Normal Student | View eligible destination groups + weekly schedules for whole-schedule swap (read only in Sprint 1) | 2 | |
| 49 | 30 | Students | Download/print processed schedule | 2 | |
| 50 | 1 | Advisor | View list of advising students | 2 | |
| 51 | 49 | Advisor | Search advising student by ID/name/email | 2 | |
| 52 | 49 | Advisor | Filter by advisor, major, advising reason, schedule status, pending-request type | 2 | |
| 53 | 49,50,51 | Advisor | Open an advising student's details | 2 | |
| 54 | 1 | Adv Student/Advisor/Coord | Academic history: completed (with grades), current, remaining courses | 3 | |
| 55 | 53 | same | Pick attended academic year, view transcript | 3 | |
| 56 | 54 | same | Download transcript as PDF | 3 | |
| 57 | 31 | Advising Student | Submit/update scheduling preferences before advising deadline | 2 | |
| 58 | 52,56 | Advisor/Coord | View submitted preferences while drafting schedule | 2 | |
| 61 | 53 | Advisor/Coord | View failed + unattended courses as mandatory-course candidates | 2 | |
| 89 | 1 | Advising Student | View wallet balance + transaction history | 2 | |
| 128 | 18 | Admin | Bulk import courses from CSV | 2 | |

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

Current seed covers students/advisors/coordinator/admin. **Courses and electives are not seeded yet** (the catalogue CRUD exists; the course seed is the remaining part of Step 4 and must insert in prerequisite order). Note: the seed has 6 advisors (5 active in system + 1 for demoing req 11); the evaluation needs at least 5. Some seed advising students have `major: null` (semesters 3 and 4); the Evaluation DB says major is CS or DMET, so consider whether evaluator-facing students should all have majors (open item).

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

## 9. Frontend notes (client not yet built beyond scaffold)
- Vite + React; `api/axiosClient.js` exists (base URL/interceptors unreviewed; expect to attach `Authorization: Bearer <token>`).
- Only page so far: `pages/HealthCheck.jsx` calling `GET /api/health`.
- Role-based UI must key off `user.permissionRole` from the login/`/me` response.
- Every page needs an in-app way back (breadcrumb/back button/menu); consistent tables, buttons, spacing; inline error feedback and loading states (UX rubric).
- Dev ports: client `5173`, API `5000`.

---

## 10. Roadmap (vertical slices)

| Step | Scope | Reqs | Status |
|---|---|---|---|
| 1 | Scaffold: server, client, Atlas connection, `/api/health` | n/a | DONE |
| 2 | User model, login, logout, `/me`, seed | 1, 3, 4 (partial), 10 (partial) | DONE, tested |
| 3 | OTP password reset: `models/OTP.js`, `POST /forgot-password`, `POST /reset-password`, Nodemailer (Ethereal in dev). OTP should be hashed, expiring, single-use, attempt-limited; reset must also bump `tokenVersion` | 2 | NEXT |
| 4 | Course catalogue: model-first from curriculum CSV, then admin CRUD `GET/POST/PUT/DELETE /api/courses` under `administrator` guard; keep requirement 128 separate and deferred | 18-21 | CRUD DONE (model + controller revised, stand-in tested; Postman checklist in 3b.5). **Remaining:** seed all CS/DMET courses + 10 electives from the curriculum in prerequisite order (Evaluation DB); req 128 CSV import stays deferred |
| 5 | Notifications collection + list/mark read (use `notifications` collection, not User fields) | 5 | |
| 6 | Student directory: `GET /students`, `GET /students/:id`; scoped-query helper; search (ID/name/email); filters incl. `academicStanding`, `studentType`, `isActive` | 6-9 | |
| 7 | Advisor management: add/remove advisor by email, assign/reassign (writes `advisorHistory`), email on add/remove, student sees advisor | 11-15 | |
| 8+ (tentative) | Admin: deactivate/activate endpoint (10) with guards; offerings + groups/slots (22-27); templates and assignment (28-30); schedule viewing (31-34, 49); advisor lists, transcripts, preferences, mandatory candidates, wallet (50-58, 61, 89); then Sprint 2 | | |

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

Other spec quirks: req 13's "Depends on" cell is a corrupted date; reqs 35-37 (swaps) are Sprint 2, only the read-only view (req 34) is Sprint 1.

---

## 12. Conventions for agents editing this repo

- **Language/style:** ESM, 4-space indent, double quotes, semicolons, `async/await`. Relative imports must end in `.js`.
- **Controllers:** `export async function name(req, res, next)` with `try { ... } catch (error) { return next(error); }`. Respond JSON. Error body shape: `{ message: "..." }`. For controlled server errors set `error.statusCode`. Controllers that write to the DB map Mongoose errors with a local `toHttpError(error)` (see `courses.controller.js`) until `errorHandler.js` is confirmed to do it.
- **Validation:** validate and type-check `req.body` explicitly (as in `login`); never trust client-provided role/permission fields.
- **Queries:** use the right model (`Student` for student-specific updates). Use `.select("+passwordHash")` only when verifying passwords. Never return raw documents containing `passwordHash`; use `toJSON()`.
- **Do not:** add sign-up, delete users, store plaintext secrets, change GPA with `updateOne`/`updateMany`, declare `role` as a schema field, merge `studentType` into `role`, set `creditHours` independently of the three hour fields, give `codePrefix` a default, re-add `courseFamily`/`isElectivePlaceholder`, or store `xxxx` elective placeholders in `courses`.
- **When adding a new router:** create `routes/<x>.routes.js` + `controllers/<x>.controller.js`, mount in `app.js` as `app.use("/api/<x>", xRoutes)` above `notFound`/`errorHandler`.
- **Seed:** when you add fields, update `seed.js` so evaluator-facing data stays valid; keep it repeatable.
- **Testing:** there is no automated test suite yet; testing is manual via Postman against the seed data. Step 2 test checklist (all passing): login ok/bad password/missing field/inactive; `/me` valid and invalid token; logout then reuse of old token gives 401; seed domain checks; Probation boundary 3.70 vs 3.69; inactive students blocked. Step 4 (course catalogue) checklist: section 3b.5.
- **Never** commit `.env`. **Never** paste real secrets or connection strings into chats.

---

## 13. How to maintain this file
At the end of each step update: (1) the layout tree, (2) the data model tables (new fields/collections), (3) the endpoint tables, (4) requirement status in 8.3, (5) seed contents in section 5, (6) roadmap status in section 10, (7) open questions in section 11. Keep it factual; mark anything not verified as such.