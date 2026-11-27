# Evaluation database: team setup and account guide

Snapshot audited 27 November 2026 on feat/DB. Real delivery addresses are omitted. This tracked guide describes the audited starting cases; generated IDs and relative dates can differ on a fresh build. Provider credentials and local routing are not included in Git.

## First-time setup on another laptop

These commands require the feat/DB changes to be committed and available on the team's checkout. They do not exist in an older main checkout. Use Node.js with npm, install development dependencies, and keep internet available for the first MongoDB binary download (or use an installed compatible mongod). The launcher manages its own persistent local MongoDB replica set on port 27028; no Atlas database or separate db:init command is needed.

From the repository root, in PowerShell:

```powershell
cd server
npm.cmd ci
# Only if .env does not already exist:
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd run evaluation:prepare
npm.cmd run evaluation:start
```

In a second terminal, from the repository root:

```powershell
cd client
npm.cmd ci
$env:VITE_API_URL = "http://127.0.0.1:5002/api"
npm.cmd run dev -- --port 5173 --strictPort
```

Open http://localhost:5173. All fixture passwords are **Password123!**. The final database contains **15 advising + 10 normal students + 5 advisors + coordinator + administrator = 32 accounts**. Preparation constructs intermediate templates before reducing them to this final roster.

On later runs, use only evaluation:start and the client dev command; your changes persist. Stop the API with Ctrl+C before inspect, check or reset. To deliberately erase local evaluation progress and recreate the fixtures, run evaluation:reset, then evaluation:start. Do not use npm run seed, seed:evaluation or npm run demo for this compact persistent dataset.

Email, Stripe and Google credentials are machine-local: populate server/.env privately when those integrations are needed. Basic seed preparation does not require them. Real email also needs the approved private server/.evaluation/inboxes.json (ten inboxes and coordinatorInbox), supplied privately before preparation; real destinations are intentionally absent here. Without routing/SMTP, external email is blocked. Do not reset a database merely to configure email; arrange the local mail-routing.json separately. Calendar testing requires Google consent and the configured callback; a copied OAuth configuration alone does not connect an account.

The integration configuration statements below describe the original audited laptop, not a guarantee about a new teammate's environment. The term-date table is also that snapshot; use the newly generated dates on your laptop.

## Seed update, 27 November 2026: what changed and how to apply it

Two seed corrections, verified with `npm.cmd run evaluation:check` on a disposable database (fixture integrity passed with 32 accounts, 271 offerings and 23 schedules; 23/23 workflow checks passed):

- **Weekly meetings per session group.** Draft validation now requires a group to meet as often as its hours need: 2 hours are one weekly meeting, so MATH 301 (4 lecture and 4 tutorial hours) needs two lectures and two tutorials a week, and an odd hour adds a meeting every other week. `seed-member2.js` (Winter 2028/2029, rooms `M2-…`) and the QA 110–113 test courses in `seed-sprint2.js` still created one meeting per type, which showed as "needs two lectures a week, but lecture group 1 has one lecture a week". Both now create the meetings the hours need. All 1,443 session groups in a fresh build meet the rule.
- **Adam Fady's approved removal history.** A teammate's change had moved the approved removal fixture to a student who is not in the final 32 accounts, so it was deleted and `evaluation:check` failed with "MandatoryCourseRemovalRequest: missing approved". Adam again has a failed CHEMP 102 with an approved removal, alongside his rejected EDPT 201 and pending MATH 103 and PHYS 101.

**A database prepared before this update keeps the old data.** Seed changes reach it only by rebuilding it, which deletes every change made in it (demo progress, new requests, payments, Google connections). Without a rebuild, an administrator can instead add the missing meetings in the offering editor (Academic setup → Course offerings → the offering → Edit → Add session with the same type and group number), but Adam's approved history will still be missing.

### Commands

All from `server/`, in PowerShell. Stop the running evaluation API (Ctrl+C in its terminal) before `check`, `inspect` or `reset`.

| Situation | Commands |
|---|---|
| Confirm the seed works, without touching your database | `npm.cmd run evaluation:check` |
| New laptop, no evaluation database yet | `npm.cmd ci` then `npm.cmd run evaluation:prepare` then `npm.cmd run evaluation:start` |
| Existing database, take the corrected seed (erases its progress) | `npm.cmd run evaluation:reset` then `npm.cmd run evaluation:start` |
| Existing database, keep its data | `npm.cmd run evaluation:start` (old seed data stays; fix meetings in the offering editor if needed) |
| Look at the saved database without changing it | `npm.cmd run evaluation:inspect` |

Then the client, in a second terminal from the repository root:

```powershell
cd client
$env:VITE_API_URL = "http://127.0.0.1:5002/api"
npm.cmd run dev -- --port 5173 --strictPort
```

`npm run seed`, `npm run seed:evaluation` and `npm run demo` are different, older scripts that write to the database in `server/.env`; do not use them for this evaluation dataset.

## 1. Verdict against the university screenshots and pasted prerequisites

The compact dataset meets the requested account counts and supplies the principal schedule/request/payment/graduation starting states. It is not yet fully integration-ready: real SMTP is unconfigured; Stripe/Google configuration exists but this audit did not execute a real payment or OAuth sync. No new students were added and the audit did not change the database.

