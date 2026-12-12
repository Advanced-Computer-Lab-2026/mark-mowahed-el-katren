# mark-mowahed-el-katren

# GUC Academic Advising & University Scheduling System

A full-stack **MERN** academic advising, timetable scheduling, financial settlement, and graduation planning platform built for the **German University in Cairo (GUC) — Faculty of Media Engineering and Technology (MET: CS & DMET)**.

> Quick link for evaluators: [Evaluation Setup & Complete 32-Account Guide](docs/evaluation-guide.md) · [Architecture & Shared Contracts](docs/architecture.md) · [Dated Verification Evidence](docs/verification.md)

---

## Table of Contents

1. [Project Title](#guc-academic-advising--university-scheduling-system)
2. [Motivation](#motivation)
3. [Build Status](#build-status)
4. [Code Style](#code-style)
5. [Screenshots](#screenshots)
6. [Tech/Framework Used](#techframework-used)
7. [Features](#features)
8. [Code Examples](#code-examples)
9. [Installation](#installation)
10. [API References](#api-references)
11. [Tests](#tests)
12. [How to Use (Persistent Evaluation & Demo Guide)](#how-to-use-persistent-evaluation--demo-guide)
13. [Contribute](#contribute)
14. [Credits](#credits)
15. [License](#license)

---

## Motivation

University academic advising and semester registration at scale involve tightly coupled academic, physical, and financial rules that cannot be safely managed over spreadsheets, emails, and disconnected forms. In the GUC MET faculty, **Normal Students** follow cohort-based study-group templates and need conflict-free group swaps, whereas **Advising Students** (students on academic probation with GPA $\ge 3.70$, students with failed or unattended courses, undeclared majors, or transfers) require individualized schedules built collaboratively by **Advisors** and **Coordinators** on top of **Administrator**-published course offerings.

This project was built to replace manual, error-prone advising coordination with a single role-aware, transactional platform that:

- **Eliminates race conditions on physical seats and money:** Uses MongoDB multi-document ACID transactions and optimistic concurrency control (`__v` and `expectedUpdatedAt`) so two advisors can never claim the same final lecture/tutorial/lab seat and two staff members can never refund the same financial charge twice.
- **Enforces GUC MET bylaws on the server:** Computes credit-hour allowances (including the 25% probation reduction rounded up), mandatory failed/unattended course priority, prerequisite chains, room/instructor clashes, multi-meeting weekly session counts, and itemized extra-hours pricing (**EGP 1,000/hr** for repeated courses and **EGP 800/hr** for new courses) strictly on the backend.
- **Unifies all five university stakeholders:** Gives Normal Students, Advising Students, Academic Advisors, Coordinators, and Administrators dedicated workspaces with clear action queues, audit histories, Stripe Checkout / Wallet settlements, PDF receipts, and Google Calendar synchronization.

---

## Build Status

| Layer / Check | Current Status | Evidence Summary |
| :--- | :--- | :--- |
| **Client Production Build** (`vite build`) | **Passing** | `2,149` modules transformed with `0` errors; route-level code splitting keeps main entry chunk at `~295 kB` (`~95 kB` gzip). |
| **Backend Integration Suites** (`node:test`) | **Passing** | `75/75` isolated regression tests + `14/14` helper/mail routing tests passing on temporary replica sets. |
| **Compact Evaluation Suite** (`npm run evaluation:check`) | **Passing** | Fixture integrity verified (`32` accounts, `271` offerings, `23` schedules) + `23/23` end-to-end HTTP checks passing. |
| **UI/UX Multi-Role Sweep** (Headless Chrome CDP) | **Passing (with caveats below)** | `95` route/role states swept at `1280×720`, `1440×900`, `1920×1080`, `200%` zoom, and Dark Mode with `0` console errors and `0` horizontal page overflow. |

---

## Code Style

The codebase enforces consistent formatting, naming, and architectural conventions across `server/` and `client/` (documented in [CLAUDE.md](CLAUDE.md) and [design/ui-ux-agreement.md](design/ui-ux-agreement.md)):

- **Language & Module Standard:** Modern ES2022+ JavaScript using native **ES Modules** (`"type": "module"` in both `server/package.json` and `client/package.json`). Relative imports in the Node.js backend always include the explicit `.js` extension.
- **Formatting Rules:**
  - **Indentation:** 4 spaces across JavaScript, JSX, and JSON files.
  - **Quotes & Semicolons:** Double quotes (`"..."`) and explicit trailing semicolons.
  - **Control Flow:** `async` / `await` throughout controllers, services, and hooks, paired with centralized Express `notFound` and `errorHandler` middleware.
- **Naming Conventions:**
  - **`camelCase`** for variables, functions, Express controllers/services (`extraHoursWorkflow.js`, `sessionAssignment.js`), Mongoose schema fields (`academicStanding`, `tokenVersion`, `assignedCount`), and custom React hooks (`useLoad.js`, `useUnsavedChanges.jsx`).
  - **`PascalCase`** for React components and pages (`DraftEditorPage.jsx`, `WorkspaceHeader.jsx`, `GucCalendar.jsx`) and Mongoose models/discriminators (`User`, `Student`, `CourseOffering`, `ExtraHoursRequest`).
  - **`UPPER_SNAKE_CASE`** for domain constants and configuration limits (`PROBATION_GPA_THRESHOLD`, `EXTRA_HOURS_RULES_VERSION`, `UNIVERSITY_TIME_ZONE`).
  - **`kebab-case`** for REST API resource paths (`/api/advising-schedules`, `/api/extra-hours/financial-records`), CSS design tokens (`--bg-canvas`, `--c-identity`, `--control-height`), and documentation/seed scripts (`extra-hours-contract.md`, `seed-courses.js`).
- **Design System & Security Invariants:**
  - **Token-Only Styling:** All colors, spacing, typography, and dark-mode overrides live in `client/src/styles/tokens.css` (`:root` and `:root[data-theme="dark"]`) and `motion.css`, with WCAG-measured contrast ratios ($\ge 4.5:1$ text, $\ge 3:1$ controls) and `tabular-nums` alignment for GPAs, credit hours, and EGP amounts.
  - **No Native Browser Dialogs:** `window.alert` and `window.confirm` are prohibited; destructive actions use accessible `<dialog>` confirmations and mutations automatically surface timed status popups via `axiosClient`.
  - **Single-Collection User Discriminators & Soft Deactivation:** All five roles live in one `users` collection via Mongoose discriminators, using server-derived `permissionRole` for RBAC and `isActive: false` deactivation rather than destructive user deletion.

---

## Screenshots

### 1. GUC Authentication Portal (`/login`)
Institutional sign-in screen for pre-provisioned `@guc.edu.eg` and `@student.guc.edu.eg` accounts (no self-registration), with OTP password recovery.

![GUC Sign-In Portal](docs/screenshots/01-login-portal.png)

### 2. Normal Student Weekly Timetable & Course Overview (`/student`)
Processed weekly timetable displaying GUC MET lectures, tutorials, labs (including bi-weekly indicators), credit hours, open swap window countdown, and Print / PDF / CSV exports.

![Normal Student Weekly Schedule](docs/screenshots/02-student-timetable.png)

### 3. Academic Advisor Prioritized Work Desk — Dark Mode (`/advisor`)
Opt-in neutral Dark Mode showing the Advisor's unified `Waiting for you` action queue (slot-change decisions, schedules to prepare, graduation plans) and clickable student status metrics.

![Advisor Work Desk in Dark Mode](docs/screenshots/03-advisor-desk-dark.png)

### 4. Advising Draft Schedule Editor & Live Validation (`/staff/students/:id/schedule/drafts/:draftId`)
Interactive advising draft workspace showing live credit-hour tracking (`Selected`, `Allowed`, `Extra`, `Remaining`), Bachelor project eligibility, chosen courses, and clickable blocking validation diagnostics.

![Advising Draft Schedule Editor](docs/screenshots/04-advising-draft-editor.png)

### 5. Coordinator Extra-Hours Requests Queue (`/coordinator/extra-hours`)
Coordinator `Requests` workspace combining Extra Hours, Slot Changes, and Mandatory-Course Removals with Student ID search, multi-criteria filters, itemized EGP charges, and settlement tracking.

![Coordinator Extra-Hours Queue](docs/screenshots/05-coordinator-extra-hours.png)

### 6. Advising Student Extra-Hours Payment Receipt & PDF Export (`/student/extra-hours/history/:id`)
Confirmed student wallet payment receipt (`EGP 1,600.00`) detailing the transaction reference, course breakdown, per-hour rate (`EGP 800.00 / hour`), and one-click PDF download.

![Student Payment Receipt](docs/screenshots/06-student-payment-receipt.png)

### 7. Accepted Multi-Term Graduation Plan (`/student/graduation-plan`)
Student academic record view displaying an accepted multi-term graduation plan, exit-exam status, and full Coordinator decision history.

![Accepted Graduation Plan](docs/screenshots/07-student-graduation-plan.png)

### 8. Administrator Extra-Hours Financial Ledger & Reversals (`/staff/extra-hours-financials`)
Staff financial management ledger supporting `Africa/Cairo` inclusive date-range filtering, reference/student search, CSV export, one-time wallet refunds, and deferred-charge cancellations.

![Administrator Extra-Hours Financial Ledger](docs/screenshots/08-admin-financials-ledger.png)

---

## Tech/Framework Used

### Core MERN Stack
- **MongoDB (`v7.0+` / `v8.x` Replica Set):** Document database using single-collection Mongoose discriminators, partial unique indexes, and multi-document ACID transactions.
- **Express.js (`^4.19.2`):** Modular REST API server written in ES Modules with role-based authorization middleware, structured error handling, and `morgan` HTTP logging.
- **React (`^18.3.1`):** Component-based Single-Page Application (SPA) with lazy route-level code splitting, custom data-loading/unsaved-changes hooks, and accessible `<dialog>` primitives.
- **Node.js (`v20+` / `v22+`):** Backend JavaScript runtime powering the API, native `fetch` provider integrations, `node:crypto` token encryption/hashing, and `node:test` integration suites.

### Additional Libraries, Tools & Integrations
- **Vite (`^5.3.3`) & `@vitejs/plugin-react` (`^4.3.1`):** Fast frontend dev server and Rollup-based production bundler.
- **React Router DOM (`^6.24.1`):** Protected role-aware client routing (`ProtectedRoute`, `PublicOnlyRoute`) and URL-synchronized workspace tabs/filters.
- **Mongoose (`^8.5.0`):** Schema validation, discriminators, pre-validate invariants, and replica-set session transactions.
- **Axios (`^1.7.2`):** Shared HTTP client (`axiosClient.js`) with automatic JWT bearer injection and global action-result feedback popups.
- **JSON Web Tokens (`jsonwebtoken ^9.0.2`) & `bcryptjs` (`^2.4.3`):** Password hashing and stateless session authentication with instant `tokenVersion` logout revocation.
- **Stripe Checkout REST API (`2026-09-30.endive`):** Hosted sandbox card payment sessions, idempotency keys, payment verification, and refunds without card numbers touching the application server.
- **Google Calendar OAuth 2.0 & API v3:** Server-side OAuth 2.0 flow (`calendar.app.created` scope) with AES-256-GCM encrypted refresh tokens (`CALENDAR_TOKEN_ENCRYPTION_KEY`) to sync recurring semester classes in `Africa/Cairo` time.
- **PDFKit (`^0.20.2`):** Server-side generation of downloadable PDF timetables, payment receipts, and deferred-payment confirmations.
- **Nodemailer (`^6.9.14`):** Transactional email transport for 6-digit password-reset OTPs, 2-semester probation warnings, advising reminders, and coordinator messages (supports SMTP TLS, `MAIL_REDIRECT_TO`, Ethereal preview, and offline JSON capture).
- **Lucide React (`^1.52.0`) & Custom CSS Token System:** Consistent iconography paired with custom design tokens (`tokens.css`, `base.css`, `motion.css`) for Light and Dark modes.
- **`mongodb-memory-server-core` (`^10.4.3`) & Chrome DevTools Protocol (CDP):** Zero-touch disposable replica-set demos and automated headless browser verification.

---

## Features

### Sprint 1 — Core Platform & Scheduling Foundation
- **Authentication, OTP Recovery & Session Revocation:** Institutional GUC login (no self-registration), 6-digit single-use email OTP password reset (10-minute expiry, 5-attempt cap, 60s resend cooldown), `tokenVersion`-backed global logout, and role-aware profile pages.
- **Student Directory & Account Lifecycle:** Coordinator/Administrator student directory with search (name, student ID, GUC email), filtering (major, semester, student type, academic standing, active status), GPA updates with automatic `academicStanding` derivation, and history-preserving account activation/deactivation.
- **Advisor Management & Assignment:** Create/manage academic advisor accounts, toggle advising-system participation (`inAdvisingSystem`), view per-advisor assigned student counts, and assign/reassign advising students with preserved assignment history.
- **Academic Term Configuration:** Create and update Winter, Spring, and Summer academic terms with enforced date ordering across term start/end dates, advising deadlines, and group-swap deadlines.
- **MET Course Catalogue & Atomic CSV Import:** Full CRUD for the 75+ GUC MET (`CS` / `DMET`) core, humanities, and elective courses with derived credit hours, prerequisite graph validation, deletion guards, and all-or-nothing transactional CSV bulk import.
- **Course Offerings & Resource Clash Detection:** Create, edit, publish, and unpublish term course offerings with embedded lecture, tutorial, and lab slot groups, real-time remaining capacity (`maxCapacity - assignedCount`), and cross-offering room and instructor overlap prevention.
- **Standard Schedule Templates & Cohort Assignment:** Coordinator builder for conflict-free `ScheduleGroup` templates by major/semester/group number, publishing guards, and atomic normal-student group assignment.
- **Student Timetables, Transcripts, Preferences & Wallet:** Interactive weekly timetable (`GucCalendar`) with PDF/CSV/Print export, semester-by-semester academic transcript history, advising student scheduling preference submissions, in-app notifications, and student EGP wallet ledger.

### Sprint 2 — Advising Workflows, Swaps, Financials, Graduation & Integrations
- **Advising Draft Builder & Live Validation:** Term-first advising draft creation, mandatory failed/unattended course prioritization, eligible course discovery, atomic transactional seat assignment/replacement/release (supporting multi-meeting weekly session groups), live `Selected / Allowed / Extra / Remaining` credit-hour bar, Bachelor project scheduling, and comprehensive pre-review validation.
- **Student Review, Slot-Change Requests & Schedule Processing:** Mark complete drafts `Ready for Student Review`, allow students to submit/withdraw pre-processing slot-change requests, compare alternative slots with clash/seat indicators for staff approval/rejection, finalize (`process`) schedules, and reopen processed schedules with mandatory audit reasons and exportable activity logs.
- **Mandatory-Course Removal Workflow:** Advisor submission of mandatory-course removal requests (first/second makeup eligibility, `>157` completed hours deferral, or restricted CS/Math/Physics pairs) with Coordinator search, Cairo-date filtering, and atomic draft cleanup upon approval.
- **Anonymous Normal-Student Group Swaps:** Submit whole-schedule group swap requests before the swap deadline, browse eligible peer requests anonymously (exact course-set and group match without exposing student identity), and atomically exchange groups and all session seats.
- **Extra-Hours Requests, Pricing & Settlement:** Server-priced extra-hours preview and SHA-256 quote-fingerprinted submission (`EGP 1,000/hr` repeated, `EGP 800/hr` new; probation blocked; 34h cap), Advisor pending withdrawal, Coordinator approve/reject with required notes, and Student settlement choice (`Pay Now` via Student Wallet or **Stripe Checkout**, or `Next University Installment` deferred charge) with downloadable PDF receipts/confirmations.
- **Financial Ledger, Exports & Transactional Reversals:** Staff financial directory with unified search, `Africa/Cairo` date-range filters, CSV export, and atomic one-time reversals (crediting paid charges back to the student's wallet or cancelling unpaid installment charges while revoking owned extra-hours courses).
- **Graduation Plans, Exit Exams & Google Calendar Sync:** Private Advisor multi-term graduation plan drafting, Coordinator review (`Accept` / `Return for changes`), single-failed-course exit-exam requests, unified Inbox/Sent staff-student messaging, consecutive-probation warning emails, and encrypted OAuth 2.0 **Google Calendar** recurring timetable sync.

---

## Code Examples

Below are **6 representative functions** from the codebase illustrating authentication, academic rule calculation, atomic seat transactions, financial wallet settlement, timezone-accurate filtering, and Stripe integration.

### 1. Stateless JWT Authentication with Session Revocation (`server/src/middleware/auth.js`)
Verifies Bearer tokens, enforces `tokenVersion` matching so logging out immediately invalidates older tokens, and blocks deactivated accounts:

```javascript
export async function authenticate(req, res, next) {
    const authorization = req.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) {
        return res.status(401).json({ message: "Authentication required." });
    }

    let payload;
    try {
        payload = jwt.verify(match[1], process.env.JWT_SECRET);
    } catch {
        return res.status(401).json({ message: "Invalid or expired token." });
    }

    const user = await User.findById(payload.sub);
    if (!user || user.tokenVersion !== payload.tv) {
        return res.status(401).json({ message: "Invalid or expired token." });
    }
    if (!user.isActive) {
        return res.status(403).json({ message: "This account is deactivated." });
    }

    req.user = user;
    return next();
}
```

### 2. Server-Side GUC Credit-Hour Allowance & Probation Rule (`server/src/services/advisingAllowance.js`)
Computes a student's standard semester credit-hour allowance and applies the 25% probation reduction (rounded up) when `gpa >= 3.70` on the GUC grading scale:

```javascript
export function getAdvisingAllowance(student) {
    const semester = student.currentSemester;
    if (!Number.isInteger(semester) || semester < 3 || semester > 10) {
        throw Object.assign(
            new Error("Credit-hour allowances are defined only for semesters 3 through 10."),
            { statusCode: 400 }
        );
    }
    if (!Number.isFinite(student.gpa) || student.gpa < 0.7 || student.gpa > 5) {
        throw Object.assign(
            new Error("A valid student GPA is required to calculate the allowance."),
            { statusCode: 400 }
        );
    }

    const baseAllowance = semester <= 4 ? 34 : semester <= 6 ? 30 : semester === 7 ? 28 : 24;
    const isProbation = student.gpa >= PROBATION_GPA_THRESHOLD; // 3.70 on GUC scale
    return {
        baseAllowance,
        standardAllowance: isProbation ? Math.ceil(baseAllowance * 0.75) : baseAllowance,
        isProbation,
        academicStanding: deriveAcademicStanding(student.gpa),
        rulesVersion: EXTRA_HOURS_RULES_VERSION,
    };
}
```

### 3. Atomic Seat Reservation & Replacement (`server/src/services/sessionAssignment.js`)
Conditionally increments `assignedCount` inside a MongoDB transaction only while `assignedCount < maxCapacity`, preventing two concurrent requests from taking the final seat:

```javascript
async function reserveSlotSeat(offeringId, slot, code, type, dbSession) {
    const reserved = await CourseOffering.updateOne(
        {
            _id: offeringId,
            slots: {
                $elemMatch: {
                    _id: slot._id,
                    maxCapacity: slot.maxCapacity,
                    assignedCount: { $lt: slot.maxCapacity },
                },
            },
        },
        { $inc: { "slots.$.assignedCount": 1 } },
        { session: dbSession }
    );

    if (reserved.modifiedCount !== 1) {
        throw Object.assign(
            new Error(`${code} ${type} group ${slot.groupNumber} has no seats left.`),
            { statusCode: 409 }
        );
    }
}
```

### 4. Transactional Wallet Debit & Draft Course Activation (`server/src/services/extraHoursPayments.js`)
Debits the student's wallet using integer piastres/cents arithmetic, logs a `WalletTransaction`, and activates approved courses on the advising draft atomically:

```javascript
async function debitWallet({ viewer, request, at, session }) {
    const student = await Student.findById(viewer._id).session(session);
    const balance = Math.round((student.walletBalance ?? 0) * 100);
    const amount = Math.round(request.totalCost * 100);

    if (balance < amount) {
        throw extraHoursError(409, "Insufficient wallet balance. Use the payment gateway instead.");
    }

    const balanceAfter = (balance - amount) / 100;
    const updated = await Student.updateOne(
        { _id: student._id, walletBalance: student.walletBalance },
        { $set: { walletBalance: balanceAfter } },
        { session }
    );
    if (updated.modifiedCount !== 1) {
        throw extraHoursError(409, "Your wallet changed while paying. Reload and try again.");
    }

    await WalletTransaction.create([{
        student: student._id,
        type: "payment_debit",
        amount: request.totalCost,
        currency: request.currency,
        transactionAt: at,
        relatedEntityType: "request",
        relatedEntityId: request._id,
        balanceAfter,
    }], { session });
}
```

### 5. DST-Safe `Africa/Cairo` Day-Boundary Resolution (`server/src/services/extraHoursFinancials.js`)
Finds the exact UTC timestamp corresponding to `00:00:00.000` in `Africa/Cairo` (accounting for daylight-saving transitions) for inclusive financial date-range filtering:

```javascript
export function cairoDayStart(day) {
    if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        throw extraHoursError(400, "Dates must use YYYY-MM-DD.");
    }
    const utc = Date.parse(`${day}T00:00:00.000Z`);
    let low = utc - 36 * 3600000;
    let high = utc + 36 * 3600000;

    while (low < high) {
        const middle = Math.floor((low + high) / 2);
        if (localDay(middle) < day) low = middle + 1;
        else high = middle;
    }
    return new Date(low);
}
```

### 6. Idempotent Stripe Checkout Session Creation (`server/src/services/paymentGateway.js`)
Creates a hosted Stripe Checkout session in EGP minor units with a deterministic idempotency key and pinned API version:

```javascript
async createCheckout({ attempt, requestId }) {
    const page = `${process.env.CLIENT_ORIGIN || "http://localhost:5173"}/student/extra-hours/${requestId}/payment/${attempt._id}`;
    const session = await stripeRequest("/checkout/sessions", {
        method: "POST",
        idempotencyKey: `checkout-${attempt._id}`,
        body: {
            mode: "payment",
            "allowed_payment_method_types[0]": "card",
            "adaptive_pricing[enabled]": "false",
            "line_items[0][quantity]": "1",
            "line_items[0][price_data][currency]": attempt.currency.toLowerCase(),
            "line_items[0][price_data][unit_amount]": String(Math.round(attempt.amount * 100)),
            "line_items[0][price_data][product_data][name]": "GUC extra credit hours",
            client_reference_id: String(attempt._id),
            success_url: `${page}?returned=1`,
            cancel_url: `${page}?returned=cancelled`,
        },
    });
    return { gatewayReference: session.id, checkoutUrl: session.url };
}
```

---

## Installation

### Prerequisites
- **Node.js** `v20.x` or `v22.x+` (with `npm` `v10+`)
- **Git**
- **MongoDB Community Server** `v7.0+` or `v8.x` configured as a single-node **Replica Set (`rs0`)** *(required for multi-document ACID transactions)* — **OR** use `npm run demo` / `npm run evaluation:start`, which automatically manage a local replica set via `mongodb-memory-server-core`.

### Option A — Quick Zero-Config Demo on Any Machine (Recommended for Fast Testing)

Requires only Node.js (and an optional `sk_test_...` Stripe test key in `server/.env` if testing live card checkout). Downloads or reuses a local MongoDB binary automatically on an isolated temporary replica set without touching any installed database:

```bash
# 1. Clone the repository
git clone https://github.com/Advanced-Computer-Lab-2026/mark-mowahed-el-katren.git
cd mark-mowahed-el-katren

# 2. Install & start the backend demo server (Terminal 1)
cd server
npm install
npm run demo

# 3. Install & start the React Vite client (Terminal 2)
cd client
npm install
npm run dev
```

Open **`http://localhost:5173`** and sign in using any demo account with password **`Password123!`**.

> **Carpool demo (Sprint 3, Member 8):** `npm run demo` also seeds a ready-made carpooling scenario (`seed-member8.js`, or `npm run seed:member8` against your own local DB). Sign in as `carpool.early@student.guc.edu.eg` and `carpool.late@student.guc.edu.eg` (both start 08:30, finishing 14:00 and 18:00); `carpool.driver@student.guc.edu.eg` already offers a 07:45 morning ride (both fit) and a single-seat 14:30 return (only Early fits). The seed prints the ride date on startup. Open **Carpool → Find a ride** for that date.

### Option B — Standard Local MongoDB Replica Set Setup

1. **Enable Replica Set on Local MongoDB:**
   Install [MongoDB Community Server](https://www.mongodb.com/try/download/community), add the following to `mongod.cfg` (on Windows: `C:\Program Files\MongoDB\Server\<version>\bin\mongod.cfg`), and restart the MongoDB service as Administrator:

   ```yaml
   replication:
     replSetName: rs0
   ```

2. **Configure `server/.env`:**
   Create `server/.env` (never commit secret keys):

   ```env
   PORT=5000
   NODE_ENV=development
   CLIENT_ORIGIN=http://localhost:5173
   MONGO_URI=mongodb://127.0.0.1:27017/university_scheduling?replicaSet=rs0
   JWT_SECRET=replace-with-a-strong-32-byte-random-secret

   # Optional: Stripe Checkout Sandbox (Test Mode sk_test_ key only)
   STRIPE_SECRET_KEY=sk_test_your_stripe_test_key

   # Optional: written answers on the advisor handover page (free key from openrouter.ai/keys)
   # Free models allow 20 requests a minute and 50 a day (1000 a day after buying $10 of credits once).
   # OPENROUTER_API_KEY=your-openrouter-key
   # OPENROUTER_MODEL=nvidia/nemotron-3.5-super-vl:free,nvidia/nemotron-3-ultra-550b-a55b:free

   # Optional: SMTP Email Delivery (omit in dev to log OTPs to console / Ethereal)
   # SMTP_HOST=smtp.gmail.com
   # SMTP_PORT=587
   # SMTP_USER=your-account@gmail.com
   # SMTP_PASS=your-app-password
   # MAIL_FROM="GUC Scheduling <your-account@gmail.com>"
   # MAIL_REDIRECT_TO=your-test-inbox@gmail.com

   # Optional: Google Calendar OAuth 2.0 (Req 116)
   # GOOGLE_CALENDAR_CLIENT_ID=your-google-client-id
   # GOOGLE_CALENDAR_CLIENT_SECRET=your-google-client-secret
   # GOOGLE_CALENDAR_REDIRECT_URI=http://localhost:5000/api/calendar/google/callback
   # CALENDAR_TOKEN_ENCRYPTION_KEY=generate-with-crypto-randomBytes-32-base64url
   ```

3. **Initialize Replica Set, Seed & Start:**

   ```bash
   # Terminal 1 — Backend API (http://localhost:5000)
   cd server
   npm install
   npm run db:init
   npm run seed:evaluation   # Warning: clears & seeds the target MONGO_URI database
   npm run dev

   # Terminal 2 — Frontend SPA (http://localhost:5173)
   cd client
   npm install
   npm run dev
   ```

   **What `seed:evaluation` runs (2026-12-12):** `seed` → `seed:courses` → `seed:transcripts` → `seed:member2` → `seed:member9` → `seed:demo-students` → `seed:preferences` → `seed:member8`. The order matters: demo students must come before preferences, which add offerings to the same term. All eight steps rerun cleanly on the same database. Every Sprint 3 feature has data afterwards:

   | Feature | Accounts to use |
   |---|---|
   | Advisor handover | `m9.pending@student.guc.edu.eg` (Pending Payer) has a pending extra-hours request submitted by `ahmed.advisor@guc.edu.eg`. As `mina.coordinator@guc.edu.eg`, reassign them to `omar.advisor@guc.edu.eg`, then open Omar's handover. |
   | Swap availability alerts | `sem5.cs.a@student.guc.edu.eg` (group 1) watches group 2. `sem5.cs.b@student.guc.edu.eg` (group 2) then opens a swap request for group 1, and the first student gets one alert (Winter 2027/2028, swap window open). |
   | Carpooling | `carpool.early`, `carpool.late` and `carpool.driver` `@student.guc.edu.eg`. The rides are dated about ten days after seeding, so seed shortly before demonstrating. |
   | Direct messaging | The `msg.*` accounts below. |
   | Advisor AI | The `ai.*` accounts below. |

   `seed-sprint2.js` (the `s2.*` Sprint 2 QA accounts) is not included: it accepts only the disposable `university_sprint2` or evaluation databases and runs once per database. Those accounts come from `npm run evaluation:prepare` / `evaluation:start`. That compact build keeps a fixed student roster, so it doesn't contain the carpool, `msg.*` or `ai.*` students.

   `npm run seed` (and so `seed:evaluation`) also creates the **Advisor AI schedule-examples demo**: `ai.advisor@guc.edu.eg` and `ai.coordinator@guc.edu.eg` (password `Password123!`), students Yara AI Demo (58-90101, several feasible groups) and Ziad Blocked Demo (58-90102, blocked by full lectures), with AIEX 501-504 in Spring 2030/2031. To reset only that demo, run `npm run seed:advisor-ai -- --yes`; remove it with `-- --remove`. Written explanations need `OPENROUTER_API_KEY`; without it the verified examples still appear.

   `npm run seed` (and so `seed:evaluation` and `npm run demo`) also creates the **direct messaging demo** (Sprint 3, Members 9 and 3), all with password `Password123!`:

   | Account | Who | Ready to show |
   |---|---|---|
   | `msg.student@student.guc.edu.eg` | Laila Mostafa, advising student | 1 unread answer from Nadia; Omar blocked; Hana's account inactive; a 111-message study chat with Youssef ("Load earlier messages") |
   | `msg.advisor@guc.edu.eg` | Tarek Fathy, Laila's advisor | Laila's unread question "Could we discuss the Tuesday lab before I finish my review?" |
   | `msg.advisor2@guc.edu.eg` | Rana Said, advisor | Unrelated to Laila; a colleague chat with Tarek. Use her to show that others' conversations are refused |
   | `msg.outsider@student.guc.edu.eg` | Omar Khaled, normal student | Blocked by Laila; his threatening message waits in Reports |
   | `msg.classmate@student.guc.edu.eg` | Youssef Hamdy, normal student | The long chat with Laila |
   | `msg.inactive@student.guc.edu.eg` | Hana Adel, deactivated | Can't sign in; Laila sees "Account inactive" |

   `mina.coordinator@guc.edu.eg` and `nadia.admin@guc.edu.eg` see **Messages → Reports**, with 1 report waiting and 1 dismissed. To reset only this demo, run `npm run seed:messaging -- --yes`; remove it with `-- --remove`. `npm run seed` itself clears every direct conversation, block and report, because it replaces all users.

### Optional Integration Setup Notes
- **Google Calendar OAuth (`Req 116`):** Enable the Google Calendar API in Google Cloud Console, create a **Web application** OAuth 2.0 client with redirect URI `http://localhost:5000/api/calendar/google/callback` (or `http://127.0.0.1:5002/api/calendar/google/callback` in evaluation mode), and generate `CALENDAR_TOKEN_ENCRYPTION_KEY` via:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
  ```
- **Stripe Sandbox (`Req 91 / 93`):** Use Stripe test card `4242 4242 4242 4242` (succeeds) or `4000 0000 0000 0002` (declined) with any future expiry and CVC. Card details stay on Stripe's hosted page and never touch this server.

---

## API References

All backend endpoints are mounted under `/api` in [`server/src/app.js`](server/src/app.js) (`26` modular routers). Authenticated routes expect `Authorization: Bearer <jwt_token>`.

### Representative Core Endpoints

| Method | Endpoint | Allowed Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check reporting API and MongoDB connection readiness. |
| `POST` | `/api/auth/login` | Public | Authenticate a GUC user (`{ email, password }`) and issue a signed JWT. |
| `POST` | `/api/auth/forgot-password` | Public | Generate and send a 6-digit single-use password-reset OTP. |
| `POST` | `/api/auth/reset-password` | Public | Verify OTP, set a new password, and revoke prior sessions. |
| `POST` | `/api/auth/logout` | Authenticated | Increment `tokenVersion` to revoke all active JWTs for the caller. |
| `GET` | `/api/auth/me` | Authenticated | Return the caller's complete role-specific profile and permissions. |
| `GET` | `/api/terms/current` | Authenticated | Return active running, advising-open, and swap-open academic terms. |
| `POST` | `/api/courses/import` | `administrator` | Validate and atomically import curriculum courses from CSV inside a transaction. |
| `POST` | `/api/offerings` | `administrator` | Create a term course offering with room and instructor clash checks. |
| `POST` | `/api/offerings/copy` | `administrator` | Duplicate published offerings from a prior term into a target term as drafts. |
| `PUT` | `/api/schedules/students/:studentId/standard-group` | `coordinator` | Assign a normal student to a published `ScheduleGroup` and reserve seats. |
| `GET` | `/api/schedules/me` | `normal_student`, `advising_student` | Return the authenticated student's timetable, sessions, and workflow status. |
| `POST` | `/api/advising-schedules/students/:studentId` | `advisor`, `coordinator` | Create an advising draft schedule for an active advising student. |
| `PUT` | `/api/advising-schedules/:scheduleId` | `advisor`, `coordinator` | Save `selectedCourses` on a draft with mandatory-course and version guards. |
| `PUT` | `/api/advising-schedules/:scheduleId/offerings/:offeringId/sessions` | `advisor`, `coordinator` | Atomically assign, swap, or release lecture/tutorial/lab seats in a draft. |
| `GET` | `/api/advising-schedules/:scheduleId/validation` | `advisor`, `coordinator` | Evaluate mandatory courses, prerequisites, clashes, seats, and credit caps. |
| `POST` | `/api/advising-schedules/:scheduleId/ready-for-review` | `advisor`, `coordinator` | Transition a validated draft to `ready_for_student_review` and notify student. |
| `POST` | `/api/advising-schedules/:scheduleId/process` | `advisor`, `coordinator` | Finalize a reviewed schedule, record audit version, and unlock PDF/sync. |
| `POST` | `/api/advising-schedules/:scheduleId/reopen` | `advisor`, `coordinator` | Reopen a processed schedule back to `draft` with a mandatory audit reason. |
| `POST` | `/api/overrides/slot-changes` | `advising_student` | Submit a pre-processing lecture/tutorial/lab slot-change request. |
| `PUT` | `/api/overrides/:id/resolve` | `advisor`, `coordinator` | Approve (with atomic replacement slot move) or reject a slot-change request. |
| `POST` | `/api/swap-requests` | `normal_student` | Submit an open whole-schedule group swap request for desired group numbers. |
| `GET` | `/api/swap-requests/eligible` | `normal_student` | List compatible open swap requests anonymously (requester identity hidden). |
| `POST` | `/api/swap-requests/:id/complete` | `normal_student` | Atomically exchange groups and all session seats between two normal students. |
| `POST` | `/api/mandatory-removals` | `advisor` | Request mandatory-course removal with makeup/deferral academic validation. |
| `PUT` | `/api/mandatory-removals/:id/decision` | `coordinator` | Approve or reject a mandatory removal and clean unprocessed drafts atomically. |
| `POST` | `/api/extra-hours/requests` | `advisor` | Submit a quote-fingerprinted extra-hours request (`EGP 800` / `EGP 1,000` per hr). |
| `PUT` | `/api/extra-hours/requests/:id/decision` | `coordinator` | Re-verify eligibility/quote and approve or reject with a required response note. |
| `POST` | `/api/extra-hours/requests/:id/payments/wallet` | `advising_student` | Settle an approved request from the student wallet and activate draft courses. |
| `POST` | `/api/extra-hours/requests/:id/payments/gateway` | `advising_student` | Start a hosted Stripe Checkout session for an approved extra-hours request. |
| `POST` | `/api/extra-hours/financial-records/:id/reverse` | `coordinator`, `administrator` | Atomically refund a paid charge to wallet or cancel an unpaid deferred charge. |
| `GET` | `/api/extra-hours/financial-records/export` | `coordinator`, `administrator` | Export filtered extra-hours financial records to CSV. |
| `POST` | `/api/graduation-plans` | `advisor` | Create a multi-term graduation plan respecting seasons, prerequisites, and caps. |
| `POST` | `/api/exit-exam-requests` | `advisor` | Submit an exit-exam request for a student with a single unplaceable failed course. |
| `POST` | `/api/calendar/sync` | `normal_student`, `advising_student` | Synchronize processed timetable classes to the student's **GUC Schedule** Google Calendar. |

---

## Tests

The project uses Node.js's built-in test runner (`node:test` and `node:assert/strict`) alongside disposable `MongoMemoryReplSet` fixture/HTTP smoke runners so tests run against the real Express app, real Mongoose models/indexes, and real ACID transactions without mutating shared databases.

### Running Automated Checks

> **Known issue (2026-12-08):** `demo.js` does not read `--sprint2` or `--check`, so `demo:sprint2` and `check:sprint2` start the plain demo. Use the `evaluation:prepare` / `evaluation:start` commands until it is fixed.

```bash
# Run full compact evaluation roster integrity + 23 end-to-end HTTP workflow checks
cd server
npm run evaluation:check

# Run Sprint 2 disposable fixture assertions + 43 HTTP smoke checks
npm run check:sprint2

# Verify production client bundle compilation
cd ../client
npm run build
```

*(Note: Local developer regression suites under `server/test/*.test.js` and `server/test/*.mjs` are executed with `node --test` against an isolated test database and kept git-ignored per repository convention; dated test runs are logged in [docs/verification.md](docs/verification.md)).*

### 6 Representative Automated Test Cases

1. **Test 1 — Role & Authentication Boundary Enforcement (`extraHoursWorkflow.test.js`):**
   Verifies that unauthenticated callers receive `401`, normal students and administrators receive `403` when attempting to preview/submit extra-hours requests, and out-of-system advisors (`inAdvisingSystem: false`) are blocked before any database write occurs.
2. **Test 2 — Mandatory Failed/Unattended Course Protection on Draft Edits (`draftCourseRemoval.test.js`):**
   Verifies that `PUT /api/advising-schedules/:scheduleId` allows removing optional courses (`200 OK`, recalculating total credit hours), but rejects omitting any course with an uncleared `failed` or `unattended` transcript record (`409 Conflict`) unless an approved `MandatoryCourseRemovalRequest` exists.
3. **Test 3 — Extra-Hours Probation Refusal, 34-Hour Cap & Repeated Course Pricing (`extraHoursEligibility.test.js`):**
   Asserts that students with `gpa >= 3.70` are refused even if `academicStanding` was stale, projected schedules exceeding `34` hours are rejected, new courses are priced at `EGP 800/hr`, and previously failed/unattended courses are priced at `EGP 1,000/hr`.
4. **Test 4 — Concurrent Duplicate Submission Race Condition (`extraHoursWorkflow.test.js`):**
   Fires two simultaneous `POST /api/extra-hours/requests` requests via `Promise.all` for the same student and term; verifies via the `one_unresolved_extra_hours_request_per_term` partial unique index that exactly one returns `201 Created` and the other returns `409 Conflict`, emitting only one coordinator notification:
   ```javascript
   const [first, second] = await Promise.all([
       call("/requests", advisor, "POST", { ...input(student), quoteFingerprint: quote.quoteFingerprint }),
       call("/requests", advisor, "POST", { ...input(student), quoteFingerprint: quote.quoteFingerprint }),
   ]);
   assert.deepEqual([first.status, second.status].sort(), [201, 409]);
   ```
5. **Test 5 — Coordinator Approval vs. Advisor Withdrawal Optimistic Lock Race (`extraHoursWorkflow.test.js`):**
   Dispatches `PUT /api/extra-hours/requests/:id/decision` (`approve`) and `POST /api/extra-hours/requests/:id/withdraw` concurrently with the same `version`; verifies that optimistic concurrency (`__v`) guarantees a single winner (`200`) while the losing request fails cleanly with `409 ("This request changed while saving. Reload it and try again.")`.
6. **Test 6 — Transactional Wallet Refund & Double-Refund Prevention (`extraHoursFinancials.test.js`):**
   Executes concurrent `POST /api/extra-hours/financial-records/:id/reverse` calls on a paid `EGP 1,600` charge; verifies that inside the MongoDB replica-set transaction the student's wallet is credited **once** (`+EGP 1,600`), the owned extra-hours course and reserved session seat are rolled back from the draft schedule, and the second reversal attempt is rejected with `409`.

---

## How to Use (Persistent Evaluation & Demo Guide)

The compact evaluation dataset starts with **15 advising students, 10 normal students, 5 advisors, 1 coordinator, and 1 administrator (32 accounts total)**. All seeded accounts use the development password **`Password123!`**. Full details are in [docs/evaluation-guide.md](docs/evaluation-guide.md) and [docs/sprint-2-manual-tests.md](docs/sprint-2-manual-tests.md).

### Persistent Evaluation Launcher (Isolated Replica Set on Port `27028` / API `5002`)

From `server/` in Terminal 1:

```powershell
npm.cmd run evaluation:prepare   # First run only (refuses if data already exists)
npm.cmd run evaluation:start     # Start API on port 5002 preserving saved progress
```

From `client/` in Terminal 2:

```powershell
$env:VITE_API_URL = "http://127.0.0.1:5002/api"
npm.cmd run dev -- --port 5173 --strictPort
```

| Command in `server/` | Purpose |
| :--- | :--- |
| `npm.cmd run evaluation:prepare` | First preparation only; refuses populated evaluation data |
| `npm.cmd run evaluation:start` | Resume persisted work on `127.0.0.1:5002` without reseeding |
| `npm.cmd run evaluation:inspect` | With evaluation stopped, inspect saved records and seat references |
| `npm.cmd run evaluation:check` | Validate compact roster & 23 HTTP workflows on a disposable copy |
| `npm.cmd run evaluation:reset` | Explicitly reset only the local `university_evaluation` database |
| `npm.cmd run demo:sprint2` | Start disposable Sprint 2 acceptance sandbox on port `5002` (resets on exit) |

### Key Staff & Student Demonstration Accounts (`Password123!`)

- **Staff Accounts (`@guc.edu.eg`):** `mina.coordinator@guc.edu.eg` (Coordinator), `nadia.admin@guc.edu.eg` (Administrator), `salma.advisor@guc.edu.eg`, `ahmed.advisor@guc.edu.eg`, `mariam.advisor@guc.edu.eg`, `omar.advisor@guc.edu.eg`, `youssef.advisor@guc.edu.eg`.
- **Advising Student Highlights (`@student.guc.edu.eg`):**
  - `nora.nabil` — Clean workspace with preferences submitted; create draft, add courses, and assign sessions live.
  - `karim.samir` — Complete valid QA draft (mark ready $\rightarrow$ student review $\rightarrow$ process) + paid wallet receipt.
  - `farah.tarek` — Academic probation (`GPA >= 3.70`), failed/unattended mandatory courses, and reduced credit allowance.
  - `yassin.adel` — Bachelor-project eligible with empty draft; add project and accompanying courses live.
  - `maya.hany` — Incomplete draft + pending extra-hours request for Coordinator approval and student settlement choice.
  - `adam.fady` — Pending `MATH 103` / `PHYS 101` mandatory-course removal requests + approved/rejected history.
  - `jana.wael` / `seif.ashraf` / `lina.hossam` — Private draft, submitted, and accepted multi-term graduation plans.
  - `s2.review` — Ready-for-review schedule with pending lecture/tutorial/lab slot-change requests.
  - `m9.wallet` / `m9.short` / `m9.failed` — Wallet payment, insufficient wallet $\rightarrow$ Stripe Checkout, and gateway retry flows.
  - `s2.instready` / `s2.instnone` — Next university installment deferred-charge confirmation and missing-installment guard.
- **Normal Student Highlights (`@student.guc.edu.eg`):**
  - `nora.normal` / `hassan.normal` — Clean normal students ready for Coordinator group assignment.
  - `eval.current-normal` — Processed real-course MET timetable, PDF/CSV export, and Google Calendar sync.
  - `s2.normalone` / `s2.normaltwo` / `eval.swap-open` — Whole-schedule group swap submission, anonymous matching, and completion.

---

## Contribute

Contributions are welcome! As outlined in [Build Status](#build-status), this project is actively evolving and has well-defined engineering improvements ready for contributors.

### High-Impact Areas for Contribution
- Enforcing live `CourseOffering.isPublished` checks across future terms during graduation plan validation (`D03`).
- Implementing a curriculum-backed `getGraduationWindow` resolver in `server/src/services/graduationEligibility.js` to unlock verified `> +3` extra-hours requests for graduating seniors.
- Adding a dedicated client component unit-test suite using **Vitest** and **React Testing Library** for `client/src/components/ui/`.
- Adding a controlled staff action to revert an unedited `ready_for_student_review` schedule back to `draft` when no slot-change requests are pending.
- Automatically cancelling open normal-student swap requests when an administrator deactivates a student account.

### Contribution Workflow
1. Read [CLAUDE.md](CLAUDE.md), [docs/architecture.md](docs/architecture.md), and [design/ui-ux-agreement.md](design/ui-ux-agreement.md) before making schema or UI changes.
2. Create a descriptive feature or bugfix branch from `main` (e.g., `git checkout -b fix/graduation-plan-published-check`).
3. Follow the project's **4-space indentation**, **double-quote**, **ESM `.js` import**, and **CSS token-only** conventions (no raw hex colors or `window.alert`/`window.confirm`).
4. Verify your changes before opening a Pull Request:
   - Run `npm --prefix server run evaluation:check`
   - Run `npm --prefix client run build`
   - Update [docs/architecture.md](docs/architecture.md) or [docs/verification.md](docs/verification.md) if routes, schemas, or verification evidence changed.
5. Open a Pull Request clearly describing the problem, solution, verified scenarios, and any remaining limitations.

---

## Credits

### Official Documentation & Specifications
- **German University in Cairo (GUC) — CSEN 1002 Advanced Computer Lab Teaching Staff:** Project specification, MET curriculum rules, and Sprint 1 & Sprint 2 evaluation rubrics.
- **[React Documentation](https://react.dev/) & [React Router v6 Docs](https://reactrouter.com/):** SPA component architecture, hooks, lazy code splitting, and protected nested routing.
- **[Express.js Guide](https://expressjs.com/) & [Mongoose v8 Documentation](https://mongoosejs.com/docs/):** REST middleware pipelines, single-collection discriminators, optimistic concurrency, and replica-set transactions.
- **[MongoDB Manual — Multi-Document ACID Transactions](https://www.mongodb.com/docs/manual/core/transactions/):** Conditional atomic seat updates (`$elemMatch` + `$inc`) and financial rollback guarantees.
- **[Stripe Checkout Sessions API Reference](https://docs.stripe.com/api/checkout/sessions):** Hosted card checkout, minor-unit pricing, idempotency keys, and payment intent expansion.
- **[Google Calendar API v3 & OAuth 2.0 Web Server Docs](https://developers.google.com/calendar/api/guides/overview):** Scoped `calendar.app.created` authorization, token refresh, and `Africa/Cairo` recurring events.
- **[Node.js Documentation](https://nodejs.org/docs/latest/api/):** Native `node:test` runner, `node:crypto` AES-256-GCM encryption, and ESM resolution.
- **[MDN Web Docs](https://developer.mozilla.org/) & [W3C WCAG 2.1 Guidelines](https://www.w3.org/TR/WCAG21/):** Native HTML `<dialog>` accessibility, `Intl.DateTimeFormat` timezone handling, and contrast ratio formulas.
- **[Nodemailer](https://nodemailer.com/) & [PDFKit Documentation](https://pdfkit.org/):** Transactional email transports and server-rendered PDF documents.

### Articles, Templates & Video Tutorials
- **akashnimare — [Standard `README.md` Template (`foco`)](https://github.com/akashnimare/foco/blob/master/README.md):** Structural template required by the course README rubric.
- **Maya Brennan — [How to de-slopify your designs](https://uxdesign.cc/how-to-de-slopify-your-designs-4c40c57c1dc9) (UX Collective):** Design critique methodology applied during the Sprint 2 UI/UX rubric pass.
- **Net Ninja (YouTube) — [MERN Stack Crash Course](https://www.youtube.com/playlist?list=PL4cUxeGkcC9iJ_KkrkBZWZRHVwnzLIoUE) & [React Router v6 In-Depth](https://www.youtube.com/playlist?list=PL4cUxeGkcC9h7F1LWaQ7MAI8ptg5VjvxJ):** Reference patterns for MERN project structure and nested layout routing.
- **Web Dev Simplified (YouTube) — [Stripe Checkout Node.js Tutorial](https://www.youtube.com/watch?v=1r-F3FIONl8) & [CSS Variables Dark Mode](https://www.youtube.com/watch?v=wodWDIdV9BY):** Reference concepts for hosted Stripe Checkout flows and CSS custom-property theming.
- **MongoDB Official Channel (YouTube) — [ACID Transactions in Node.js & Mongoose](https://www.youtube.com/c/MongoDBofficial):** Reference guidance on `session.withTransaction()` retry semantics.
- **Traversy Media (YouTube) — [Node.js & Express JWT Authentication](https://www.youtube.com/watch?v=mbsmsi7l3r4):** Reference overview for Bearer token middleware patterns.

---

## License

### Project License — MIT License

Copyright (c) 2026 GUC MET Advanced Computer Lab Team (`mark-mowahed-el-katren`).

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.

### Third-Party Services, SDKs & Open-Source Dependency Licenses

This project integrates with external APIs and open-source packages governed by the following licenses:

- **Apache License 2.0 (`Apache-2.0`):**
  - **Stripe Checkout / Stripe API Ecosystem** (used for hosted sandbox card payments, payment verification, and refunds; Stripe client/API specifications and official SDK components are licensed under the [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0) and MIT License).
  - **Google APIs / Google Calendar OAuth 2.0 Ecosystem** (official specifications and client libraries licensed under the [Apache License, Version 2.0](https://www.apache.org/licenses/LICENSE-2.0)).
- **MIT License (`MIT`):**
  - Frontend: `react`, `react-dom`, `react-router-dom`, `axios`, `vite`, `@vitejs/plugin-react`
  - Backend: `express`, `mongoose`, `jsonwebtoken`, `bcryptjs`, `cors`, `morgan`, `pdfkit`, `nodemon`, `mongodb-memory-server-core`
- **ISC License (`ISC`):** `lucide-react`
- **BSD 2-Clause License (`BSD-2-Clause`):** `dotenv`
- **MIT No Attribution (`MIT-0`):** `nodemailer`
- **Server Side Public License (`SSPL-1.0`):** MongoDB Community Server (runtime database engine)
