[Evaluation setup and complete account guide](docs/evaluation-guide.md) — team-safe instructions for the compact 32-account database.

# mark-mowahed-el-katren

## Persistent evaluation database — compact roster

The evaluation starts with exactly **15 advising students and 10 normal students**, plus
**5 advisors, 1 coordinator and 1 administrator: 32 accounts total**. Related cases share
students across independent terms. Do not reset between ordinary demonstrations: reject
and resubmit requests where appropriate, and use the clean accounts for live creation.

The original ten advising login names are retained. Their academic profiles/assignments
are matched to the cases below; do not use the old large-roster guide. All passwords are
**Password123!**. The full current roster is in ignored `server/.evaluation/accounts.csv`.

### Start, persist and reset

The compact database is prepared locally. Stop any old demo on port 5002, then from server/:

```powershell
npm.cmd run evaluation:start
```

From client/ in a second terminal:

```powershell
$env:VITE_API_URL = "http://127.0.0.1:5002/api"
npm.cmd run dev -- --port 5173 --strictPort
```

Open **http://localhost:5173**. Log out of any previous demo first. Separate browser
profiles allow simultaneous staff/student logins. Ctrl+C preserves records and Google
connections. The launcher uses its own local MongoDB replica set on **27028**, database
**university_evaluation**, and ignores the application's normal MONGO_URI. It bypasses
startup override reseeding. Do not run the ordinary server dev command alongside it.

| Command in server/ | Purpose |
|---|---|
| `npm.cmd run evaluation:prepare` | First preparation only; refuses populated evaluation data |
| `npm.cmd run evaluation:start` | Resume persisted work without reseeding |
| `npm.cmd run evaluation:inspect` | With evaluation stopped, inspect saved records and references |
| `npm.cmd run evaluation:check` | Test the compact roster in a disposable copy; no external provider calls |
| `npm.cmd run evaluation:compact` | One-time migration from the previous oversized roster; makes a private EJSON backup first; already applied locally |
| `npm.cmd run evaluation:reset` | Explicitly replace only this local evaluation DB, its progress, IDs and blank results |
| `npm.cmd run evaluation:mail-test` | After SMTP setup, send one real coordinator delivery test |

