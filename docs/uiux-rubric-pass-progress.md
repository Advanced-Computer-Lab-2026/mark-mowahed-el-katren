# UI/UX rubric pass — progress and handoff

Branch `feat/ui-ux-rubric-pass` (from `feat/DB` at c5f4dbf). Started and last updated 2026-11-27.
This file is the resume point if a working session ends, and the evidence summary for the pass.
Dated results are also in [verification.md](verification.md); the rules that changed are in [design/ui-ux-agreement.md](../design/ui-ux-agreement.md).

## Ground rules followed

- The manual evaluation session on ports 5002/5173 (database `university_evaluation`, MongoDB 27028) was **not touched**: no restart, no writes.
- All browser and API checks ran against a **disposable in-memory replica set** built from the same compact evaluation fixtures (`server/test/uiux-sandbox.local.mjs`, ignored), with the API on 5099 and a static client on 5199. It is deleted when stopped.
- No external design or testing skills were installed. Impeccable, Anthropic `frontend-design`/`webapp-testing` and the Vercel guideline skills are **not available** in this environment, and CLAUDE.md forbids reinstalling the removed design collection. The critique and audits below are manual reviews; no skill was run and no skill score is claimed.
- The design article ([How to de-slopify your designs](https://uxdesign.cc/how-to-de-slopify-your-designs-4c40c57c1dc9), Maya Brennan, UX Collective) was used as a process reference only: name the specific weakness, make an explicit aesthetic decision, and check it against the product's purpose. It is not a university requirement.
- Browser checks used headless Chrome 158 through the DevTools protocol (`server/test/uiux-shot.local.mjs`, ignored). Edge was **not run**.

## Pass status

| # | Pass | Status |
|---|---|---|
| 1 | Inventory and baseline | Implemented and verified: 95 routes captured before changes |
| 2 | Shared tokens and primitives | Implemented and verified: palette, `Button variant="outline-danger"`, input edges, read-only and disabled fields |
| 3 | Navigation and page structure | Implemented and verified: grouped sidebar, extra-hours queue item, record headings, return links |
| 4 | Forms, feedback, error handling | Implemented and verified: safe server errors, payment labels, "not found" headings on 10 record pages; course and term forms focus the first invalid field (existing behavior, re-verified) |
| 5 | Lists and tables | Implemented and verified: the financial list no longer breaks IDs or names; the offering session table keeps rooms and times readable and scrolls inside its card |
| 6 | Dashboards and student workspaces | Partly: status labels, teaching period, distinct link labels |
| 7 | Scheduling and decision flows | Partly: validation issues open the course; decision button hierarchy |
| 8 | Payments and external integrations | Partly: payment button states amount and method. Stripe and Google **not tested live** |
| 9 | Notifications and history | Implemented and verified: paging, role-aware Open links, advisor links into the student record (exit exams, removals) |
| 10 | Accessibility, performance, polish | Implemented and verified within limits: contrast measured; keyboard trails; all 95 routes at 200% zoom and in dark mode; print styles; route-level code splitting (main bundle 712 to 284 kB) |
| 11 | Regression and evaluator rehearsal | Partly: 75 + 14 backend tests on an isolated replica set, 23 evaluation HTTP checks, route sweeps; no independent tester |

## Rubric-to-change mapping

| Rubric category | Change | What becomes easier |
|---|---|---|
| Information architecture (20) | Sidebar grouped into Work / Decisions / Records / Setup for staff and Schedule / Payments / Progress for advising students; every item has a distinct icon; the coordinator's extra-hours queue gets its own item | A coordinator's ten destinations read as four kinds of work, and every decision queue is one click away instead of only through the dashboard |
| Information architecture | Record headings name the person ("Graduation plan · Seif Ashraf", "Exit-exam request · Exit Exam Student") with an **Open student record** link | "Whose record is this?" is answered by the heading, and the full record is one click away |
| Information architecture | My schedule shows the actual teaching period beside the term label | A synthetic label such as Winter 2032/2033 no longer hides that classes run Dec 3, 2026 – Jan 11, 2027 |
| Visibility (5) | Each notification has an **Open …** link to its record or list, per role; extra-hours notifications now store their request | A notification leads to where the decision is recorded |
| Reversible navigation (5) | The plan editor opened from the plans list returns to the list; a missing student says "Student not found" and how to find them | Return paths match where the user came from |
| Learnability (5) | **Start a plan** dialog on the plans list, replacing "Choose a student", which dropped advisors on the whole student list | Plan creation is found where advisors look for plans |
| Efficiency (5) | Draft validation issues are links that open the course's sessions and focus its row | Fixing "MATH 103 needs a lecture session" no longer means searching the table |
| Feedback (5) | The payment button reads "Pay EGP 1,600.00", "Pay … with Stripe" or "Pay … from wallet", and says Stripe opens in this tab and only its confirmation counts | The amount and consequence are on the button before money moves |
| Design for errors (10) | Older notifications reachable (D07); malformed term ID returns 404 (D08); client CSV formula neutralization (D09); the global handler never returns cast or stack text; malformed JSON is a plain 400 | Errors say what happened without internal details, and history is not silently cut off |
| Consistent UI elements (10) | `outline-danger` variant; Reject and Return for changes come first and quiet, approval is primary; sentence-case status labels; lowercase role names in sentences | Destructive and primary actions never look interchangeable, and labels read the same everywhere |
| Professional appearance (10) | Navy/cream/teal palette (teal replaced coral on 2026-11-27) through tokens only; dark theme redesigned; every pairing measured | One deliberate identity; teal is kept for identity, so it never competes with danger or primary actions |
| Satisfaction (5) | No user study was possible | Not measured |
| Previously working requirements (20) | 78/78 backend regression tests; 23/23 compact evaluation HTTP checks; 95-route sweep with no console errors | The tested workflows still work after the changes |

## Palette and token decisions (measured with the WCAG contrast formula)

| Pair | Ratio | Decision |
|---|---:|---|
| Navy `#14213D` on white / cream | 15.97 / 13.72 | Primary text and primary buttons |
| Secondary `#4B5567` on white / cream / surface | 7.51 / 6.45 / 6.85 | Secondary and muted text |
| Link `#2B5797` on white / cream | 7.21 / 6.19 | Links, selection, focus |
| Teal `#2EC4B6` on white / cream | **2.17 / 1.86** | Fails text contrast: never text, never an ordinary button |
| Teal on navy, navy on teal; teal on the active sidebar row | 7.37; 5.51 | Brand mark, active-page bar, unread count |
| Input edge `#8A8376` on white / cream | 3.76 / 3.23 | Form controls meet 3:1 non-text contrast |
| Success / warning / danger on white | 5.60 / 6.04 / 6.57 | Semantic text; badges measure 4.87–5.58 on their tints |
| Sidebar text / muted on navy | 13.72 / 8.74 | Navy rail |
| Switch track off / on, on navy; white knob on each | 4.61 / 5.33; 3.5 / 3.0 | Dark-mode switch |
| Dark: text / secondary on elevated `#1A2742` | 12.18 / 7.29 | Dark theme |
| Dark: navy on cream primary button | 13.72 | Dark primary buttons |
| Dark: link / success / warning / danger on elevated | 7.15 / 7.38 / 7.21 / 7.07 | Dark semantics |

## Shared-component changes and affected surfaces

| Change | Files | Surfaces affected | Cross-page verification |
|---|---|---|---|
| Palette, sidebar tokens, input edge, read-only/disabled fields | `styles/tokens.css`, `styles/base.css`, `components/Layout.css` | Every page, both themes | 95-route sweep in light at 1440; dark on student schedule, coordinator dashboard and extra hours; 1280×720, 1920×1080, 320 wide |
| Sidebar groups | `components/navigation.js`, `components/Sidebar.jsx` | All roles | All five roles in the sweep; the sliding highlight places correctly on grouped items |
| `Button variant="outline-danger"` | `components/ui/Button.jsx` | Plan detail, exit-exam detail | Screenshots of both |
| `DraftValidation onIssueSelect` | `pages/advisingDrafts/` | Draft editor (Schedule tab unchanged) | Click test: AS 102 sessions opened and its row focused |
| `workflowLabel()` | `pages/students/studentsShared.js` | Student list, workspace, overview, advisor and coordinator dashboards, pending work | Sweep |
| Notification destinations and paging | `pages/NotificationsPage.jsx`, `pages/notificationDestinations.js`, server controller | Notifications for every role | 105-item paging test; coordinator, advising and normal student lists |

## Route and surface coverage matrix

See the generated table in the next section: 95 route/role combinations from `App.jsx`, covering all five roles, unauthenticated visitors, wrong-role, unknown and missing-record states, after changes, at 1440×900 in light mode. "Reviewed" means the page loaded with real fixture data; its heading, back link, console errors, page-wide overflow, unnamed controls and raw `undefined`/`null` text were checked automatically; and screenshots were inspected for the pages discussed above. It does **not** mean every control on the page was exercised.

\* The two "unnamed" links on the coordinator dashboard are inside collapsed disclosures, so their text is hidden while closed. They are real links with text; their labels were made distinct.

### Matrix

| # | Route (pattern) | Role / account | Heading after | Back link | Errors / overflow / unnamed / raw values | Status |
|---|---|---|---|---|---|---|
| 1 | `/login` | Unauthenticated (—) | Your schedule. One clear view. | — | none | Reviewed |
| 2 | `/forgot-password` | Unauthenticated (—) | Get back to your schedule. | — | none | Reviewed |
| 3 | `/admin` | Unauthenticated (—) | Your schedule. One clear view. | — | none | Expected refusal state verified |
| 4 | `/student` | Normal student (nora.normal) | My schedule | — | none | Reviewed |
| 5 | `/student` | Normal student (eval.current-normal) | My schedule | — | none | Reviewed |
| 6 | `/student` | Normal student (s2.normalone) | My schedule | — | none | Reviewed |
| 7 | `/student` | Normal student (eval.swap-open) | My schedule | — | none | Reviewed |
| 8 | `/student/preferences` | Normal student (nora.normal) | You don't have access to this page | — | none | Expected refusal state verified |
| 9 | `/student` | Advising student (s2.review) | My schedule | — | none | Reviewed |
| 10 | `/student/preferences` | Advising student (s2.review) | Scheduling preferences | — | none | Reviewed |
| 11 | `/student/history` | Advising student (s2.review) | Academic history | — | none | Reviewed |
| 12 | `/student/wallet` | Advising student (s2.review) | My wallet | — | none | Reviewed |
| 13 | `/student/extra-hours` | Advising student (s2.review) | My extra hours | Back to my schedule | none | Reviewed |
| 14 | `/student/slot-changes` | Advising student (s2.review) | My slot-change requests | — | none | Reviewed |
| 15 | `/student/graduation-plan` | Advising student (s2.review) | My graduation plan | — | none | Reviewed |
| 16 | `/profile` | Advising student (s2.review) | My profile | — | none | Reviewed |
| 17 | `/notifications` | Advising student (s2.review) | Notifications | — | none | Reviewed |
| 18 | `/student/extra-hours` | Advising student (maya.hany) | My extra hours | Back to my schedule | none | Reviewed |
| 19 | `/student/extra-hours/:id` | Advising student (maya.hany) | Extra hours · Maya Hany | Back to my extra hours | none | Reviewed |
| 20 | `/student/extra-hours` | Advising student (m9.wallet) | My extra hours | Back to my schedule | none | Reviewed |
| 21 | `/student/extra-hours/:id` | Advising student (m9.wallet) | Extra hours · Wallet Payment Student | Back to my extra hours | none | Reviewed |
| 22 | `/student/extra-hours/history` | Advising student (m9.wallet) | My extra hours | Back to my wallet | none | Reviewed |
| 23 | `/student/graduation-plan` | Advising student (lina.hossam) | My graduation plan | — | none | Reviewed |
| 24 | `/student/graduation-plan` | Advising student (s2.exit) | My graduation plan | — | none | Reviewed |
| 25 | `/student` | Advising student (karim.samir) | My schedule | — | none | Reviewed |
| 26 | `/admin` | Advising student (s2.review) | You don't have access to this page | — | none | Expected refusal state verified |
| 27 | `/no-such-page` | Advising student (s2.review) | Page not found | — | none | Expected refusal state verified |
| 28 | `/advisor` | Advisor (salma.advisor) | Dashboard | — | none | Reviewed |
| 29 | `/advisor/students` | Advisor (salma.advisor) | Students | — | none | Reviewed |
| 30 | `/staff/slot-changes` | Advisor (salma.advisor) | Slot-change requests | — | none | Reviewed |
| 31 | `/advisor/graduation-plans` | Advisor (salma.advisor) | Graduation plans | — | none | Reviewed |
| 32 | `/notifications` | Advisor (salma.advisor) | Notifications | — | none | Reviewed |
| 33 | `/profile` | Advisor (salma.advisor) | My profile | — | none | Reviewed |
| 34 | `/advisor/students/:id/` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 35 | `/advisor/students/:id/schedule` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 36 | `/advisor/students/:id/history` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 37 | `/advisor/students/:id/preferences` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 38 | `/advisor/students/:id/mandatory-courses` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 39 | `/advisor/students/:id/extra-hours` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 40 | `/advisor/students/:id/extra-hours/new` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 41 | `/advisor/students/:id/graduation-plan` | Advisor (salma.advisor) | Schedule Review Student | Back to students | none | Reviewed |
| 42 | `/advisor/students/:id/schedule` | Advisor (salma.advisor) | Maya Hany | Back to students | none | Reviewed |
| 43 | `/advisor/students/:id/schedule/drafts/:id` | Advisor (salma.advisor) | Draft schedule for Maya Hany | Back to schedule | none | Reviewed |
| 44 | `/advisor/students/:id/schedule` | Advisor (salma.advisor) | Nora Nabil | Back to students | none | Reviewed |
| 45 | `/advisor/students/:id/graduation-plan` | Advisor (salma.advisor) | Jana Wael | Back to students | none | Reviewed |
| 46 | `/advisor/students/:id/graduation-plan` | Advisor (salma.advisor) | Exit Exam Student | Back to students | none | Reviewed |
| 47 | `/advisor/students/:id/mandatory-courses` | Advisor (salma.advisor) | Adam Fady | Back to students | none | Reviewed |
| 48 | `/advisor/graduation-plans/:id` | Advisor (salma.advisor) | Graduation plan · Seif Ashraf (was Graduation plan) | Back to graduation plans | none | Reviewed |
| 49 | `/advisor/graduation-plans/:id/edit` | Advisor (salma.advisor) | Edit graduation plan | Back to plan | none | Reviewed |
| 50 | `/advisor/graduation-plans/new` | Advisor (salma.advisor) | Graduation plan | Back to students | none | Reviewed |
| 51 | `/staff/slot-changes/:id` | Advisor (salma.advisor) | Schedule Review Student | — | none | Reviewed |
| 52 | `/advisor/students/:id` | Advisor (salma.advisor) | Student not found (was Student) | Back to students | none | Expected refusal state verified |
| 53 | `/coordinator` | Coordinator (mina.coordinator) | Dashboard | — | 2 unnamed* | Reviewed |
| 54 | `/staff/students` | Coordinator (mina.coordinator) | Students | — | none | Reviewed |
| 55 | `/coordinator/removal-requests` | Coordinator (mina.coordinator) | Mandatory-course removal requests | — | none | Reviewed |
| 56 | `/staff/schedule-activity` | Coordinator (mina.coordinator) | Schedule activity | — | none | Reviewed |
| 57 | `/staff/extra-hours-financials` | Coordinator (mina.coordinator) | Extra-hours financial records | — | none | Reviewed |
| 58 | `/coordinator/advisors` | Coordinator (mina.coordinator) | Advisors | — | none | Reviewed |
| 59 | `/coordinator/advisor-assignments` | Coordinator (mina.coordinator) | Advisors | — | none | Reviewed |
| 60 | `/coordinator/schedule-groups` | Coordinator (mina.coordinator) | Schedule groups | — | none | Reviewed |
| 61 | `/coordinator/schedule-groups/new` | Coordinator (mina.coordinator) | New schedule group | Back to schedule groups | none | Reviewed |
| 62 | `/staff/slot-changes` | Coordinator (mina.coordinator) | Slot-change requests | — | none | Reviewed |
| 63 | `/coordinator/graduation-plans` | Coordinator (mina.coordinator) | Graduation plans | — | none | Reviewed |
| 64 | `/coordinator/graduation-plans/exit-exams` | Coordinator (mina.coordinator) | Graduation plans | — | none | Reviewed |
| 65 | `/coordinator/extra-hours` | Coordinator (mina.coordinator) | Extra-hours requests | Back to dashboard | none | Reviewed |
| 66 | `/coordinator/schedule-groups/:id` | Coordinator (mina.coordinator) | CS · Semester 1 · Group 1 | Back to schedule groups | none | Reviewed |
| 67 | `/coordinator/schedule-groups/:id/edit` | Coordinator (mina.coordinator) | Edit CS · Semester 1 · Group 1 | Back to group | none | Reviewed |
| 68 | `/coordinator/extra-hours/:id` | Coordinator (mina.coordinator) | Extra hours · Maya Hany | Back to requests | none | Reviewed |
| 69 | `/coordinator/removal-requests/:id` | Coordinator (mina.coordinator) | CHEMP 102 removal · Adam Fady | Back to removal requests | none | Reviewed |
| 70 | `/coordinator/graduation-plans/:id` | Coordinator (mina.coordinator) | Graduation plan · Seif Ashraf (was Graduation plan) | Back to graduation plans | none | Reviewed |
| 71 | `/coordinator/graduation-plans/exit-exams/:id` | Coordinator (mina.coordinator) | Exit-exam request · Exit Exam Student (was Exit-exam request) | Back to exit-exam requests | none | Reviewed |
| 72 | `/staff/extra-hours-financials/:id` | Coordinator (mina.coordinator) | Financial record · Karim Samir | Back to financial records | none | Reviewed |
| 73 | `/staff/students/:id/` | Coordinator (mina.coordinator) | Karim Samir | Back to students | none | Reviewed |
| 74 | `/staff/students/:id/schedule` | Coordinator (mina.coordinator) | Karim Samir | Back to students | none | Reviewed |
| 75 | `/staff/students/:id/activity` | Coordinator (mina.coordinator) | Karim Samir | Back to students | none | Reviewed |
| 76 | `/staff/students/:id/extra-hours` | Coordinator (mina.coordinator) | Karim Samir | Back to students | none | Reviewed |
| 77 | `/staff/students/:id/schedule/drafts/:id` | Coordinator (mina.coordinator) | Draft schedule for Maya Hany | Back to schedule | none | Reviewed |
| 78 | `/admin` | Administrator (nadia.admin) | Dashboard | — | none | Reviewed |
| 79 | `/admin/terms` | Administrator (nadia.admin) | Academic terms | — | none | Reviewed |
| 80 | `/admin/terms/new` | Administrator (nadia.admin) | New academic term | Back to academic terms | none | Reviewed |
| 81 | `/admin/courses` | Administrator (nadia.admin) | Course catalogue | — | none | Reviewed |
| 82 | `/admin/courses/new` | Administrator (nadia.admin) | Add course | Back to course catalogue | none | Reviewed |
| 83 | `/admin/courses/import` | Administrator (nadia.admin) | Import courses | Back to course catalogue | none | Reviewed |
| 84 | `/admin/offerings` | Administrator (nadia.admin) | Course offerings | — | none | Reviewed |
| 85 | `/admin/offerings/new` | Administrator (nadia.admin) | Add offering | Back to course offerings | none | Reviewed |
| 86 | `/staff/students` | Administrator (nadia.admin) | Students | — | none | Reviewed |
| 87 | `/staff/schedule-activity` | Administrator (nadia.admin) | Schedule activity | — | none | Reviewed |
| 88 | `/staff/extra-hours-financials` | Administrator (nadia.admin) | Extra-hours financial records | — | none | Reviewed |
| 89 | `/admin/courses/:id` | Administrator (nadia.admin) | QA 101 | Back to course catalogue | none | Reviewed |
| 90 | `/admin/courses/:id/edit` | Administrator (nadia.admin) | Edit QA 101 | Back to course | none | Reviewed |
| 91 | `/admin/offerings/:id` | Administrator (nadia.admin) | QA 101 — Test fixture: all three components | Back to course offerings | none | Reviewed |
| 92 | `/admin/offerings/:id/edit` | Administrator (nadia.admin) | Edit QA 101 | Back to offering | none | Reviewed |
| 93 | `/admin/terms/:id/edit` | Administrator (nadia.admin) | Edit Winter 2026/2027 | Back to academic terms | none | Reviewed |
| 94 | `/staff/students/:id/extra-hours` | Administrator (nadia.admin) | Wallet Payment Student | Back to students | none | Reviewed |
| 95 | `/coordinator` | Administrator (nadia.admin) | You don't have access to this page | — | none | Expected refusal state verified |


### Discovered but not separately captured

| Surface | Reason | Status |
|---|---|---|
| `/student/extra-hours/history/:recordId` (receipt) | The plan query found no record for the chosen account | Not run |
| `/student/extra-hours/:id/payment/:paymentId` (checkout return) | Needs a live Stripe session | Blocked: provider |
| Google Calendar connect, sync, disconnect | The sandbox has no Google credentials; it shows "An administrator must configure Google OAuth" | Unconfigured state reviewed; live flow blocked |
| Password reset completion | Needs an emailed code (SMTP) | Page reviewed; flow not run |
| Legacy redirects (`/staff/student-preferences`, `/student/advisor`, `/student/courses` and others) | Not in the sweep | Not run |
| Print and PDF output | Not captured headless | Not run |
| Dialogs other than Start a plan | Not opened by the harness | Not run |

### Totals

| Measure | Count |
|---|---|
| Route/role combinations captured | 95 before, 95 after, plus 16 targeted states |
| Backend regression tests | 78 passed, 0 failed |
| Compact evaluation HTTP checks (disposable) | 23 passed, plus fixture integrity |
| Carried-in defects fixed and verified | D07, D08 by API; D09 by source review of the shared helper |
| Carried-in business defects not fixed | D01–D06 |

## Remaining defects and dependencies

| ID | Severity | Item | Status |
|---|---|---|---|
| D01 | High | Installment confirmation (Req 92) has no action; requests wait in `awaiting_deferred_confirmation` | Blocked: missing business implementation, not a UI change |
| D02 | High | Courses that need two weekly lectures or tutorials are under-scheduled | Blocked: data model |
| D03 | High | Graduation plans ignore offering publication | Not fixed (server rule, Members 8 and 10) |
| D04 | High | Bachelor eligibility excludes German courses | Needs a university decision |
| D05 | High | Repeating semester standing advances twice | Not fixed (Member 4) |
| D06 | Medium | Boolean GPA accepted | Not fixed (Member 4) |
| UX-1 | Medium | The legacy "Override requests" card still sits beside slot changes on an advising student's My schedule, and its approval path is unverified | Needs a team decision to retire or keep |
| UX-2 | Medium | Advisor notifications for exit exams and mandatory removals opened a list | **Fixed (round 2):** exit exams verified live in the browser; removals use the same code path and were checked by source only |
| UX-3 | Low | Main JavaScript bundle was 712 kB (194 kB gzip) | **Fixed (round 2):** 284 kB (92 kB gzip) with per-page chunks |
| UX-4 | — | No independent usability tester, so no learnability or satisfaction data | Not run |
| UX-5 | — | Edge, screen readers, keyboard walkthroughs beyond the six recorded below | Not run |

**Readiness:** not fully ready. D01–D05 remain open High items outside the UI scope.

## Round 2 (2026-11-27): forms, lists, keyboard, zoom, dark, print, performance

| Area | Finding | Change | Verification |
|---|---|---|---|
| Lists | The financial list broke request IDs at the hyphen and wrapped names; refund and cancel actions looked like "View details" | IDs and amounts never break; names wrap only between words; reversal actions use `outline-danger`, with an accessible name that includes the student and request | Screenshot at 1440 |
| Forms | The offering session table clipped rooms ("QA-1-lecture-Sa") and, after a first fix, times ("08:00 AV") | Columns sized by content; the table keeps 1080 px and scrolls inside its card below that | Screenshots at 1440 and 1280 |
| Errors | Missing records kept generic headings ("Course", "Graduation plan", "Edit academic term", "Stripe payment") | `recordTitle()` in `components/ui`: "Course not found", "Academic term not found", "Graduation plan not found", "Payment not found" | Browser: bad course ID, bad term ID, missing plan, missing payment |
| Notifications | Advisor exit-exam and removal notifications led to a list | The server adds `relatedStudentId` for those records; the link opens the student's Graduation plan or Mandatory courses tab | Live in the sandbox: Mina rejected an exit exam; Salma's notification opened the student's plan tab showing the new response **and** the earlier rejection |
| 200% zoom | Six extra-hours pages overflowed the page at 720 CSS px, because the grid column grew to the table's width | `.extra-hours-page` uses `minmax(0, 1fr)`, so tables scroll inside their cards | All 95 routes at 720x450: no page-wide overflow after the fix |
| Dark mode | None found | None | All 95 routes in dark mode: no console errors, overflow or raw values |
| Keyboard | The Start-a-plan dialog opened with focus on Close, because the search box rendered after loading | Focus moves to the search box when the students arrive; an empty submit focuses the student list | Trails below |
| Print | Pages printed the navy sidebar, header and buttons; dark mode printed light text on dark | `@media print` hides navigation and controls, avoids splitting cards and always prints with light values | Print-media renderings of a receipt (dark), a plan and a schedule (dark) |
| Performance | One 712 kB bundle for every role | All 56 pages load with `React.lazy`; the sidebar and header stay while a page's code loads | Build: main chunk 284 kB (92 kB gzip), no size warning; all routes still load in the sweeps |

### Keyboard trails (headless Chrome, real key events)

| Check | Result |
|---|---|
| Coordinator dashboard, Tab 17 times | Skip link, brand, then the Work, Decisions, Records and Setup items in order, account, Dark mode, Log out, Hide navigation, Notifications; a visible focus ring at every stop |
| Skip link, Enter, Tab | Focus moves into the page content; the next Tab reaches the first number link |
| Start a plan: Enter, Tab 4 times, Escape | The dialog opens; Tab moves through search, student list, Cancel and Continue and stays inside; Escape closes it and returns focus to **Start a plan** |
| Return for changes with a note: Enter, Tab, Escape | The confirmation opens with **Cancel** focused; Tab reaches **Return as draft**; Escape closes it with no change and focus returns to the button |
| Notification "Open request", Enter | Opens the student's slot-change page |
| Student list filters | Tab moves through the Advisor, Major, Reason and Status filters with visible focus |

### Regression note

A second run of the backend suites against `MONGO_URI` from `server/.env` timed out, because the local MongoDB service on 27017 did not answer. Those suites create uniquely named `*_test_<uuid>` databases and delete their records afterwards, but they do use that service. The authoritative run therefore uses `test/runRegression.local.mjs`, which starts its own temporary replica set: **75 passed, 0 failed**, plus 14/14 helper and mail tests. The first-round run (78/78) did use the local 27017 service, so empty `*_test_*` databases may remain there. Nothing was deleted.

## Round 3 (2026-11-27): dashboards rebuilt, on user request

The user judged the dashboards overwhelming. Critique measured on the coordinator dashboard with fixture data, then rebuilt for all three staff roles as one **desk** (`components/patterns/Desk.jsx`). The previous dashboard rule (four numbers, two columns, three rows per panel) was itself a recorded user instruction from 2026-11-25; this replaces it at the user's request, and CLAUDE.md and the agreement now say so.

| Weakness found | Change |
|---|---|
| One count repeated in up to four places (tile, panel title, badge, footer breakdown) and recounted by "Pending work", "Students per advisor" and "Extra hours" | Each fact appears once. The queue's filter buttons carry the per-kind counts |
| Seven identically styled panels: no starting point | One queue first; everything else is visually quieter (gaps as sentences, figures as text) |
| Fixed tiles showing 0 ("Students without an advisor 0", "Unpublished offerings 0") | Gaps appear only when non-zero; otherwise one reassurance line |
| Bar charts of 1, 1 and 1 | Linked figures in a sentence-like line |
| History (recent activity, cancelled and withdrawn extra hours) at the same weight as pending work | Moved to the pages that hold it in the sidebar |
| Orange badge on every queue row | Kind is plain text; orange only marks a gap |

| Check | Result |
|---|---|
| Coordinator, advisor (two accounts), administrator at 1440 | Screenshots reviewed; no console errors, overflow or raw values |
| 1280×720, dark mode, 720 px (200% zoom) | No page-wide overflow; dark contrast uses the existing measured tokens |
| Keyboard on the queue filters | Each filter is a real button with `aria-pressed`; focus ring visible; Enter applies; the selected one is filled navy (not colour alone) |
| Full sweep, 95 routes | No console errors, overflow or raw values (only the known hidden-disclosure links on the coordinator page) |
| Data and links | Queue rows, "Full lists" links, gap fixes and figures open the same filtered lists as before; Req 122's three groupings are unchanged |

Known limits: "Waiting" reads "today" for every row in the freshly seeded sandbox, so longer waits were not seen live. The advisor's extra-hours panel still uses the older panel style (last on the page). The student's My schedule summary was not changed in this round.

## Round 4 (2026-11-27): action popups, reversible navigation, consistency

The rubric was re-read from the workbook itself (`docs/project-requirements.xlsx`, Non-functional Requirements). Grading is the product manager's subjective opinion; the comments that drive this round are "no random buttons, menus created correctly" (IA), "DO NOT rely on the back button of the browser! 1 mark per non-reversible page" (navigation), and "symmetric and consistent" (UI elements).

| Area | Finding | Change | Verification |
|---|---|---|---|
| Action popups | Top-centre tinted glass looked decorative (user feedback) | White card, coloured edge and icon, bottom right, newest at the bottom; rise-and-fade motion; glass tokens removed | Success and error screenshots in light and dark |
| Action popups | Bottom-right popups covered a form's sticky Save/Cancel bar | On pages with a save bar they sit just above it | Course editor screenshot: Save and Cancel visible |
| Motion | Stacking read and wrote layout in turns | All heights read first, then written; `will-change` on the popup only (from the installed `gsap-performance` skill's checklist; the app still uses CSS, not GSAP) | Build; visual check |
| Reversible navigation | Notifications and My profile had no in-app way back | `useReturnLink`: "Back to <page you came from>", home on a direct visit; the notification filter keeps it | Bell from Students showed "Back to Students"; profile from the catalogue showed "Back to Course catalogue" |
| Reversible navigation | Slot-change detail's Back lost the list's filters | The list's rows carry the filtered address; Back returns to it | Opened from `?status=pending&slotType=lab`, Back returned to that address |
| Consistency | Three slot-change pages bypassed shared parts: eyebrows, own header, raw buttons, a Search button, filters not in the address, clickable `div` rows | `PageHeader`, `ListToolbar` + `useListQuery`, `Alert`, `LoadingState`, `EmptyState`, `Button`; rows are links; reject before approve; the approve blocker is explained next to it | Screenshots: filtered list, no-match state, student list (full and empty), detail, missing record |
| Copy | "A course with this canonical code already exists." | "A course with this code already exists. Choose a different code."; the CSV import message likewise | Source change; shows after an API restart |
| Sweep | — | — | 95/95 routes: no console errors, overflow or raw values |

**GSAP skills:** the official GreenSock skills (MIT, [greensock/gsap-skills](https://github.com/greensock/gsap-skills), commit aed9cfd) were installed in the user's `~/.claude/skills/` on the user's request, after reading them (documentation only, no scripts). They are not the removed design collection. The GSAP library itself was **not** added to the app: CSS covers these short transitions, and CLAUDE.md keeps motion in `styles/motion.css`.

## Round 5 (2026-11-27): navigation by workspace, account menu, compact toolbars, breadcrumbs

Driven by the user's IA critique ("the sidebar is a directory of functional requirements"). Followed: workspaces with tabs, account menu, compact toolbar, one clear action, breadcrumbs. **Not followed, with reason:** side drawers (a second editing pattern; the project removed side panels earlier).

| Change | Verification |
|---|---|
| Sidebar per role from one `WORKSPACES`/`SIDEBAR` registry; coordinator 10 → 6, administrator 7 → 4, advising student 7 → 3 | Active-item test on 8 nested paths: exactly one item active each (draft editor → Students, course import → Academic setup, extra-hours detail → Payments) |
| `WorkspaceHeader` on 21 pages; old per-page tabs removed (advisors, graduation, student extra hours) | Screenshots: Requests, Administration, Academic setup, My schedule → Preferences, Payments → Wallet |
| Account menu | Keyboard: Enter opens; Tab goes My profile → Dark mode → Log out → out (closes); Escape closes and returns focus. First attempt failed (menu before the button in the DOM, so Tab skipped it); fixed and re-run. Light and dark screenshots |
| Compact `ListToolbar`, More filters, one Clear filters; 11 empty-state clear buttons removed | Students: "More filters (5)"; with a hidden filter active it opens itself. A first attempt counted a fragment as one filter ("(1)"); fixed |
| Breadcrumbs from `back`; explicit trails on the draft, course, offering and schedule-group editors | Draft editor: "Students › Maya Hany › Schedule"; reversibility check over all routes: every non-workspace page has a way back except "Page not found", which links home |
| Advisor's old extra-hours panel replaced by a desk section (in progress first); `ExtraHoursDashboard` deleted after confirming no users | Advisor overview screenshot |
| Dashboards titled Overview | Sweep |
| Full sweep: 95 routes + menu states | No console errors, overflow or raw values |

Still open from the original round-5 list: the legacy "Override requests" card on the advising student's My schedule (needs a team decision).

## Round 6 (2026-11-27): course exceptions, and requirements through the UI

**Course exceptions** (the legacy override card, kept and improved on request; it has no workbook requirement): explanation of how it differs from a slot change; each request shows its reason, the advisor's response and what happens next; pending requests can be withdrawn; the form explains each type. Server: approving a plain exception used to always fail and now records the decision; rejection and withdrawal wording fixed; input validated; duplicate pending requests refused.

**Requirements through the UI:** 15 flows scripted in the browser against the sandbox (details and the not-covered list in [verification.md](verification.md)). All pass. Two real problems found and fixed: the override approval failure above, and the draft editor returning to the Schedule tab without its term. Script mistakes (term selection by design, wrong link text) were fixed in the scripts, not the app.

Regression: 75/75, 14/14, 23/23.

## Round 7 (2026-11-27): metric strips and a neutral dark theme, on user request

| Change | Verification |
|---|---|
| `MetricStrip`: one reusable metric component (number above label, whole cell clickable with a small arrow, hover and focus states, colour only for meaningful status). Used by the administrator (Academic overview; Extra-hours payments with "View records"), advisor (Your students), coordinator (Student progress totals, borderless inside its card) and student summary (`StatStrip` now renders through it). `FigureLine` and the old stat-tile styles removed | Screenshots of all four roles in light and dark; keyboard: Tab moves between metrics with a ring, Enter opened the filtered offerings list |
| Explanatory sentences about clicking removed; administrator setup rows gained the same small arrow | Screenshot |
| Neutral dark theme replacing the navy-tinted one; every pairing measured (text 13.8-15.3:1, secondary 5.6-7.1:1, links 7.8:1, primary button 15.0:1, input edges 3.1:1, badges 5.5-6.0:1, coral 5.1-6.2:1; teal now 6.6-8.0:1) | Dark profile, students list, schedule, draft editor screenshots |
| Full sweeps | 95 routes in light and 95 in dark: no console errors, page overflow or raw values |

## Round 8 (2026-11-27): fixes from review, rehearsal and handoff

| Finding (user) | Change | Verification |
|---|---|---|
| Page does not centre on wide screens | Dashboards are a centred 1200px column | Screenshot at 1885px |
| "I can't find any animation" | Page rise-in, dashboard stagger, arrow nudges, account menu, chip and tab colour transitions; reduced motion keeps short fades | Animation probe; full sweep |
| "Academic terms" did not look like a button | Section actions are small buttons with an arrow | Screenshot |
| (found in the user's screenshot) Header and setup named different terms | Setup and dates use the term open for advising | Screenshot: all three name Spring 2033/2034 |

Rehearsal: 26/26 workflow steps on a fresh sandbox; 95-route sweep clean.

## Final status

All planned rounds are complete. Nothing is committed: the branch `feat/ui-ux-rubric-pass` holds every change as uncommitted work until the user asks for a commit.

**Still open (outside this UI pass):** D01 installment confirmation (High), D02 multi-session courses (High), D03 plans and unpublished offerings (High), D04 German courses in bachelor eligibility (needs a university decision), D05 semester-standing retry (High), D06 boolean GPA (Medium). Not tested anywhere in this pass: Edge, screen readers, live Stripe, live Google, real email delivery, and real users.

**To see the server-side changes in the evaluation session**, restart it (records are kept): stop the API on 5002, then `npm.cmd run evaluation:start` in `server/`.

## Remaining rounds (plan as of round 7, superseded)

| Round | Scope |
|---|---|
| 8 | Evaluator rehearsal with the demo accounts on the real evaluation database (read-only walk unless you say otherwise), final handoff, and a commit if you ask for one |

## Remaining rounds (plan as of round 6, superseded)

| Round | Scope |
|---|---|
| 7 | Evaluator rehearsal with the demo accounts on the real evaluation database (read-only walk unless you say otherwise), final handoff, and a commit if you ask for one |

## Remaining rounds (plan as of round 5, superseded)

| Round | Scope |
|---|---|
| 6 | Previously working requirements through the UI: draft → sessions → ready → process; slot change and swap decisions; extra hours → payment → receipt; graduation return → resubmit → accept; exit exam; calendar states. Re-check the new navigation inside each flow |
| 7 | Evaluator rehearsal with the demo accounts, final documentation, and a commit if you ask for one |

## Remaining rounds (plan as of round 4, superseded)

| Round | Scope |
|---|---|
| 5 | Student My schedule page (density, the legacy Override requests card, which needs a team decision), the advisor's older-style extra-hours panel, and a check of every remaining page against "no random buttons" |
| 6 | Previously working requirements, through the UI rather than only the API: draft → sessions → ready → process; slot change and swap decisions; extra hours → payment → receipt; graduation return → resubmit → accept; exit exam; calendar states |
| 7 | Evaluator rehearsal with the demo accounts, final documentation, and a commit if you ask for one |

## Commands

```powershell
# From server/: disposable sandbox (never touches 27028 or 5002). Wait for "[sandbox] READY".
node test/uiux-sandbox.local.mjs
# From client/: build against the sandbox
$env:VITE_API_URL = "http://127.0.0.1:5099/api"; npx vite build
# From server/: route plan with real IDs, then screenshots
node test/uiux-plan.local.mjs test/uiux-sandbox/manifest.json test/uiux-plan-after.json after
node test/uiux-shot.local.mjs test/uiux-plan-after.json test/uiux-shots/after
# Regression on its own temporary replica set (does not use MONGO_URI from server/.env)
node test/runRegression.local.mjs
node --test test/draftAutoSave.test.mjs test/demoPaymentMode.test.mjs test/evaluationMail.test.mjs
# Zoom, dark, keyboard and print checks use the same harness with "width", "theme", "keys" and "media" fields
npm.cmd run evaluation:check
```

Screenshots are in `server/test/uiux-shots/`: `base/` (before) and `after/` use the same plan generator, accounts and viewport; `targeted/` holds dark mode, other viewports and interactions. They are ignored files. The sandbox is rebuilt on each run, so record IDs and times differ between runs while accounts and scenarios match.

## Product-manager demonstration (evaluation accounts, password `Password123!`)

Goal: discover a task, complete it, understand the outcome, recover from an error, and return to context.

1. **Discover.** Sign in as `salma.advisor@guc.edu.eg`. Open **Graduation plans** and choose **Start a plan**. Pick Nora Nabil, then **Continue to plan**.
2. **Complete.** Sign in as `mina.coordinator@guc.edu.eg`. Under **Decisions → Graduation plans**, open Seif Ashraf's plan; the heading names him. Write a note, choose **Return for changes** and confirm.
3. **Understand the outcome.** Sign back in as Salma. Open the bell; the notification's **Open graduation plan** link goes to the plan, where the coordinator's note is shown.
4. **Recover from an error.** As Salma, open Students → Maya Hany → Schedule → **Edit draft**. Select a **Blocking** issue such as "MATH 103 needs a lecture session"; that course's sessions open at its row. Assign a lecture and save.
5. **Return.** Use **Back to schedule** and **Back to students**; the student list keeps its search and filters.

## Log

- 2026-11-27: branch created; guidance read; sandbox and harness built; baseline of 95 routes. Implemented palette, grouped sidebar, notification paging and links, sentence-case labels, record headings, plan creation dialog, validation links, payment labels, safe server errors, D07, D08 and D09. Regression: 78/78 backend tests and 23/23 evaluation HTTP checks; after-sweep 95/95 routes with no console errors or page-wide overflow.
- 2026-11-27 (round 2): financial list and offering table layout; "not found" headings; advisor notification links into the student record (verified live); 200% zoom fix on extra-hours pages; print styles; route-level code splitting; keyboard trails; full dark and 200% sweeps (95/95 each). Regression on an isolated replica set: 75/75 and 14/14; evaluation check 23/23.
- 2026-11-27 (round 3): staff dashboards rebuilt as one desk (queue, gaps, figures) on user request; docs and the recorded dashboard rule updated; 95-route sweep clean.
- 2026-11-27 (round 4): action popups redesigned (bottom right, white card); return links for Notifications and Profile; slot-change pages onto shared components with filter-preserving Back; GSAP skills installed (not added to the app); 95-route sweep clean.
- 2026-11-27 (round 5): workspace navigation for every role, account menu, compact list toolbar, breadcrumbs, advisor extra-hours section; 95-route sweep clean.
- 2026-11-27 (round 6): course exceptions made honest and working; 15 UI flows pass; draft editor keeps its term on return; regression 75/14/23 clean.
- 2026-11-27 (round 7): reusable MetricStrip on every dashboard; neutral dark theme; 190-capture sweep clean.
- 2026-11-27 (round 8): centred dashboards, visible restrained motion, button-style section actions, admin term mismatch fixed; rehearsal 26/26; sweep clean. All rounds complete.
- 2026-11-27 (after round 8, on user request): advisor Extra hours tab in Requests with "Requested by: Me" and a student picker for New request; overview queue description and rows fixed; "requests you sent" now filtered to the advisor. Verified in the sandbox (light and dark, 1000px).