| University item | Saved evidence | Verdict / qualification |
| --- | --- | --- |
| At least 10 advising students with ID, name, GPA, MET faculty, CS/DMET, standing, study semester and active/inactive | 15 advising; fields populated; both majors/standings; Ziad inactive | PASS as prepared data; current profile values below supersede the original seed's GPAs/semesters |
| All CS and DMET courses | 75 base repository courses + existing Seminar fixture + 14 QA fixtures = 90 total | REPOSITORY COVERAGE CONFIRMED; independent official curriculum completeness not established by a supplied official course list |
| 10 electives | 10 catalogue electives, plus QA 114 as an extra test elective | PASS |
| 5 advisors, 1 coordinator, 1 administrator | Exactly 5 + 1 + 1; all active; total 32 accounts | PASS |
| All stakeholder roles; multiple normal/advising students | 10 normal and 15 advising | PASS |
| Previous/current terms, prerequisites, multiple/full/conflicting slots | 241 offerings in the audited snapshot (271 in a build from the 27 November seed, which adds a spring term); every session group meets as often as its hours need; previous/current real-course terms; QA 103 requires QA 102; QA 101 FULL is 1/1; LAST is 0/1; CLASH overlaps tutorial group 1 | PASS; QA term labels intentionally differ from actual teaching years; select exact term |
| Matching/nonmatching normal schedules and existing swaps | QA 101 groups 5CS1/5CS2; QA 102 group 5CSX; 1 open, 1 completed, 1 withdrawn | PASS; matching means identical subjects and term, not identical meeting times |
| Different advising academic situations | Farah probation/failures; Adam mandatory/removals; Yassin bachelor eligible; Maya extra hours; s2.exit one remaining failed course | PASS for requested categories; not every boundary is preseeded (two consecutive probation semesters, repeated-price/four-hour exception) |
| No schedule / incomplete / complete draft / review / processed | 23 schedules: 13 drafts, 1 ready, 9 processed; Nora Nabil/Nora Normal/Hassan Normal clean | PASS; Karim QA draft validates with zero blockers; Seif processed QA schedule also has zero blockers |
| Pending/resolved requests with approve/reject/withdraw where applicable | Slot changes: 3 pending + 3 terminal; removal: 2 pending + 2 terminal; extra: 1 pending + terminal history; exit: pending + rejected; swaps as above | PASS for sequential demonstrations; some actions share the same pending case and require resubmission, not parallel independent accounts |
| Awaiting payment, sufficient/insufficient wallets, failed gateway, paid/deferred | 3 awaiting-payment requests; wallets 5,000 / 100 / 0 against 1,600; historical failed Stripe attempt; 2 paid + deferred + refunded + cancelled financial records | PASS as fixtures; Maya approval creates Awaiting Payment Choice live; live providers remain unverified |
| Draft/submitted/accepted graduation plans | Jana draft, Seif submitted, Lina accepted | PASS; all three plan owners are Salma, so a second positive advisor-filter example is not preseeded |
| History/report diversity for search, filters and export | 28 Seif activity rows across 28 dates; 5 financial records across 5 students and 4 statuses; removal/extra request creators vary | COVERED with limits: financial records are only 5 and on one confirmation day; no financial-pagination or multi-day financial history stress case |
| Email configured and ready | All five SMTP settings absent; private routing has 32 identities / 10 inboxes | NOT READY for external delivery; explicitly deferred by user |
| Payment integration ready | Stripe test key present; only Stripe gateway supported | CONFIGURED; no live checkout/payment performed by this audit |
| Calendar integration ready | OAuth credentials/key/callback present; 0 connected accounts | CONFIGURED; needs user consent and recurring-event/duplicate/disconnect acceptance |
| Credentials/cases accessible; live demonstrations; Sprint 1 still works | This guide, accounts.csv, manifest.json and results sheet; clean accounts retained | Preparation covered; this read-only audit is not a regression pass for every Sprint 1 function |

Read-only inspection: identity/seat/reference checks passed; hydrated request/financial/plan records validated; audited user/schedule references exist. Record counts were unchanged by the audit. Earlier disposable compact checks passed 23 HTTP workflows, but those did not consume the saved evaluation cases. No new full-browser acceptance pass is claimed here.

## 2. Start, credentials and terms

Every account below uses **Password123!**. Ziad is deliberately inactive and cannot log in. Stop any old API/demo occupying 5002, then:

```powershell
# Terminal 1, from repository root
cd server
npm.cmd run evaluation:start

# Terminal 2, from repository root
cd client
$env:VITE_API_URL = "http://127.0.0.1:5002/api"
npm.cmd run dev -- --port 5173 --strictPort
```

Open http://localhost:5173. Use different browser profiles for simultaneous roles. Restart preserves data; reset deliberately replaces progress/IDs. evaluation:inspect is read-only and runs with evaluation stopped. evaluation:check uses a separate disposable DB. Never point the ordinary legacy seeds at the evaluation database to add one case.

| Use | Term | Teaching dates (Cairo) | Advising deadline (Cairo) |
| --- | --- | --- | --- |
| Current real-course schedule / best Calendar account | Winter 2026/2027 | 28 Oct 2026, 05:00 → 11 Jan 2027, 04:00 | 27 Dec 2026, 04:00 |
| Bachelor + mandatory-removal cases | Winter 2028/2029 | 8 Sept 2028, 03:00 → 20 Dec 2028, 02:00 | 20 Aug 2028, 03:00 |
| Payments and financial histories | Winter 2029/2030 | 8 Sept 2029, 03:00 → 20 Dec 2029, 02:00 | 20 Aug 2029, 03:00 |
| QA drafts/review/swaps/processed | Winter 2032/2033 | 3 Dec 2026, 04:00 → 11 Jan 2027, 04:00 | 27 Dec 2026, 04:00 |
| Second-major normal example | Winter 2027/2028 | 5 Sept 2027, 03:00 → 15 Dec 2027, 02:00 | 15 Oct 2027, 03:00 |

Graduation's next planning terms are selected by actual dates, not the synthetic year label. Read the options in the student's plan. In QA 101, CLASH lecture is Sunday 08:00–09:00, overlapping tutorial 1; FULL is Wednesday 10:00–11:00, held by inactive Ziad; LAST is Tuesday 10:00–11:00 with one free seat. Do not free FULL before testing refusal. Not every payment fixture has a complete timetable: missing sessions are intentional and must be assigned before review/processing.

## 3. All accounts and email routing

**Currently no external email will be delivered:** SMTP is absent. Destination below means where a message addressed TO this login will go once SMTP is configured. Logging in as Mina does not route every outgoing action to Mina's inbox: each actual recipient is mapped separately. MAIL_FROM must be authorized by the SMTP provider; the triggering staff member is identified in the body. Login identities and displayed emails remain unchanged.

