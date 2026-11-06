# mark-mowahed-el-katren

## Run locally

### Database

Local MongoDB is recommended: reads took about 2ms, against about 300ms for Atlas when measured from one developer machine. Transactions need a replica set, even with one server.

1. Install [MongoDB Community Server](https://www.mongodb.com/try/download/community).
2. Add this to `mongod.cfg` (on Windows, `C:\Program Files\MongoDB\Server\<version>\bin\mongod.cfg`) and restart the MongoDB service as an administrator:

   ```yaml
   replication:
     replSetName: rs0
   ```

3. In `server/.env`, set `MONGO_URI=mongodb://127.0.0.1:27017/university_scheduling?replicaSet=rs0`.
4. From the `server` directory, run `npm install`, then `npm run db:init` once to start the replica set. It is safe to run again.
5. Run `npm run seed:evaluation` to fill the database. **This deletes existing data in the database `MONGO_URI` points to**, so check that address first. It clears users, terms, courses, offerings, schedule groups, schedules, override and extra-hours requests, extra-hours financial records and transcripts. Notifications, preferences and wallet transactions are left in place.

If the API can't connect, check that the MongoDB service is running. It stops if the disk fills up.

### API

From the `server` directory, set `JWT_SECRET` in `.env`. Start the API with:

```bash
npm install
npm run dev
```

From the `client` directory, start the web application with:

```bash
npm install
npm run dev
```

The client runs at `http://localhost:5173` and expects the API at `http://localhost:5000/api` by default. Set `VITE_API_URL` to override the API URL.

## Authentication and profile

The first four requirements are available through the web interface:

- GUC-issued account login with role-aware navigation and no self-registration.
- Password recovery using a six-digit, single-use email code. Codes expire after 10 minutes, allow five attempts, and have a 60-second resend cooldown.
- Secure logout that revokes all JWTs issued before the logout.
- A profile page with common account information and all required student academic, advisor, and schedule-status fields.

Authentication endpoints are:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Sign in with a GUC account |
| `POST` | `/api/auth/forgot-password` | Request a reset code |
| `POST` | `/api/auth/reset-password` | Consume a reset code and set a new password |
| `POST` | `/api/auth/logout` | Revoke the current account's sessions |
| `GET` | `/api/auth/me` | Return the authenticated user's complete profile |

For real email delivery, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and optionally `MAIL_FROM`. Without SMTP settings, development mode uses Nodemailer's JSON transport and prints the reset code to the server console. Production refuses to create an email transport when SMTP is not configured.

The health endpoint is `GET /api/health`.

## Development accounts

To create development accounts and a clean test environment, run `npm run seed:evaluation` from the `server` directory. This command chains three seed scripts together (`seed`, `seed:courses`, and `seed:transcripts`) to populate the database with exactly 10 advising students (with proper majors, GPA, and derived academic standing), 5 advisors, 1 coordinator, 1 administrator, and the complete MET curriculum of 75 courses (core and electives, with prerequisites and assumed offering seasons (odd semesters Winter, even semesters Spring, electives Spring)).

The seed clears the collections before inserting test data. All seeded accounts use the development-only password `Password123!`; do not use it outside local testing.


## Project documentation

- [Project guide](CLAUDE.md): conventions and essential constraints.
- [Architecture and contracts](docs/architecture.md): shared model/API integration rules.
- [Team ownership](docs/team-ownership.md): active Sprint 2 assignments and dependency caveats.
- [Verification](docs/verification.md): historical results and outstanding checks.
- [Design foundation](design/README.md): UI/UX agreement, shared components and redesign status.
- [Requirements workbook](docs/project-requirements.xlsx): shared specification. Root workbook and CSV exports are local, ignored convenience copies. Their cell values matched the tracked workbook during cleanup on 2026-11-03; numeric serialization differed.

## Development utilities

Run scripts from server/ and inspect their targets before use. seed:evaluation can remove existing data; it is not a routine startup command. It does not create a complete schedule/offering scenario.

The maintained helper `node src/seed/seed-advising-schedules.js` creates/updates sample advising schedules and requires existing suitable data, including a published offering. It writes to the configured database; inspect the script before using it.

The old hard-coded update_student.js/create_swap_group.js and personal-path extract.py scripts were removed during cleanup. Their source remains in Git history. Use maintained models, documented seeds and configurable development utilities for future fixtures.

Advisor notification mail may use Ethereal in development through config/mailer.js, separately from the password-reset JSON transport described above. Neither proves delivery to a real GUC inbox.


### Local Member 6 evaluation seed

The ignored `server/src/seed/seed-member6.local.js` runs the same three scripts as `seed:evaluation`, then adds Member 6 fixtures. It uses the same `MONGO_URI` from `server/.env`. **Like evaluation, this resets users, courses, terms, schedules and transcripts**, and also replaces extra-hours records. Check the target development database first.

From `server/`:

```powershell
node src/seed/seed-member6.local.js --reset
```

Use the usual accounts and **Password123!**. No new users, passwords, catalogue courses, MongoDB processes or generated files. Mina Coordinator and Nadia Administrator use the existing request/financial pages.

| Student / assigned advisor | Winter term | Scenario |
|---|---|---|
| Yassin Adel / Salma | 2026/2027 | Pending request: search 65-22342, approve/reject with a note, or withdraw before a decision (FR85/87/96). Rerun to try another decision. |
| Adam Fady / Ahmed | 2026/2027 | Approved request: sign in as adam.fady@student.guc.edu.eg and choose Pay Now or Next Installment (FR90). |
| Yassin / Salma | 2027/2028 | Paid EGP1,600 fixture: history, filters and wallet refund once (FR97/100/102). |
| Adam / Ahmed | 2027/2028 | Deferred EGP1,600 fixture: history, filters and cancellation without wallet credit (FR97/100/102). |
| Yassin / Salma | 2028/2029 | 28-hour draft: remove optional CHEMT 102; ELCT 201 is mandatory. Before removal, request MATH 501 with 2 extra hours for EGP1,600 (FR72/83). |
| Adam / Ahmed | 2028/2029 | Request repeated CSEN 605 with 2 extra hours for EGP2,000 (FR83). |
| Karim / Mariam | 2028/2029 | Existing GPA3.71 blocks extra hours (FR83). |

Select the indicated term in the advisor student workspace. The latest term holds clean drafts. The baseline evaluation accounts, assignments, GPA values, catalogue and transcripts remain intact; additions are two future test terms, offerings, drafts, extra transcripts for Yassin/Adam and Member 6 records. Paid/deferred rows simulate confirmed settlement, not a payment-provider integration. Refund/cancellation success requires your normal MongoDB to run as a replica set. Graduation verification remains an external dependency. The local seed is intentionally ignored and will not exist in a fresh clone.
