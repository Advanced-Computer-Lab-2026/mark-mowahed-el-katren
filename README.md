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

The client runs at `http://localhost:5173` and expects the API at `http://localhost:5001/api` by default. Set `VITE_API_URL` to override the API URL.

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

To create development accounts, run `npm run seed` from `server`. The seed clears the `users` collection before inserting test accounts. All seeded accounts use the development-only password `Password123!`; do not use it outside local testing.