| Login | Name | Role | Private delivery destination |
| --- | --- | --- | --- |
| adam.fady@student.guc.edu.eg | Adam Fady | advising | [private inbox] |
| ahmed.advisor@guc.edu.eg | Ahmed Advisor | advisor | [private inbox] |
| eval.current-normal@student.guc.edu.eg | Evaluation current normal | normal | [private inbox] |
| eval.swap-completed@student.guc.edu.eg | Evaluation swap completed | normal | [private inbox] |
| eval.swap-completer@student.guc.edu.eg | Evaluation swap completer | normal | [private inbox] |
| eval.swap-open@student.guc.edu.eg | Evaluation swap open | normal | [private inbox] |
| farah.tarek@student.guc.edu.eg | Farah Tarek | advising | [private inbox] |
| hassan.normal@student.guc.edu.eg | Hassan Normal | normal | [private inbox] |
| jana.wael@student.guc.edu.eg | Jana Wael | advising | [private inbox] |
| karim.samir@student.guc.edu.eg | Karim Samir | advising | [private inbox] |
| lina.hossam@student.guc.edu.eg | Lina Hossam | advising | [private inbox] |
| m9.failed@student.guc.edu.eg | Stripe Retry Student | advising | [private inbox] |
| m9.short@student.guc.edu.eg | Short Wallet Student | advising | [private inbox] |
| m9.wallet@student.guc.edu.eg | Wallet Payment Student | advising | [private inbox] |
| mariam.advisor@guc.edu.eg | Mariam Advisor | advisor | [private inbox] |
| maya.hany@student.guc.edu.eg | Maya Hany | advising | [private inbox] |
| mina.coordinator@guc.edu.eg | Mina Coordinator | coordinator | [private inbox] |
| nadia.admin@guc.edu.eg | Nadia Administrator | administrator | [private inbox] |
| nora.nabil@student.guc.edu.eg | Nora Nabil | advising | [private inbox] |
| nora.normal@student.guc.edu.eg | Nora Normal | normal | [private inbox] |
| omar.advisor@guc.edu.eg | Omar Advisor | advisor | [private inbox] |
| s2.exit@student.guc.edu.eg | Exit Exam Student | advising | [private inbox] |
| s2.normalone@student.guc.edu.eg | Sprint Two normalone | normal | [private inbox] |
| s2.normaltwo@student.guc.edu.eg | Sprint Two normaltwo | normal | [private inbox] |
| s2.normalwrong@student.guc.edu.eg | Sprint Two normalwrong | normal | [private inbox] |
| s2.review@student.guc.edu.eg | Schedule Review Student | advising | [private inbox] |
| salma.advisor@guc.edu.eg | Salma Advisor | advisor | [private inbox] |
| seif.ashraf@student.guc.edu.eg | Seif Ashraf | advising | [private inbox] |
| sem3.dmet.a@student.guc.edu.eg | Hazem Ramy | normal | [private inbox] |
| yassin.adel@student.guc.edu.eg | Yassin Adel | advising | [private inbox] |
| youssef.advisor@guc.edu.eg | Youssef Advisor | advisor | [private inbox] |
| ziad.mostafa@student.guc.edu.eg | Ziad Mostafa | advising | [private inbox] |

Example: Maya's current extra-hours request was submitted by Ahmed. A new submission notifies coordinator Mina → [private inbox]. When Mina approves/rejects it, notifications target Maya → [private inbox] and requesting advisor Ahmed → [private inbox]. Maya's assigned advisor Salma is not automatically the creator of that existing request.

Password-reset mail uses the same recipient routing. Missing routes fail closed; a newly created evaluator account needs an explicit private route before email testing. Multiple logins may share one real inbox, so use subject/body identity to distinguish them. Preparation/checks capture mail without external sends; automatic evaluation reminder scans are off unless EVALUATION_REMINDERS=true is intentionally set.

## 4. Staff account details

### Ahmed Advisor — ahmed.advisor@guc.edu.eg

Role: **advisor**; active: true; delivery: **[private inbox]**.

Assigned students: Farah Tarek (farah.tarek@student.guc.edu.eg); Yassin Adel (yassin.adel@student.guc.edu.eg); Adam Fady (adam.fady@student.guc.edu.eg); Wallet Payment Student (m9.wallet@student.guc.edu.eg); Stripe Retry Student (m9.failed@student.guc.edu.eg).

Best for Farah's probation (59), Yassin's bachelor project (60), Adam's mandatory cases (63–69), Maya's request withdrawal (96), and wallet/Stripe fixtures. Existing requests remain attributed to their submitting advisor.

### Mariam Advisor — mariam.advisor@guc.edu.eg

Role: **advisor**; active: true; delivery: **[private inbox]**.

Assigned students: Short Wallet Student (m9.short@student.guc.edu.eg).

Assigned to m9.short; also appears as the requesting advisor on some financial history. Useful for advisor filters and insufficient-wallet follow-up; other advisors' private plans must stay hidden.

### Mina Coordinator — mina.coordinator@guc.edu.eg

Role: **coordinator**; active: true; delivery: **[private inbox]**.

Best for normal group assignment (30), course-offering copy (24), slot decisions (43–48), removal decisions (65–69), extra-hour decisions (84–88), graduation/exit decisions (109–113), pending-work dashboard (122), activity reports (123–126) and financial reports/reversals (98–102,127). Use Students → Overview → Schedule group to assign clean normal students.

### Nadia Administrator — nadia.admin@guc.edu.eg

Role: **administrator**; active: true; delivery: **[private inbox]**.

Best for user/account administration, catalogue/term maintenance and financial lists, details, filtering, reversals and export (98–102,127), plus activity history (123–126). Administrator is not the coordinator for academic approval decisions.

### Omar Advisor — omar.advisor@guc.edu.eg

Role: **advisor**; active: true; delivery: **[private inbox]**.

Assigned students: none — available for evaluator-created assignment/reassignment and other-advisor privacy tests (119).

No prepared assigned-student workload. Keep this account for live advisor assignment/reassignment and visibility checks rather than expecting a populated dashboard.

### Salma Advisor — salma.advisor@guc.edu.eg

Role: **advisor**; active: true; delivery: **[private inbox]**.

Assigned students: Nora Nabil (nora.nabil@student.guc.edu.eg); Maya Hany (maya.hany@student.guc.edu.eg); Schedule Review Student (s2.review@student.guc.edu.eg); Jana Wael (jana.wael@student.guc.edu.eg); Lina Hossam (lina.hossam@student.guc.edu.eg); Exit Exam Student (s2.exit@student.guc.edu.eg); Ziad Mostafa (ziad.mostafa@student.guc.edu.eg); Karim Samir (karim.samir@student.guc.edu.eg); Seif Ashraf (seif.ashraf@student.guc.edu.eg).

Best for scheduling (62, 70–82), slot changes (43–48), graduation (103–107, 110–113), exit requests (108), and own-plan privacy. Adam's removal requests are all filed by his assigned advisor, Ahmed (changed in the 27 November seed; the audited snapshot had Salma filing MATH 103).

