# Codebase Audit – Schema Review

Before building 2B (course offerings), check what 1A, 1B, and 2A have already defined.

## To Investigate

- [x] Does `server/src/models/User.js` exist? (from 1A) What fields does it have?
- [ ] Does `server/src/models/Term.js` exist? (from 2A) What's the schema?
- [ ] Does `server/src/models/Course.js` exist? (from 2A) What's the schema?
- [ ] Does `server/src/models/Offering.js` exist? (from 2B) If so, what does it look like?
- [ ] Does `server/src/routes/offerings.js` exist? (from 2B) What routes are stubbed out?
- [x] Are there any shared utility functions for validation (e.g., time clash detection)?
- [x] What's in `server/.env`? What's the MongoDB connection string?
- [ ] Are there Postman collections or test examples already?

## Findings

### User Schema (1A)

`server/src/models/User.js` exists and is built. Base `User` model uses `discriminatorKey: "role"`, so `Student`, `Advisor`, `Coordinator`, `Administrator` are all discriminators on one `users` collection.

Base fields: `fullName`, `email` (role-based domain validation: `@student.guc.edu.eg` for students, `@guc.edu.eg` for staff), `passwordHash` (select: false), `isActive`, `deactivatedAt`, `deactivatedBy`, `tokenVersion` (for logout/token invalidation), `lastLoginAt`.

`Student` discriminator adds: `studentId` (format `XX-XXXXX`), `studentType` (`normal`/`advising`), `faculty` (enum `MET`), `major` (enum `CS`/`DMET`, nullable), `currentSemester` (1–10), `gpa`, `academicStanding` (auto-derived from `gpa` via a `pre("validate")` hook — **note:** only `save()`/`create()`/`findOneAndUpdate()` keep it in sync, not `updateOne`/`updateMany`), `advisor` (ref), `advisorHistory`.

`Advisor` discriminator adds: `inAdvisingSystem`, `addedAt/By`, `removedAt/By`.

**Relevant for 2B:** any `instructor`/`assignedInstructors` field on your Offering schema should `ref: "User"` and can assume the referenced doc has a `role` of `advisor`/`coordinator`/`administrator` (no separate `Instructor` model exists — staff who teach are just `User` docs, presumably filtered by role at the application layer since there's no dedicated `instructor` role literal in the discriminators above).

### Academic Term Schema (2A) — reqs 16/17

`server/src/models/AcademicTerm.js` exists (model name `AcademicTerm`, **not** `Term`). Fields: `academicYear` (string, format `YYYY/YYYY`), `season` (enum `Winter`/`Spring`/`Summer`), `registrationStartDate`, `registrationEndDate`, `termStartDate`, `termEndDate`, `teachingStartDate`, `teachingEndDate`, `advisingDeadline`, `swapDeadline`, `createdBy` (ref `User`).

Compound unique index on `{ academicYear: 1, season: 1 }` — this is the natural key you'll reference from an Offering (`academicYear` + `season`, or by `AcademicTerm` ObjectId — recommend ObjectId ref, see proposal below).

Has a `pre("validate")` hook enforcing date ordering (registration before term, teaching within term, advising deadline after registration, swap deadline after advising deadline, etc.) — useful pattern to mirror for your own offering-slot validation (lecture/tutorial/lab times, capacity vs. assigned count).

Routes/controller for this exist and are **fully wired**: `server/src/routes/terms.routes.js` + `server/src/controllers/terms.controller.js`, mounted at... **gap found, see below.**

### Course Catalogue Schema (2A) — reqs 16–21, 128

**Does not exist yet.** No `Course.js` model, no `courses.routes.js`, no `courses.controller.js` found anywhere in `server/src`. This is a real gap: your Offering schema needs to reference a `Course` document (course code, name, credit hours, course type, faculty/major, recommended semester, offering season, prerequisites — per reqs 18–21 in the requirements sheet), but that model hasn't landed yet.

**This blocks you per the team's own merge pipeline** (`docs/team-distribution.md`): Wave 1 is `1A + 2A` populating the course catalogue before Wave 2 (`1B + 2B + 5B`) connects to it. If 2A hasn't merged `Course` yet, you can build your Offering schema and routes against a **mock/stub Course shape** now (as the plan's Phase 1 intends), but don't wire a real `ref` dependency into shared `main` until 2A's model lands — otherwise your migrations/tests will break.

### Course Offering Schema (2B)

**Does not exist yet** — this is your work. No `Offering.js` model, no `offerings.routes.js`/`offerings.controller.js` found.

### Routing gap (not a 2B blocker, but worth flagging to the team)

`server/src/app.js` only mounts `/api/health` and `/api/auth`. **`terms.routes.js` is written but never mounted in `app.js`.** 2A (or whoever owns that merge) needs to add:
```js
import termsRoutes from "./routes/terms.routes.js";
app.use("/api/terms", termsRoutes);
```
Flag this to 2A/whoever reviews their PR — it's an easy miss.

### Shared validation utilities

No shared `utils/` or `validators/` directory exists yet. Each controller (see `terms.controller.js`) currently writes its own inline `validationError()` helper and manual field checks — there's no shared time-clash/overlap-detection utility. If 2B needs overlap detection for lecture/tutorial/lab slots (req 25/26: "must not create a timetable conflict"), you'll likely be the first to write it. Worth proposing it as a shared `server/src/utils/scheduling.js` so 3A/4A don't duplicate it later for student schedule conflict checks.

### Auth/middleware conventions (1A/1B)

`server/src/middleware/auth.js` exports `authenticate` (JWT bearer check, attaches `req.user`) and `requireRole(...roles)` (checks `req.user.permissionRole`). `terms.routes.js` shows the pattern to follow:
```js
router.use(authenticate, requireRole("administrator"));
```
For offerings, reqs 22–27 are all `Administrator`-only actions, so mirror this exact pattern.

### Response/error conventions

Controllers return `res.status(201).json({ message, <resource> })` on create/update, `res.json({ <resourcePlural> })` on list, and throw `Error` objects with a `.statusCode` property caught by the global `errorHandler` (which returns `{ status: "error", message }`). Duplicate-key errors (`error.code === 11000`) are caught and re-thrown as 409s. Follow the same shape for consistency.

### `.env` / MongoDB

`server/.env` has `MONGO_URI` pointed at a MongoDB Atlas cluster, database name `university_scheduling`, plus `JWT_SECRET`/`JWT_EXPIRES_IN`, `PORT=5000`, `CLIENT_ORIGIN`. Already confirmed working (server connects and seed script runs).

### Postman collections

None found in the repo. No `.postman_collection.json` or `/docs` test examples beyond this audit doc.

---

## Summary: what 2B needs to do before coding

1. **No Course model exists yet** — build your Offering schema's `course` field as a `ref: "Course"` ObjectId now (matching the eventual 2A shape), but test locally against a stub/mock until 2A merges Wave 1.
2. **Follow the `AcademicTerm` pattern** for your own model file structure, validation hooks, and date/enum handling.
3. **Reference `AcademicTerm` by ObjectId**, not by duplicating `academicYear`/`season` strings, to stay normalized (see proposal below).
4. **Reuse the `authenticate` + `requireRole("administrator")` middleware pattern** from `terms.routes.js` for all 5 of your routes.
5. **Match the response/error JSON shape** used in `terms.controller.js`.
6. **Nobody has written overlap/time-clash detection yet** — you'll likely be first; consider proposing a shared `utils/scheduling.js`.
7. **Flag the unmounted `terms.routes.js` bug** to whoever owns `app.js`/2A merges.