**Seed updated 27 November 2026** (session groups now meet as often as their hours need; Adam Fady's approved removal history restored). A database prepared earlier keeps the old data until `evaluation:reset`, which erases its progress. Details and commands: [docs/evaluation-guide.md](docs/evaluation-guide.md#seed-update-27-november-2026-what-changed-and-how-to-apply-it).

A reset deletes local Calendar connections, but not events already created at Google.
Disconnect first if testing that flow. Deadlines are set at preparation (+30 days for the
main QA term); restarting does not move them. The installed MongoDB executable is reused
without touching its Windows service/data. On a new machine use npm.cmd ci, then prepare;
if MongoDB is not installed, the existing development dependency downloads an executable.

### Staff and advising students

Staff: mina.coordinator@guc.edu.eg, nadia.admin@guc.edu.eg, and advisors
ahmed.advisor@guc.edu.eg, mariam.advisor@guc.edu.eg, omar.advisor@guc.edu.eg,
salma.advisor@guc.edu.eg, youssef.advisor@guc.edu.eg.

All student logins below end in **@student.guc.edu.eg**. Use Salma unless Ahmed is named.
Select the fixture's term in Schedule: the main QA term is in manifest.json, payment cases
use Winter 2029/2030, and bachelor/mandatory cases use Winter 2028/2029. Current real-course
normal schedules use Winter 2026/2027. QA year labels are synthetic; actual teaching dates
are shown in the UI. Accounts cover both CS/DMET and good standing/probation.

| Advising login | Starting state and live demonstration |
|---|---|
| nora.nabil | **Clean workspace:** no schedule or requests, preferences supplied. Advisor → Students → Nora → Schedule → create a draft; select courses and assign sessions live. |
| karim.samir | Complete valid QA draft: mark ready → inspect as student → process. Also has a paid wallet receipt in the payment term. |
| farah.tarek | Probation, failed/unattended courses and allowance restrictions. Ahmed → Students → Farah. |
| yassin.adel | Bachelor-eligible with an empty draft; Ahmed can add the project and build the accompanying schedule live. |
| maya.hany | Incomplete QA 101/QA 104 draft: assign lecture/tutorial/lab and mandatory lecture. Separate pending extra-hours request: Mina approves/rejects; Maya chooses settlement. Rejected/withdrawn/refunded history. |
| adam.fady | Ahmed's mandatory-removal cases: Mina approves pending MATH 103 or rejects PHYS 101; approved/rejected history already exists. |
| jana.wael | Incomplete private graduation draft: edit/save/reload; coordinator cannot see it before submission. Cancelled deferred-charge history. |
| seif.ashraf | Submitted graduation plan: return with a note, revise/resubmit, then accept. Also a processed timetable with history and paid gateway receipt. |
| lina.hossam | Accepted graduation plan visible to the student; deferred-payment confirmation. |
| ziad.mostafa | Inactive-account refusal; holds the single FULL lecture seat. Leave this reservation untouched for capacity tests. |
| s2.exit | One pending exit-exam request and rejected history. Mina can reject → Salma revises/resubmits → Mina approves. No need for separate students per decision. |
| s2.review | Ready schedule with three pending requests: approve lecture, reject tutorial, withdraw lab as the student. Earlier approved/rejected/withdrawn history exists. |
| m9.wallet | Awaiting payment; sufficient wallet balance. Pay once, inspect receipt and updated balance. |
| m9.short | Awaiting payment; wallet too small. Attempt wallet payment: no state/balance change; then use Stripe. |
| m9.failed | Failed historical gateway attempt; retry with Stripe, demonstrate decline/cancel/retry/success. |
| s2.instready | Req 92: chose the next installment and has open installments. Open the request, confirm the charge once: status Deferred, charge linked to installment 2, courses active, wallet unchanged. |
| s2.instnone | Req 92: chose the next installment but has no installment. The Confirm button is disabled with the reason; nothing changes. |

For graduation creation, start from **Students → student → Graduation plan**, not the
plan list. The list contains existing plans only. Nora provides a clean new-plan workspace
as well as clean scheduling; use Jana/Seif/Lina for manageable near-graduation cases.
Review available alternatives in slot changes: the lecture's current group is 2, so group
1 is the alternative for approval. A pending decision is consumed when performed; use the
same student's resubmission flow for another decision instead of expecting a second copy.

### Normal students

| Normal login | Starting state and live demonstration |
|---|---|
| nora.normal | **Clean:** no schedule/requests; semester 3 CS. Mina: Students → Overview → Schedule group → Assign to group → Assign student. |
| hassan.normal | **Clean:** no schedule/requests; semester 6 CS. Mina can assign a matching schedule group from the student's Overview. |
| eval.current-normal | Current real-course timetable, print and Google Calendar synchronization. |
| s2.normalone | Group 5CS1, no swap yet. Submit a new request for 5CS2 live. |
| s2.normaltwo | Group 5CS2, matching counterpart for a 5CS1 swap. |
| s2.normalwrong | Different courses: cannot complete an incompatible swap. |
| eval.swap-open | Existing open swap and withdrawn history. Complete with a matching peer OR withdraw; a new request can then be submitted. |
| eval.swap-completed | Completed swap history. |
| eval.swap-completer | Counterpart to the completed swap. |
| sem3.dmet.a | DMET semester 3 with a processed real-course timetable. |

### Data and remaining integration checks

The catalogue retains 75 repository courses (10 electives), the shared Seminar fixture
(CSEN 1010 is a synthetic code), and 14 labelled QA courses. It is repository curriculum
coverage, not a fresh certification against an official curriculum. Offerings, published
and draft groups, full/conflicting alternatives, previous/current terms and report history
remain available without adding more students. Search/export can reuse histories across
dates and statuses for the same students. Cases are preconditions, not a full-sprint pass.

Ignored local references: accounts.csv (all 32 identities and scenarios), manifest.json
(IDs/terms), inventory.json (counts/statuses), fixtures/sprint2-results.csv (blank results),
mail-routing.json (private recipient routing). The migration saves before-compact-*.ejson
for recovery; those private archives contain the old roster but are not active DB accounts.

Real SMTP delivery remains **deferred at the user's request**. Ten private inboxes remain
mapped, with the coordinator on the designated priority inbox. Login/visible identities
are unchanged by delivery routing. Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS
and an authorized MAIL_FROM in ignored server/.env later; restart and run mail-test.
Port 465 uses implicit TLS; other ports use STARTTLS when advertised; SMTP_REQUIRE_TLS=true
makes TLS mandatory. Staff identity is included in the body; SMTP uses its authorized sender.
Missing/unmapped recipients fail closed and evaluation never falls back to Ethereal.
SMTP acceptance is not proof that a message reached an inbox; inspect inbox/spam manually.

Preparation, compaction and checks capture mail locally and do not contact Stripe/Google.
Scheduled reminders are off unless EVALUATION_REMINDERS=true is explicitly configured.
To add a new account live, add its private delivery route before email testing. In-app
notifications remain available if SMTP is unconfigured. Do not display/commit private maps.

Stripe remains the only gateway using the existing ignored test key. Historical paid,
failed and deferred records do not prove live integration. Make a fresh checkout and check
the amount, return, single receipt and pi_ reference. Google retains the existing OAuth
credentials and port-5002 callback: use eval.current-normal → My schedule → Google Calendar,
connect, sync, enable GUC Schedule in Google, inspect the teaching dates, sync again for
no duplicates, then disconnect. Restart should preserve the connection. External consent,
event delivery and real inbox acceptance still require live provider testing.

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
5. Run `npm run seed:evaluation` to fill the database. **This deletes existing data in the database `MONGO_URI` points to**, so check that address first. It clears users, terms, courses, offerings, schedule groups, schedules, override and extra-hours requests, extra-hours financial records, transcripts, graduation plans, exit-exam requests and calendar connections. Notifications, preferences and wallet transactions are left in place.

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

With real SMTP in development, also set `MAIL_REDIRECT_TO` to an inbox you own. Every email, including reset codes and notifications, then goes there instead, with the intended recipient at the start of the subject (`[to nora.nabil@student.guc.edu.eg] Reset your password`). Without it, seeded accounts' real GUC addresses receive the mail. Production ignores the setting.

The health endpoint is `GET /api/health`.

## Google Calendar synchronization

Req 116 uses a server-side Google OAuth flow and creates a separate **GUC Schedule** calendar. The application requests only the `calendar.app.created` scope, never requests or stores a Google password, and encrypts the reusable refresh token before saving it.

1. In a Google Cloud project, enable the Google Calendar API and configure the OAuth consent screen.
2. Create an OAuth 2.0 **Web application** client.
3. Add `http://localhost:5000/api/calendar/google/callback` as an authorized redirect URI. Google requires an exact match, including scheme, host, port and path.
4. Copy `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` and `GOOGLE_CALENDAR_REDIRECT_URI` into `server/.env`.
5. Generate a separate 32-byte token-encryption key and set `CALENDAR_TOKEN_ENCRYPTION_KEY`:

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```

Do not commit any of these values. The client secret and encryption key belong only on the API server. Production must use an HTTPS client origin and the corresponding HTTPS callback registered with Google.

## Payment gateway

The demo launchers default to Stripe Checkout in test mode. Set `STRIPE_SECRET_KEY` to a `sk_test_` key in the ignored `server/.env`; missing or live keys stop the demo with a setup message. Stripe's test cards are 4242424242424242 (succeeds) and 4000000000000002 (declined), with any future expiry and CVC. Card details are entered only on Stripe's page and never reach this server. Payments need transactions, so use a replica set or Atlas. Stripe is the only gateway in ordinary server startup too; missing credentials produce an error.

To try it: an advisor submits extra hours for an advising student with a draft, the coordinator approves them, and the student opens **Extra hours**, chooses **Pay Now**, then pays. Stripe hosts the card form. A wallet has no top-up: refund a paid record from **Extra-hours financials** to give a student a balance.

## Same demo on any computer

Use this to test with the same accounts and data on every laptop. It needs Node, the code and a Stripe test key in `server/.env`; no Atlas or MongoDB installation is required.

```
cd server && npm install && npm run demo
cd client && npm install && npm run dev      # in a second terminal
```

`npm run demo` starts the API on a temporary database with the accounts below, plus Member 9's payment students (`m9.wallet@student.guc.edu.eg`, `m9.failed@student.guc.edu.eg` and others; it prints the list) and 70 students from semesters 1 to 10, with several groups for every course ([docs/demo-students.md](docs/demo-students.md)). Every password is `Password123!`. It never uses `MONGO_URI`, so it can't change a shared database. Ctrl+C stops it and deletes the data, so each start is fresh, and you need to log in again.

The first run may download MongoDB (about 600 MB), so run it once on each laptop before testing day; later runs need no download. New gateway payments use Stripe. The local sandbox checkout has been removed. Never commit a key.

To add only the payment students to another database that already has the evaluation accounts, see the top of `server/src/seed/seed-member9.js`. It changes nothing without `--yes`.

To add Member 2 + Req 69 test students (`m2.*@student.guc.edu.eg`) and an open `Winter 2028/2029` advising term on top of `npm run seed:evaluation`, run from `server/`:

```bash
npm run seed:member2              # dry-run preview (makes no changes)
npm run seed:member2 -- --yes     # create or reset m2.* scenarios
npm run seed:member2 -- --remove  # remove only m2.* data and unused demo term
```

## Development accounts

### Sprint 2 manual acceptance kit

For Stripe-hosted test checkout, configure `STRIPE_SECRET_KEY` with a test key in the ignored
`server/.env` and run `npm.cmd run demo:sprint2` (`demo:sprint2:stripe` remains an alias). Fixture construction remains local;
new manual gateway attempts use Stripe. Client API address remains port 5002. Restarting the
demo resets the disposable data. Never commit a secret key.

Run `npm.cmd run demo:sprint2` in `server/` for a disposable replica set with the evaluation
accounts, payment fixtures, and dedicated Sprint 2 students, courses and workflows. It starts
the API at `http://127.0.0.1:5002/api`; set the client's `VITE_API_URL` to that address before
starting Vite. It never uses the configured application database. Email stays in a local viewer,
new gateway payments use Stripe, and Ctrl+C deletes the run. Historical seeded receipts are explicitly marked FIXTURE records. `check:sprint2` constructs historical fixtures locally and does not make gateway calls.

Use the [Sprint 2 manual suite](docs/sprint-2-manual-tests.md) for exact launch commands,
accounts, fixture keys, requirement coverage, ordered cases, role/failure/race checks and the
optional real Google Calendar test. Each launch writes IDs/accounts to
`server/.temp/sprint2-manifest.json` and a blank spreadsheet to `server/.temp/sprint2-results.csv`.
Save completed results elsewhere before resetting. `npm.cmd run check:sprint2` validates a
separate disposable seed through fixture assertions and HTTP smoke checks; it is not a manual
acceptance pass. Use `npm` instead of `npm.cmd` outside Windows.

To create development accounts and a clean test environment, run `npm run seed:evaluation` from the `server` directory. This command chains three seed scripts together (`seed`, `seed:courses`, and `seed:transcripts`) to populate the database with exactly 10 advising students (with proper majors, GPA, and derived academic standing), 5 advisors, 1 coordinator, 1 administrator, and the complete MET curriculum of 75 courses (core and electives, with prerequisites and assumed offering seasons (odd semesters Winter, even semesters Spring, electives Spring)).

The seed clears the collections before inserting test data. All seeded accounts use the development-only password `Password123!`; do not use it outside local testing.

Member 5's historical scenarios are in the [Member 5 test guide](docs/member-5-test-guide.md). Its `seed:req36` and `seed:req84-95` commands currently point to missing files; use the prepared evaluation accounts instead. The local [private evaluation account guide](server/.evaluation/EVALUATION_GUIDE.md) documents all 32 accounts, test opportunities, delivery destinations and seed dependencies. It is deliberately ignored by Git because it contains private mail routing.


## Project documentation

- [Project guide](CLAUDE.md): conventions and essential constraints.
- [Architecture and contracts](docs/architecture.md): shared model/API integration rules.
- [Team ownership](docs/team-ownership.md): active Sprint 2 assignments and dependency caveats.
- [Verification](docs/verification.md): historical results and outstanding checks.
- [Design foundation](design/README.md): UI/UX agreement, shared components and redesign status.
- [Requirements workbook](docs/project-requirements.xlsx): shared specification. Root workbook and CSV exports are local, ignored convenience copies. Their cell values matched the tracked workbook during cleanup on 2026-11-03; numeric serialization differed.

## Development utilities

Run scripts from server/ and inspect their targets before use. seed:evaluation can remove existing data; it is not a routine startup command. It does not create a complete schedule/offering scenario.

The legacy helper `node src/seed/seed-advising-schedules.js` creates/updates sample advising schedules and requires existing suitable data, including a published offering. It is superseded for the evaluation workflow and writes to the configured database; do not run it on the prepared evaluation data.

`npm run seed:preferences` (or `node src/seed/seed-scheduling-preferences.js`) upserts scheduling preferences for four advising students (Nora, Karim, Farah, Yassin) in the latest Spring term. Non-destructive: it updates existing preference documents or creates new ones. Requires existing users and terms from seed:evaluation.

The old hard-coded update_student.js/create_swap_group.js and personal-path extract.py scripts were removed during cleanup. Their source remains in Git history. Use maintained models, documented seeds and configurable development utilities for future fixtures.

Advisor notification mail may use Ethereal in development through config/mailer.js, separately from the password-reset JSON transport described above. Neither proves delivery to a real GUC inbox.


### Local Member 6 stress-test seed and manual scenario

The ignored `server/src/seed/seed-member6.local.js` first runs the exact three evaluation seed scripts, then adds test data. It preserves the original 19 accounts, passwords, student IDs, advisor assignments, GPAs and 75 catalogue courses. It adds offerings, isolated terms/drafts, transcript entries for Yassin/Adam, 40 extra-hours requests, 8 financial records and 10 override requests. No additional seed files or launcher are needed.

**Reset warning:** this replaces evaluation data in the database named by `server/.env` `MONGO_URI`. Run only against your disposable development database. Log out before resetting; log in again afterward because user IDs change. From `server/`:

```powershell
node src/seed/seed-member6.local.js --reset
```

Start server/client normally and open `http://localhost:5173`. A successful refund/cancellation requires a MongoDB replica set; follow the local setup at the start of this README. The seed prints whether transactions are available. Do not disable transactions to make a test pass.

All accounts use **Password123!**. Use separate browser profiles/private sessions for simultaneous roles; tabs in one profile share login storage.

| Role/person | Login | Student ID |
|---|---|---|
| Coordinator Mina | mina.coordinator@guc.edu.eg | - |
| Administrator Nadia | nadia.admin@guc.edu.eg | - |
| Advisor Salma (Yassin) | salma.advisor@guc.edu.eg | - |
| Advisor Ahmed (Adam) | ahmed.advisor@guc.edu.eg | - |
| Advisor Mariam (Karim) | mariam.advisor@guc.edu.eg | - |
| Yassin | yassin.adel@student.guc.edu.eg | 65-22342 |
| Adam | adam.fady@student.guc.edu.eg | 66-32342 |
| Karim (probation) | karim.samir@student.guc.edu.eg | 64-12346 |
| Normal student | nora.normal@student.guc.edu.eg | 69-62341 |

**Fixture map.** All terms below are Winter. Years separate independent tests; the future terms are synthetic scenarios, not a real academic progression. Financial confirmation dates are deliberately fixed in November 2026 to make filtering repeatable.

| Academic year | Yassin / Salma | Adam / Ahmed |
|---|---|---|
| 2026/2027 | Pending request for approval | Approved request awaiting settlement choice |
| 2027/2028 | Paid EGP1,600; reference M6-2027-PAID; safe refund | Unpaid deferred EGP1,600; M6-2027-DEFERRED; safe cancellation |
| 2028/2029 | Clean 28-hour draft; failed ELCT 201 mandatory; 26 rejected records for pagination | Clean 28-hour draft; failed CSEN 605 for repeated pricing |
| 2029/2030 | Independent pending request for rejection | Independent pending request for withdrawal |
| 2030/2031 | Approved request for Pay Now | Approved request for Next University Installment |
| 2031/2032 | Paid, processed schedule: refund must fail | Deferred, missing installment line: cancellation must fail |
| 2032/2033 | Paid course missing ownership marker: refund must fail | Another valid deferred charge; use for a second cancellation or race |
| 2033/2034 | Paid at Cairo 2026-11-06 00:00:00.000 | Deferred at Cairo 2026-11-06 23:59:59.999 |

Karim also has a Winter 2028/2029 draft for probation refusal. Salma and Ahmed each have **3 pending overrides and 2 decided overrides**. These are separate from extra-hours requests.

**Run the following in order.** Record screenshots plus before/after statuses and wallet amounts. A disabled button alone is not proof of backend rejection. DevTools Network is useful for checking failed requests and duplicate actions; never share bearer tokens.

1. **Override UI warm-up (supporting UI, not one of your nine FRs).** Log in as Salma and open Dashboard > Your work. Expand Waiting for your decision: expect three pending overrides, one each for capacity, prerequisite and time conflict. Check the long multiline reason wraps. Expand Decision history: expect one Approved and one Rejected row. Approve one pending request, cancel a rejection confirmation on another, then actually reject it. Counts should move from 3 pending/2 decided to 1 pending/4 decided; Cancel must not change them. Reload to verify persistence. Ahmed has his own equivalent five records. Check keyboard expansion, visible focus, the light theme and both sidebar states. An override approval must not activate extra hours or remove mandatory-course protection.

2. **FR85: search, status and pagination before mutations.** Log in as Mina. Expand Dashboard > Your work > extra-hours decisions, then open the full requests list. Search `65-22342`: every matching row must be Yassin. Search `66-32342`: only Adam. Try `999-DOES-NOT-EXIST`: a clear empty result, not old rows. Clear search, change status, and check filters survive opening a record and returning. Search Yassin and choose Rejected: expect 26 archived Winter 2028 requests, enough for two pages at the default 25 rows. Page two must not repeat page one; changing a filter should reset pagination. Test rapid typing and slow network so an old search cannot overwrite the latest result.

3. **FR83: pricing and limits before changing the clean drafts.** As Salma, open Students > Yassin > Extra hours > New request and explicitly choose Winter 2028/2029. Current hours must be 28, allowance 30. Select MATH 501 (4 course hours), request 2 extra hours, enter a reason, and preview: projected 32 hours, **2 x EGP800 = EGP1,600**. Do not submit yet. Try blank reason, zero/negative/fractional extra hours and requesting 1 or 3 instead of the exact overflow of 2: no request should be saved. Try PHYS 101 (5 course hours), 3 extra hours: projected 33, **EGP2,400**, valid ordinary +3 boundary. Try CSEN 501 (6 hours), 4 extra hours: projected 34 but ordinary +3 exceeded, so reject while graduation is unverified. Select MATH 501 plus CSEN 605: projected 36 must be refused regardless of graduation. Courses already in the draft must not be offered again. As Ahmed, repeat the 2-extra-hour preview for Adam's CSEN 605: **2 x EGP1,000 = EGP2,000**, marked repeated. As Mariam, try Karim: probation blocks requesting extra hours. Keep these as previews for now.

4. **FR83/87: stale preview and stale approval.** In Salma's Yassin Winter 2028 form, preview the valid MATH 501 quote. In another tab open Students > Yassin > Schedule > Academic term > Winter 2028/2029 > Edit draft. Remove optional CHEMT 102 (it saves at once; see FR72 below). Return to the old preview and submit: the changed draft must cause a fresh-preview conflict, not preserve the old quote. Add CHEMT 102 back from eligible courses, then refresh the form. Submit one valid request; rapid double-click must produce only one record. A second unresolved request for the same student/term must be refused. Open this request as Mina, then change the draft in Salma's tab again. Approval using the old quote must fail. Reject that stale request with a note, and add CHEMT 102 back. A new request must become possible after rejection. Keep the Winter 2026 pending request untouched for the normal approval test.

5. **FR72: optional removal, mandatory protection and stale edits.** As Salma, open Yassin > Schedule > Academic term > Winter 2028/2029 > Edit draft. The five chosen courses total 28 hours; these base courses intentionally have no assigned sessions. Remove CHEMT 102: it saves at once, so the stored course count becomes 4 and hours become 24, and reloading keeps it removed. ELCT 201 is mandatory because of a failed transcript and must not be removable. If checking the API, omitting ELCT 201 from the saved selection must return a refusal without modifying the draft. Open the draft in two tabs: add or remove a course in one, then try one in the stale second tab; it must be refused with Reload draft, not overwrite the newer draft. Restore CHEMT 102 if you want to repeat the 28-hour pricing test. Repeat optional removal as Mina to cover the coordinator role. Nadia must not gain draft-edit permission. Removing a course with assigned sessions asks first, then releases its seats and removes it; do not use settled MATH 501 for this happy path. Incomplete draft validation warnings are expected and must not prevent saving a permissible incomplete draft.

6. **FR87: normal approval and rejection with notes.** As Mina, open Yassin's **Winter 2026/2027** pending request. Try approval with a blank/whitespace note: no decision. Enter `Approved after reviewing 32 total hours and EGP1600 quote` and approve. Expect Awaiting Payment Choice, a saved actor/note/time and unchanged wallet/draft courses: approval alone must not activate MATH 501. For rejection use Yassin's separate **Winter 2029/2030** pending request. Cancel the confirmation first, verify Pending, then reject with a meaningful note. The student must not be offered payment for this rejected request. Reload both records to confirm persistence. In another browser session, Nadia may read these records but must not approve/reject; a forged API decision must also fail.

7. **FR96: withdrawal and decision race.** As Ahmed, open Adam > Extra hours > **Winter 2029/2030** pending request. Cancel withdrawal first, then confirm: expect Withdrawn and a history entry. Salma may read advising-student records under the merged access policy, but cannot withdraw a request submitted by Ahmed. Try withdrawal on an approved/rejected/paid/deferred record: unavailable/refused. For a race, after a fresh reset open this same pending request as Ahmed and Mina in separate browser profiles. Confirm withdrawal and approval nearly together. Exactly one final state may win; the other action must fail or report the updated state. Run this race after the ordinary tests, or reset before repeating it.

8. **FR90: both settlement choices and conflicting tabs.** As Yassin, open the extra-hours request from the student dashboard or `/student/extra-hours`. Use **Winter 2030/2031**, initially Awaiting Payment Choice. Cancel the Pay Now confirmation once, then confirm. Expect Awaiting Payment; no wallet deduction, financial record or added usable course because the payment-provider implementation is separate. Reconfirming the same choice must not create duplicate history; switching to installment afterward must fail. As Adam, use **Winter 2030/2031**, choose Next University Installment: expect Awaiting Deferred Confirmation, no new installment ledger entry yet. Use Adam's independent **Winter 2026/2027** approved request for two-tab choice racing: Pay Now in one tab, installment in the other. Exactly one choice persists. Choosing another student's request must fail.

9. **FR97: history and privacy.** Before refunds, log in as Yassin and open My extra hours > Financial history (`/student/extra-hours/history`). Expect four paid EGP1,600 records from Winter 2027, 2031, 2032 and 2033. Adam should instead see four deferred records for those years. Open each detail: term, original confirmation time, option, amount, status and reference must agree with the fixture map. The approved/choice-only requests from steps 6/8 must not appear as confirmed financial records. Related request links should open the right request, and Back should preserve context. Yassin must never see Adam's financial history, even by changing a URL/API ID. Record both wallet balances; a fresh fixture starts at zero.

10. **FR100: exact filters, combinations and boundaries.** As Nadia, open Extra-hours financials before doing reversals. With filters cleared expect **8 records: 4 Paid + 4 Deferred**, all EGP1,600. Repeat as Mina. Set start=end **2026-11-06**: expect exactly the two Winter 2033 records (start-of-day and last millisecond), demonstrating Cairo-inclusive date boundaries. Pay Now plus that date returns only Yassin; Next University Installment returns only Adam. Date **2026-11-04** returns four records (Winter 2027 and 2031); **2026-11-07** returns two (Winter 2032); **2026-11-05** returns none. Start after end must show validation without a misleading successful result. Combine student ID, option, status and date; use incompatible Paid + installment before reversals to get an empty result. Clear resets the filters. After step 11, verify Refunded and Cancelled filters and that original confirmation dates stay unchanged. The eight-row financial fixture does not exercise financial pagination; request pagination is covered in step 2.

11. **FR102: money and academic rollback exactly once.** As Nadia, find **M6-2027-PAID**, Yassin, Winter 2027/2028. Record wallet=0, request Paid, six selected courses (32 hours), and the owned MATH 501 addition. Open refund; blank/whitespace reason must fail. Cancel once and verify unchanged state. Then use `Cancelled extra-hours selection after academic review` and confirm. Expect financial/request status Refunded, wallet **EGP1,600**, one refund credit, five selected courses (28 hours), and MATH 501's owned session removed. Original amount/reference/confirmation date remain intact; reversal reason/actor/time are retained. Refresh or retry from a stale tab: no second EGP1,600 credit. As Mina, cancel **M6-2027-DEFERRED** for Adam: expect Cancelled, linked outstanding installment line Cancelled, related course revoked, wallet still **EGP0**, no refund credit. Check both students' histories after refresh. For simultaneous clicks across staff sessions, use the untouched Winter 2033 paid/deferred fixtures after date-filter tests; each record must reverse only once. If MongoDB is standalone, expect the transaction-unavailable error and absolutely no mutation instead of a successful reversal.

12. **FR102: three intentional bad-data refusals.** Use separate untouched fixtures: **M6-2031-PAID** has a processed schedule; **M6-2031-DEFERRED** has no linked installment charge; **M6-2032-PAID** has a requested course without the ownership marker. Attempt the appropriate reversal with a valid reason. Each must refuse with a useful explanation and preserve wallet, record/request status, selected courses and original values. These deliberately inconsistent records test guardrails, not valid production settlement. Do not fix them manually during the test or use them for the happy path. A missing-ledger refusal must also roll back any tentative academic changes inside the transaction. The valid **M6-2032-DEFERRED** remains available as a control.

13. **Final UI/permission/error sweep.** Check advisor Your work collapsed/expanded with real override rows and history; admin should show only the extra-hours disclosure, with financial/student navigation in the sidebar. Notifications belong to the bell, not another advisor dashboard card. Test 1280 and 1920 widths, keyboard Tab/Enter/Space/Escape, long reasons, back links and no horizontal clipping of actions. Disconnect the API while a form/dialog is open: failure should preserve entered reason and permit retry. Try financial staff URLs as students/advisors, coordinator decisions as admin, another student's choice/history, and direct mutation replay from a stale tab. Confirm there are no false success messages. Account for the merged policy: an in-system advisor viewing another advising student is allowed; withdrawing another advisor's request is not.

**Limits and honest completion criteria.** The seed simulates confirmed payments/deferred charges to test FR97/100/102; it does not implement FR91/92 providers. Graduation verification is still external, so a genuinely verified graduating student's >3-hour exception cannot be proved through this seeded UI; refusal while unverified is testable. GPA=3.70 exact-boundary and mixed-rate allocation cases remain service-level tests; the unchanged evaluation accounts provide Karim=3.71 and Yassin=3.69. The seed is not evidence that every prerequisite, transcript or completed schedule is academically valid: its incomplete drafts intentionally support focused tests. A passing checklist needs both correct UI states and persisted effects, including no mutation on failures. Reset only when you deliberately want to restart; the ordered independent fixtures avoid most resets.

### Member 10 testing

Run `npm.cmd run demo:member10` in `server/` and point Vite at `http://127.0.0.1:5002/api`. This reuses the Sprint 2 fixtures, including `s2.graduate`, `s2.planprivate`, `s2.plansubmit`, `s2.planaccept`, `s2.exit`, `s2.exitreject`, and processed schedules for `s2.normalone` and `s2.reopen`. Password: `Password123!`. Reusing these fixtures keeps the graduation prerequisites and schedule contracts consistent; no separate destructive seed is needed.

Manual demos preserve Google OAuth settings. For this launcher register `http://127.0.0.1:5002/api/calendar/google/callback` and set the same `GOOGLE_CALENDAR_REDIRECT_URI` in ignored `server/.env`, alongside the Google client ID/secret and token-encryption key described above. A seed cannot supply Google credentials or user consent. Restarting the demo resets local data; connect from My schedule after logging in. Use cases G01?G08, X01?X04 and K01?K04 in the manual suite. `check:sprint2` remains offline for Google.