### Youssef Advisor — youssef.advisor@guc.edu.eg

Role: **advisor**; active: true; delivery: **[private inbox]**.

Assigned students: none — available for evaluator-created assignment/reassignment and other-advisor privacy tests (119).

No prepared assigned-student workload. Keep this account for live advisor assignment/reassignment and visibility checks rather than expecting a populated dashboard.

## 5. Advising students — contents and recommended tests

### Nora Nabil — nora.nabil@student.guc.edu.eg

ID **64-12345** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 62, 70, 71, 73–79; 103, 106; 119. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Salma → Students → Nora → Schedule → choose Winter 2032/2033 → create a draft. Preferences are already present. Add eligible QA 101, inspect component availability and assign sessions. This account starts with no schedule, requests or plan. Graduation-plan creation/private saving is possible, but it is not the near-graduation completion example: many courses remain.

**Saved schedules (0):**

None — a deliberate clean starting point.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **67**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

None.

### Karim Samir — karim.samir@student.guc.edu.eg

ID **64-12346** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 2,400.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 75–82; 94, 97–102, 127. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Salma → Students → Karim → Schedule → Winter 2032/2033: complete QA 101 draft, zero blocking validation issues. Mark ready, view as Karim, then process as staff. The separate Winter 2029/2030 draft is for an already-paid wallet receipt: do not confuse it with the complete QA schedule.

**Saved schedules (2):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101, CPS 402. 0 course entries with assigned sessions.

  Validation: **14 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CPS 402 needs a lecture session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

- **Winter 2032/2033: draft**. Courses: QA 101. 1 course entries with assigned sessions.

  Validation: **0 blocking issue(s)**. No blocking validation issue. Empty drafts still need courses or a bachelor project before ready-for-review.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **66**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 1**.

  - paid; ID 6b08e42b0db6043059efcd88; Winter 2029/2030; submitting/owning advisor **Mariam Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

- **ExtraHoursFinancialRecord: 1**.

  - paid; ID 6b08e42c0db6043059efcfff; Winter 2029/2030; **EGP 1,600.00**, wallet, pay_now; confirmed 27 Nov 2026, 04:00; reference WAL-9BF8E365EE1A3B53.

### Farah Tarek — farah.tarek@student.guc.edu.eg

ID **65-22341** · MET/DMET · semester **5** · GPA **3.75** · **Probation** · active. Wallet **EGP 0.00**. Assigned advisor: **Ahmed Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 59, 62–64, 79; 83 refusal; 118 after setup. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Ahmed → Students → Farah: probation GPA 3.75, semester 5, transfer flag, failed/unattended courses and 23-hour standard probation cap. Create a draft live if needed. Extra hours must be refused. Consecutive probation count is currently zero, so the second-semester warning email is NOT a ready-made case; prepare that state and SMTP before Req 118.

**Saved schedules (0):**

None — a deliberate clean starting point.

**Academic history:** 1 transcript document(s), 0 passed entries; failed/unattended: CSEN 102 (failed), PHYS 101 (failed), EDPT 201 (failed), CHEMP 102 (unattended). A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **68**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

None.

### Yassin Adel — yassin.adel@student.guc.edu.eg

ID **65-22342** · MET/CS · semester **7** · GPA **2.30** · **Good Academic Standing** · active. Wallet **EGP 25,000.00**. Assigned advisor: **Ahmed Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 59, 60, 62–63, 70–79; bachelor extra-hour flow 83 onward. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Ahmed → Students → Yassin → Schedule → Winter 2028/2029. The empty draft and transcript make bachelor eligibility true. Add the bachelor project and choose its term; then exercise the accompanying-course rules. The synthetic QA prerequisites are recorded passed so they do not accidentally block the real-course bachelor fixture.

**Saved schedules (1):**

- **Winter 2028/2029: draft**. Courses: none. 0 course entries with assigned sessions.

  Validation: **0 blocking issue(s)**. No blocking validation issue. Empty drafts still need courses or a bachelor project before ready-for-review.

**Academic history:** 1 transcript document(s), 49 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **18**. Bachelor eligibility: **eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

None.

### Maya Hany — maya.hany@student.guc.edu.eg

ID **66-32341** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 1,600.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 63, 70–79; 83–88, 90, 95–97, 102. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Salma → Maya → Schedule → Winter 2032/2033: QA 101 and mandatory QA 104 are selected without sessions. Assign all three QA 101 components and QA 104's lecture, validate and save. Separate Winter 2029/2030 extra-hours request: Mina can approve/reject; Ahmed is its SUBMITTING advisor and therefore the correct account for withdrawal (96), even though Maya is assigned to Salma. Approve → log in as Maya → choose settlement; approval alone does not activate hours. The current quote is two CPS 402 extra hours at EGP 800/hour = EGP 1,600. This is not the removed four-hour EGP 3,200 example.

**Saved schedules (2):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101. 0 course entries with assigned sessions.

  Validation: **13 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

- **Winter 2032/2033: draft**. Courses: QA 101, QA 104. 0 course entries with assigned sessions.

  Validation: **4 blocking issue(s)**. QA 101 needs a lecture session. QA 101 needs a tutorial session. QA 101 needs a lab session. QA 104 needs a lecture session.

**Academic history:** 1 transcript document(s), 1 passed entries; failed/unattended: QA 104 (failed). A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **66**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 5**.

  - withdrawn; ID 6b08e4290db6043059efcb75; Winter 2029/2030; submitting/owning advisor **Ahmed Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

  - rejected; ID 6b08e4290db6043059efcbb0; Winter 2029/2030; submitting/owning advisor **Mariam Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

  - withdrawn; ID 6b08e4290db6043059efcbeb; Winter 2029/2030; submitting/owning advisor **Ahmed Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

  - refunded; ID 6b08e42b0db6043059efcdfe; Winter 2029/2030; submitting/owning advisor **Mariam Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour; attempts: stripe/succeeded.

  - pending; ID 6b08ea4191096c70c43bc821; Winter 2029/2030; submitting/owning advisor **Ahmed Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

- **ExtraHoursFinancialRecord: 1**.

  - refunded; ID 6b08e42c0db6043059efd014; Winter 2029/2030; **EGP 1,600.00**, gateway, pay_now; confirmed 27 Nov 2026, 04:00; reference FIXTURE-6b08e42b0db6043059efcdfe.

