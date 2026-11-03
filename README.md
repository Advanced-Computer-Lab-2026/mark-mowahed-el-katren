# mark-mowahed-el-katren

## Run locally

From the `server` directory, set `MONGO_URI` and `JWT_SECRET` in `.env`. The database name should be `university_scheduling`. Start the API with:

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
- [Design foundation](design/README.md): project-specific redesign starting point and planned deliverables.
- [Requirements workbook](docs/project-requirements.xlsx): shared specification. Root workbook and CSV exports are local, ignored convenience copies. Their cell values matched the tracked workbook during cleanup on 2026-11-03; numeric serialization differed.

## Development utilities

Run scripts from server/ and inspect their targets before use. seed:evaluation can remove existing data; it is not a routine startup command. It does not create a complete schedule/offering scenario.

The maintained helper `node src/seed/seed-advising-schedules.js` creates/updates sample advising schedules and requires existing suitable data, including a published offering. It writes to the configured database; inspect the script before using it.

The old hard-coded update_student.js/create_swap_group.js and personal-path extract.py scripts were removed during cleanup. Their source remains in Git history. Use maintained models, documented seeds and configurable development utilities for future fixtures.

Advisor notification mail may use Ethereal in development through config/mailer.js, separately from the password-reset JSON transport described above. Neither proves delivery to a real GUC inbox.