### Adam Fady — adam.fady@student.guc.edu.eg

ID **66-32342** · MET/CS · semester **4** · GPA **2.90** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Ahmed Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 59, 63–69, 74, 79; 120. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Ahmed → Adam → Mandatory courses; use Winter 2028/2029. Mina → Requests → Mandatory-course removals: MATH 103 pending and PHYS 101 pending, both submitted by Ahmed. Approve the first or reject the second with notes. CHEMP 102 approved and EDPT 201 rejected supply history (all four failed courses are on his transcript). Draft is intentionally incomplete, so it should not yet be marked ready. In a database prepared before the 27 November seed, MATH 103 shows Salma as submitter and the CHEMP 102 approval may be missing; see "Seed update" above.

**Saved schedules (1):**

- **Winter 2028/2029: draft**. Courses: MATH 103, PHYS 101. 1 course entries with assigned sessions.

  Validation: **3 blocking issue(s)**. EDPT 201 is mandatory and isn't in the draft. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

**Academic history:** 1 transcript document(s), 1 passed entries; failed/unattended: MATH 103 (failed), PHYS 101 (failed), EDPT 201 (failed), CHEMP 102 (failed). A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **65**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **MandatoryCourseRemovalRequest: 4**.

  - approved; ID 6b08e426a9e33fb31393c84c; Winter 2028/2029; submitting/owning advisor **Salma Advisor**; CHEMP 102.

  - rejected; ID 6b08e426a9e33fb31393c85c; Winter 2028/2029; submitting/owning advisor **Ahmed Advisor**; EDPT 201.

  - pending; ID 6b08e426a9e33fb31393c86a; Winter 2028/2029; submitting/owning advisor **Salma Advisor**; MATH 103.

  - pending; ID 6b08e426a9e33fb31393c875; Winter 2028/2029; submitting/owning advisor **Ahmed Advisor**; PHYS 101.

### Jana Wael — jana.wael@student.guc.edu.eg

ID **67-42341** · MET/DMET · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 103–107; 94, 97–101, 127. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Salma → Students → Jana → Graduation plan. Private draft contains QA 102 only; QA 103 remains unassigned. Save incomplete, refresh, verify coordinator/other advisor/student cannot read it. Add QA 103 to a later planning term than QA 102, then submit. Test deletion only after other draft checks because it removes this starting case. A separate cancelled installment charge supports financial-history tests.

**Saved schedules (1):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101. 0 course entries with assigned sessions.

  Validation: **13 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

**Academic history:** 1 transcript document(s), 88 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **2** (QA 102, QA 103). Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 1**.

  - cancelled; ID 6b08e42b0db6043059efce74; Winter 2029/2030; submitting/owning advisor **Mariam Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

- **ExtraHoursFinancialRecord: 1**.

  - cancelled; ID 6b08e42d0db6043059efd062; Winter 2029/2030; **EGP 1,600.00**, installment_ledger, deferred_installment; confirmed 27 Nov 2026, 04:00; reference DEF-59EFCE74.

- **GraduationPlan: 1**.

  - draft; ID 6b08e44291cc2ab209b75d97; submitting/owning advisor **Salma Advisor**; entries QA 102 → Winter 2032/2033.

### Seif Ashraf — seif.ashraf@student.guc.edu.eg

ID **67-42342** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 81–82, 103–113; 94, 97–102, 123–127. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Mina → Graduation plans → Seif: submitted plan for QA 102/QA 103. Return it with a note → Salma revises/resubmits → Mina accepts. Submitted plans are read-only. Winter 2032/2033 also has a processed QA timetable for reopen/history tests. Seif has 28 seeded activity rows across dates, plus a paid gateway receipt in Winter 2029/2030. Its reference is synthetic; only a NEW live Stripe payment proves provider success.

**Saved schedules (2):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101, CPS 402. 0 course entries with assigned sessions.

  Validation: **14 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CPS 402 needs a lecture session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

- **Winter 2032/2033: processed**. Courses: QA 101. 1 course entries with assigned sessions.

  Validation: **0 blocking issue(s)**. No blocking validation issue. Empty drafts still need courses or a bachelor project before ready-for-review.

**Academic history:** 1 transcript document(s), 88 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **2** (QA 102, QA 103). Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 1**.

  - paid; ID 6b08e42b0db6043059efcdc3; Winter 2029/2030; submitting/owning advisor **Ahmed Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour; attempts: stripe/succeeded.

- **ExtraHoursFinancialRecord: 1**.

  - paid; ID 6b08e42c0db6043059efd00a; Winter 2029/2030; **EGP 1,600.00**, gateway, pay_now; confirmed 27 Nov 2026, 04:00; reference FIXTURE-6b08e42b0db6043059efcdc3.

- **GraduationPlan: 1**.

  - submitted; ID 6b08e457be523525db5f64e6; submitting/owning advisor **Salma Advisor**; entries QA 102 → Winter 2032/2033, QA 103 → Spring 2032/2033.

### Lina Hossam — lina.hossam@student.guc.edu.eg

ID **68-52341** · MET/DMET · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 110–114; 94, 97–102, 127; 92 historical only. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Log in as Lina → Graduation plan: accepted QA 102/QA 103 plan. Staff can search/filter it. Extra hours → Financial history: deferred confirmation with installment information, not a paid receipt. Staff can test eligible cancellation on the unpaid deferred charge; no wallet credit should result. Seeded confirmation does not prove live Req 92 installment integration.

**Saved schedules (1):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101, CPS 402. 0 course entries with assigned sessions.

  Validation: **14 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CPS 402 needs a lecture session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

**Academic history:** 1 transcript document(s), 88 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **2** (QA 102, QA 103). Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 1**.

  - deferred; ID 6b08e42b0db6043059efce39; Winter 2029/2030; submitting/owning advisor **Ahmed Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

- **ExtraHoursFinancialRecord: 1**.

  - deferred; ID 6b08e42c0db6043059efd051; Winter 2029/2030; **EGP 1,600.00**, installment_ledger, deferred_installment; confirmed 27 Nov 2026, 04:00; reference DEF-59EFCE39.

- **GraduationPlan: 1**.

  - accepted; ID 6b08e44291cc2ab209b75dd0; submitting/owning advisor **Salma Advisor**; entries QA 102 → Winter 2032/2033, QA 103 → Spring 2032/2033.

### Ziad Mostafa — ziad.mostafa@student.guc.edu.eg

ID **68-52342** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · INACTIVE. Wallet **EGP 0.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** Inactive-user guards; 75–79 capacity refusal. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Login must fail because the account is inactive. Its draft holds QA 101 lecture FULL: 1/1 seats. Keep this reservation untouched when testing full-slot refusal from another student's draft. Activating or changing this account deliberately changes that negative test.

**Saved schedules (1):**

- **Winter 2032/2033: draft**. Courses: QA 101. 1 course entries with assigned sessions.

  Validation: **2 blocking issue(s)**. QA 101 needs a tutorial session. QA 101 needs a lab session.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

### Schedule Review Student — s2.review@student.guc.edu.eg

ID **98-00006** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 40–48, 75, 79, 81, 117, 119. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Ready QA 101 schedule with three pending requests. Suggested order: Salma approves lecture (current group 2 → alternative group 1), rejects tutorial, student withdraws lab. Read the details/response after each. Processing must be blocked until all pending changes are resolved. Earlier approved/rejected/withdrawn rows already exist. New slot-change requests are possible while still ready and before the deadline; the student never directly edits slots.

**Saved schedules (1):**

- **Winter 2032/2033: ready_for_student_review**. Courses: QA 101. 1 course entries with assigned sessions.

  Validation: **0 blocking issue(s)**. No blocking validation issue. Empty drafts still need courses or a bachelor project before ready-for-review.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **66**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **OverrideRequest: 6**.

  - approved; ID 6b08ea4091096c70c43bc691; Winter 2032/2033; submitting/owning advisor **Salma Advisor**; lecture; response: Earlier lecture change approved..

  - rejected; ID 6b08ea4091096c70c43bc6d0; Winter 2032/2033; submitting/owning advisor **Salma Advisor**; lecture; response: Keep the current lecture for now..

  - withdrawn; ID 6b08ea4091096c70c43bc708; Winter 2032/2033; submitting/owning advisor **Salma Advisor**; tutorial.

  - pending; ID 6b08ea4091096c70c43bc72a; Winter 2032/2033; submitting/owning advisor **Salma Advisor**; lecture.

  - pending; ID 6b08ea4091096c70c43bc742; Winter 2032/2033; submitting/owning advisor **Salma Advisor**; tutorial.

  - pending; ID 6b08ea4091096c70c43bc75a; Winter 2032/2033; submitting/owning advisor **Salma Advisor**; lab.

### Exit Exam Student — s2.exit@student.guc.edu.eg

ID **98-00019** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Salma Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 108, 109, 115; approved substitution in 103/107. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Mina → Graduation plans → Exit exams: one pending QA 102 exam and one older rejected record. Reject with a note → Salma → Students → this student → Graduation plan: read the response and submit a revised justification → Mina approves. Exactly QA 102 remains failed. Approval and rejection are sequential alternatives on this one account; an approved request does not mean the course was passed on the transcript.

**Saved schedules (0):**

None — a deliberate clean starting point.

**Academic history:** 1 transcript document(s), 89 passed entries; failed/unattended: QA 102 (failed). A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **1** (QA 102). Bachelor eligibility: **eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExitExamRequest: 2**.

  - pending; ID 6b08e456be523525db5f6452; submitting/owning advisor **Salma Advisor**; QA 102.

  - rejected; ID 6b08e457be523525db5f64c4; submitting/owning advisor **Salma Advisor**; QA 102; response: Evaluation history: exit exam rejected..

### Wallet Payment Student — m9.wallet@student.guc.edu.eg

ID **99-90005** · MET/CS · semester **5** · GPA **2.10** · **Good Academic Standing** · active. Wallet **EGP 5,000.00**. Assigned advisor: **Ahmed Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 88, 90–91, 94–95, 97, 102, 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Student → Extra hours → Pay now → wallet. Balance EGP 5,000; request EGP 1,600; success leaves EGP 3,400, one payment receipt and activated hours. Paying twice must not debit twice. A later authorized refund credits the wallet once. The schedule is a payment draft with no assigned sessions; payment is not schedule processing.

**Saved schedules (1):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101. 0 course entries with assigned sessions.

  Validation: **13 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **67**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 1**.

  - awaiting_payment; ID 6b08e42a0db6043059efcc61; Winter 2029/2030; submitting/owning advisor **Ahmed Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

### Short Wallet Student — m9.short@student.guc.edu.eg

ID **99-90006** · MET/CS · semester **5** · GPA **2.10** · **Good Academic Standing** · active. Wallet **EGP 100.00**. Assigned advisor: **Mariam Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 88, 90–94, 95; 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Student → Extra hours → attempt wallet payment: EGP 100 cannot cover EGP 1,600 and should stay unchanged. Then choose Stripe. Assigned advisor is Mariam. A Stripe-hosted checkout/payment and receipt must be observed live; its availability is not proved by the seed.

**Saved schedules (1):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101. 0 course entries with assigned sessions.

  Validation: **13 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **67**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 1**.

  - awaiting_payment; ID 6b08e42a0db6043059efcc9c; Winter 2029/2030; submitting/owning advisor **Mariam Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour.

### Stripe Retry Student — m9.failed@student.guc.edu.eg

ID **99-90007** · MET/CS · semester **5** · GPA **2.10** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **Ahmed Advisor**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 88, 90–95, 97, 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Student → Extra hours → retry the failed gateway attempt. The initial failed attempt is historical fixture data. Perform the desired decline/cancel/retry/success on Stripe; verify amount EGP 1,600 and a real pi_ reference after success. Wallet starts at zero.

**Saved schedules (1):**

- **Winter 2029/2030: draft**. Courses: AS 102, CHEMP 102, CHEMT 102, CSEN 102, EDPT 201, MATH 103, PHYS 101. 0 course entries with assigned sessions.

  Validation: **13 blocking issue(s)**. AS 102 needs a lecture session. CHEMP 102 needs a lab session. CHEMT 102 needs a lecture session. CHEMT 102 needs a tutorial session. CSEN 102 needs a lecture session. CSEN 102 needs a tutorial session. CSEN 102 needs a lab session. EDPT 201 needs a lecture session. EDPT 201 needs a tutorial session. MATH 103 needs a lecture session. MATH 103 needs a tutorial session. PHYS 101 needs a lecture session. PHYS 101 needs a tutorial session.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

Current remaining-course calculation: **67**. Bachelor eligibility: **not eligible**. Consecutive probation semesters: 0.

**Saved requests / plans / financial records:**

- **ExtraHoursRequest: 1**.

  - awaiting_payment; ID 6b08e42a0db6043059efccd7; Winter 2029/2030; submitting/owning advisor **Ahmed Advisor**; **EGP 1,600.00**, 2 extra hours; CPS 402: 2 × EGP 800.00/hour; attempts: stripe/failed.

## 6. Normal students — contents and recommended tests

### Evaluation current normal — eval.current-normal@student.guc.edu.eg

ID **99-00001** · MET/CS · semester **3** · GPA **2.68** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 31; 116; timetable printing. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Processed real-course CS semester-3 timetable in Winter 2026/2027, with transcript history. Best Google Calendar account because teaching dates are current. My schedule → Google Calendar → connect → synchronize; in Google enable GUC Schedule and compare recurring lectures/tutorials/labs, locations and timezone. Sync twice, then disconnect. No Google account is connected in this database yet.

**Saved schedules (1):**

- **Winter 2026/2027: processed**; group 1. Courses: MATH 301, CSEN 301, ELCT 301, DE 303, PHYST 301, CPS 402, PHYSP 301. 7 course entries with assigned sessions.

**Academic history:** 2 transcript document(s), 15 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

### Evaluation swap completed — eval.swap-completed@student.guc.edu.eg

ID **99-00012** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 38–39, 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Completed swap: now in 5CS2. Inspect the request's original group/session snapshots and completed status. A completed request cannot be withdrawn or completed again.

**Saved schedules (1):**

- **Winter 2032/2033: processed**; group 5CS2. Courses: QA 101. 1 course entries with assigned sessions.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

- **SwapRequest: 1**.

  - completed; ID 6b08e456be523525db5f6408; Winter 2032/2033; original 5CS1 → desired 5CS2; completer Evaluation swap completer.

### Evaluation swap completer — eval.swap-completer@student.guc.edu.eg

ID **99-00013** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 38, 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Counterpart who completed eval.swap-completed's request; now in 5CS1. Its own-request list can include a swap completed for another student even though it did not submit that request.

**Saved schedules (1):**

- **Winter 2032/2033: processed**; group 5CS1. Courses: QA 101. 1 course entries with assigned sessions.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

It is the completer of the saved completed swap, so submitted-request ownership alone does not describe everything it can see in its history.

### Evaluation swap open — eval.swap-open@student.guc.edu.eg

ID **99-00009** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 35–39, 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Existing open request from 5CS1 asking for 5CS2 plus withdrawn history. Complete it as s2.normaltwo OR withdraw as this requester. Once terminal, submit a fresh request if another demonstration is needed; only one active request is allowed.

**Saved schedules (1):**

- **Winter 2032/2033: processed**; group 5CS1. Courses: QA 101. 1 course entries with assigned sessions.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

- **SwapRequest: 2**.

  - open; ID 6b08e455be523525db5f6378; Winter 2032/2033; original 5CS1 → desired 5CS2; completer none.

  - withdrawn; ID 6b08e455be523525db5f63d4; Winter 2032/2033; original 5CS1 → desired 5CS2; completer none.

### Hassan Normal — hassan.normal@student.guc.edu.eg

ID **69-62342** · MET/CS · semester **6** · GPA **3.55** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 30–31, then 34–39; 116 after assignment. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Second clean normal student, CS semester 6. Mina assigns a published matching semester-6 CS group from the student Overview. Then Hassan views/prints it. Use Spring 2026/2027 groups for the even semester; group numbers repeat across terms, so inspect the selected group before assigning.

**Saved schedules (0):**

None — a deliberate clean starting point.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

### Nora Normal — nora.normal@student.guc.edu.eg

ID **69-62341** · MET/CS · semester **3** · GPA **2.95** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 30–31, then 34–39; 116 after assignment. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Clean normal student, CS semester 3. MINA → Students → Nora Normal → Overview → Schedule group → Assign to group → Assign student. Select a matching published CS semester-3 group. Then log in as Nora to view the processed timetable. The student does not self-import a group; assignment is a coordinator action.

**Saved schedules (0):**

None — a deliberate clean starting point.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

### Sprint Two normalone — s2.normalone@student.guc.edu.eg

ID **98-00028** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 34–39, 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Fresh swap requester in 5CS1, registered in QA 101. My schedule → See other groups → request 5CS2. It has no open request at audit time, so it is available for an evaluator-created request.

**Saved schedules (1):**

- **Winter 2032/2033: processed**; group 5CS1. Courses: QA 101. 1 course entries with assigned sessions.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

### Sprint Two normaltwo — s2.normaltwo@student.guc.edu.eg

ID **98-00029** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 34, 36–38, 117. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Matching QA 101 counterpart in 5CS2. Can complete a 5CS1 request that explicitly asks for 5CS2. The exact subjects/term must match; group 2 meeting times are intentionally different. Completing a swap changes the group and therefore later eligibility.

**Saved schedules (1):**

- **Winter 2032/2033: processed**; group 5CS2. Courses: QA 101. 1 course entries with assigned sessions.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

### Sprint Two normalwrong — s2.normalwrong@student.guc.edu.eg

ID **98-00031** · MET/CS · semester **5** · GPA **2.00** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 36–37 negative eligibility. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Group 5CSX contains QA 102 rather than QA 101. It must not be offered as an eligible completer of the QA 101 swap. Keep it different when demonstrating subject-set mismatch.

**Saved schedules (1):**

- **Winter 2032/2033: processed**; group 5CSX. Courses: QA 102. 1 course entries with assigned sessions.

**Academic history:** 0 transcript document(s), 0 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

### Hazem Ramy — sem3.dmet.a@student.guc.edu.eg

ID **73-10011** · MET/DMET · semester **3** · GPA **1.57** · **Good Academic Standing** · active. Wallet **EGP 0.00**. Assigned advisor: **—**. Delivery destination: **[private inbox]**.

**Best-fit requirements:** 31; 116; CS/DMET comparison. These are recommended test opportunities, not a claim that every listed requirement has passed.

**What to do:** Processed DMET semester-3 real-course timetable in Winter 2027/2028 and earlier transcript history. Good second-major example. For calendar tests navigate to September–December 2027; absence of events in today's view would not by itself mean sync failed.

**Saved schedules (1):**

- **Winter 2027/2028: processed**; group 1. Courses: MATH 301, CSEN 301, ELCT 301, DE 303, PHYST 301, CPS 402, PHYSP 301. 7 course entries with assigned sessions.

**Academic history:** 2 transcript document(s), 15 passed entries; failed/unattended: none recorded. A missing transcript is not proof that all prior courses were passed.

**Saved requests / plans / financial records:**

None.

## 7. Gaps and evaluation cautions

1. Real email is blocked until SMTP is supplied; this remains intentionally deferred. Do not claim that private routing alone delivers email.
2. Stripe/Google settings exist, but this read-only audit made no provider calls. Google has zero saved connections. Demonstrate consent, recurrence, duplicates/disconnect and a new Stripe payment separately.
3. Req 92's deferred records are seeded confirmations; they do not verify the external installment-confirmation path.
4. The catalogue is verified against existing repository data, not a fresh official complete curriculum. QA courses and CSEN 1010 are explicitly synthetic.
5. The compact set has no separate four-extra-hour EGP 3,200 fixture or ready-made repeated-price/bachelor-two-failure/probation-two-semester case. Do not reuse instructions for deleted accounts such as s2.verifiedextra. Extend a retained student's data deliberately if one of these is specifically requested.
6. All prepared graduation plans belong to Salma. Financial confirmation dates are one day and only five financial records exist. Activity history has 28 dates, but those rows all concern Seif/Salma. For additional positive filter examples, perform live work with retained students/advisors.
7. Reminder test terms still exist, but their original students were removed; no retained open schedule is currently in those short-deadline terms. Req 121 needs an open schedule within its reminder window, explicit scheduler enablement and SMTP.
8. Some pending requests are alternatives on one student: reject/withdraw then resubmit before another decision. Do destructive draft deletion/refunds after read/search/export demonstrations.
9. Current and QA term labels are not interchangeable; student-semester number is also different from schedule group number.
10. This audit did not retest every Sprint 1 interaction in a browser. Use the clean accounts for live actions; report actual results rather than treating seeded states as acceptance.

## 8. Which seed-folder files are used?

Ordinary evaluation:start does not run the seed chain. It loads the app and its saved DB; evaluation helper modules are imported, but fixture-building functions are not executed. First prepare/reset/check runs the following chain, then projects it onto the compact 25-student roster:

```text
evaluation.js
  seed.js
  seed-courses.js
  seed-transcripts.js
  seed-member2.js --yes
  seed-member9.js --yes
  seed-demo-students.js --yes
  seed-sprint2.js
  evaluation-fixtures.js → addEvaluationFixtures
  evaluation-compact.js → compactEvaluation
  inspectEvaluation → exact roster/reference checks
```

Preparation currently constructs broader temporary fixture templates before compacting them. The saved DB ends at 32 accounts. These builders are dependencies, so deleting them merely because their old login accounts are absent would break prepare/reset/check. Optimizing this construction is separate from the account reduction.

| File in server/src/seed | Current purpose | Keep / relevance |
| --- | --- | --- |
| evaluation.js | Persistent launcher, locking/target guards, prepare/reset/start/inspect/check/compact/mail-test, private artifacts | REQUIRED |
| evaluation-fixtures.js | Fixture additions, API helper, seat reconciliation and integrity inventory | REQUIRED; its older exported verifyEvaluationWorkflows function is currently unused, but the file is not unused |
| evaluation-compact.js | 15-advising/10-normal projection, record remapping, compact regression | REQUIRED for rebuild/check and the old-roster migration |
| seed.js | Foundational staff/student identities; first step in both evaluation and legacy demos | REQUIRED dependency; do not run alone on prepared DB |
| seed-courses.js | 75 base courses, 10 included electives, base academic terms | REQUIRED dependency; destructive standalone seed |
| seed-transcripts.js | Base transcript/previous-term fixtures | REQUIRED dependency |
| seed-member2.js | Probation, bachelor and mandatory-removal preconditions | REQUIRED dependency; also optional standalone member test |
| seed-member9.js | Wallet/Stripe history, settlement and financial fixtures | REQUIRED dependency; also optional standalone member test |
| seed-demo-students.js | Catalogue alignment, real-course offerings/groups and cohort templates | REQUIRED even though most cohort users are removed by compaction |
| seed-sprint2.js | QA courses/terms, draft/review/plan/exit/swap preconditions; legacy smoke checks | REQUIRED dependency; also used by disposable Sprint 2 demo |
| demo.js | npm demo/demo:sprint2/demo:member10/check:sprint2, disposable DB | OPTIONAL alternative workflow; not used by persistent evaluation |
| demoPaymentMode.js | Stripe-only validation used by demo.js and its tests | OPTIONAL with disposable demos; not dead |
| init-replica-set.js | npm db:init for separate normal local rs0 development DB | NOT NEEDED for evaluation's managed replica set; keep if ordinary local setup is supported |
| seed-overrides.js | Imported and executed by ordinary src/server.js; can also run standalone | NOT USED by evaluation, but ACTIVE elsewhere; do not delete without changing server.js |
| seed-member8-slice1.js | npm seed:member8-slice1; isolated _slice1_test database for Reqs 71/73 | OPTIONAL isolated regression fixture; not part of this evaluation |
| seed-member6.local.js | Ignored old Member 6 stress kit; explicit --reset, uses normal MONGO_URI and destructive baseline | SUPERSEDED for current evaluation; archive candidate if that separate stress workflow is no longer needed |
| seed-advising-schedules.js | Old direct-upsert helper for Nora/Karim before the draft editor existed; no package/import caller found | LEGACY / SUPERSEDED for evaluation; archive candidate, not a maintained evaluation command |

Two package commands are broken in this checkout: **seed:req36 → seed-req36.js** and **seed:req84-95 → seed-req84-95.js**. Both target files are absent. These are stale command/documentation references, not existing files to delete. The historical Member 5 guide still mentions them. Use the compact accounts above for the equivalent workflows; no script was deleted during this audit.

## 9. Verification on another laptop

Stop evaluation:start, then run `npm.cmd run evaluation:inspect` from server/ to inspect the saved database. `npm.cmd run evaluation:check` builds a separate disposable database and runs the compact workflow checks. The original detailed audit used local ignored developer utilities; those utilities are not required for the team seed. Local accounts.csv, inventory.json and manifest.json are regenerated by preparation. Do not share runtime.json or database files through Git.
