# Sprint 2 manual acceptance suite

Prepared 2026-11-25 from the current source, [requirements](sprint-2-requirements.md), and [implementation brief](../design/implementation-brief.md). This is a runnable test plan, not a report that the requirements passed. Run the ordinary cases first, then races and destructive boundary cases. Keep a fresh run for each tester.

Integration note: the latest main adds mandatory-course-removal workflows and additional demo
students. The coverage inventory below predates that merge; its statements that all removal
workflows are missing need a separate requirement audit. The existing 69-candidate suite is
retained, and the combined seed/API smoke check passes with main's additional fixtures.

## Start and reset

In a PowerShell terminal at the repository root:

> **Known issue (2026-12-08):** `demo.js` does not read `--sprint2` or `--check`, so `demo:sprint2` and `check:sprint2` start the plain demo. Use the `evaluation:prepare` / `evaluation:start` commands until it is fixed.

```powershell
cd server
npm.cmd ci
npm.cmd run demo:sprint2
```

In a second terminal at the repository root:

```powershell
cd client
npm.cmd ci
$env:VITE_API_URL = "http://127.0.0.1:5002/api"
npm.cmd run dev -- --port 5173 --strictPort
```

Open **http://localhost:5173**. Use `npm` instead of `npm.cmd` on macOS/Linux, and `VITE_API_URL=http://127.0.0.1:5002/api npm run dev -- --port 5173 --strictPort` for the client.

The launcher creates a temporary MongoDB replica set, loads the evaluation catalogue/accounts, reuses the Member 9 payment seed, and adds the Sprint 2 fixtures. It ignores the configured application database, captures SMTP locally, and uses Stripe test checkout for new manual gateway payments. On Windows it reuses an installed MongoDB executable under Program Files (a separate process, port and data directory); otherwise the first run may download MongoDB 7.0.24. You can also explicitly set `MONGOMS_SYSTEM_BINARY` to your installed executable. It starts the real Express app without the ordinary startup's destructive override reseed. **Do not start `npm run dev` in server alongside this launcher.** The API port is 5002, separate from the usual 5000.

The terminal prints the local email viewer URL. Refresh it to inspect captured messages (raw MIME, including recipient, subject and body; encoded portions may need MIME decoding). These messages are not delivered to GUC inboxes. Fixture creation generates mail too; use recipient, subject and the last message number before each test to identify new mail.

**Reset:** Ctrl+C in the server terminal, run `npm.cmd run demo:sprint2` again, log out/clear old browser login, and log in again. The entire disposable run is replaced. IDs, deadlines and tokens change. No manual database edits or application `.env` changes are needed. Closing the client alone does not reset data. Do not run the old Member 6 reset script for this suite.

`npm.cmd run check:sprint2` independently seeds a temporary replica set, runs fixture/API smoke checks, then deletes it. It does not run this manual suite or alter a running manual session. It overwrites the generated manifest with its own now-expired IDs; start the manual launcher after the check.

## Accounts and fixture map

### Stripe test checkout

To test real Stripe-hosted checkout, put a Stripe **test** secret in the ignored `server/.env`
as `STRIPE_SECRET_KEY`, stop the current demo, and run `npm.cmd run demo:sprint2` in
`server/`. Keep the same client command and API address (port 5002). Restarting resets progress.
Historical payment fixtures use `FIXTURE-` references and make no provider calls. Every new gateway attempt uses Stripe.
Log in as `m9.failed@student.guc.edu.eg`, open its request, and retry gateway payment to open
Stripe. After a successful test payment, its new receipt should have a `pi_` reference.
`check:sprint2` remains offline-provider smoke coverage; it does not validate Stripe checkout.

Stripe is the default; a missing or live key stops startup rather than silently choosing the local gateway. The local sandbox and its endpoint have been removed. For a declined payment, enter `4000000000000002`, expiry `12/39`, CVC `123`, a name and `student@example.com`; leave save-information unticked. Return to the application and cancel, then retry with `4242424242424242` for success. Confirm one paid receipt with the quoted amount and a `pi_` reference.

Every account uses **`Password123!`**, for local testing only. Separate browser profiles are required for different simultaneous roles; tabs and most incognito windows in the same profile share login storage.

| Role | Login |
|---|---|
| Coordinator Mina | `mina.coordinator@guc.edu.eg` |
| Administrator Nadia | `nadia.admin@guc.edu.eg` |
| Advisor Salma | `salma.advisor@guc.edu.eg` |
| Other advisor Ahmed | `ahmed.advisor@guc.edu.eg` |

For the following students, the login is **`s2.<key>@student.guc.edu.eg`**. Search staff student lists by the full name or student ID printed at startup. All are CS semester 5 with GPA 2.00 and Salma assigned, unless stated otherwise.

| Student key | Initial state and intended use |
|---|---|
| `create`, `noprefs` | No schedule; first has submitted preferences, second has none |
| `draft` | Long name; QA 101 + mandatory failed QA 104 selected (8 hours), no sessions; QA 106 already passed |
| `racea`, `raceb` | Separate drafts selecting QA 101; last-seat race |
| `review`, `reviewother` | Complete QA 101 schedule, Ready for Student Review; reviewother belongs to Ahmed |
| `reopen` | Synthetic processed advising schedule; 28 synthetic history rows for pagination |
| `invalid` | Deliberately invalid draft: missing mandatory QA 104, missing sessions, unmet QA 103 prerequisite, unpublished QA 105, over allowance |
| `closed` | Empty draft in expired term |
| `reminder`, `urgent` | Open drafts with deadlines five days and twelve hours from startup |
| `empty` | No schedule/requests/history for empty-state checks |
| `graduate` | No plan; only QA 102 and QA 103 remain; QA 103 requires QA 102 in an earlier term |
| `planprivate` | Private incomplete plan owned by Salma |
| `plansubmit` | Valid submitted plan awaiting a decision |
| `planaccept` | Synthetic accepted plan visible to its student |
| `verifiedextra` | Recent accepted plan plus 28-hour draft; QA 113 supports the verified graduation exception |
| `exit` | Only QA 102 failed and remaining, no exit request |
| `exitreject` | Same remaining failure, pending request created by Ahmed for rejection |
| `exitinvalid` | Remaining QA 102 has never been failed; exit request should be unavailable |
| `extra`, `repeated` | 28-hour draft; QA 111 is new for extra, previously failed for repeated; extra also has 27 rejected requests |
| `probation` | GPA exactly 3.70, one consecutive probation semester; extra-hours refusal and warning tests |
| `withdraw`, `reject` | Independent pending extra-hours requests submitted by Salma |
| `inactive` | Deactivated advising student with a draft; login/edit refusal |
| `normalone` | Normal student, processed group 5CS1 |
| `normaltwo`, `normalthree` | Normal students, processed group 5CS2, identical subjects; eligible swap completers |
| `normalwrong` | Normal student in 5CSX with a different course set |
| `fullholder` | Holds the one seat in QA 101 lecture FULL; leave untouched |

Payment students use **`m9.<key>@student.guc.edu.eg`**, in **Winter 2029/2030**. Their assigned advisor is printed by the existing seed; use that advisor where ownership matters.

| Key | Initial state |
|---|---|
| `pending`, `rejected`, `withdrawn` | Corresponding request states |
| `choice` | Approved, Awaiting Payment Choice |
| `wallet` | Pay Now selected, wallet EGP 5,000 |
| `short` | Pay Now selected, wallet EGP 100; insufficient balance |
| `failed`, `cancelled`, `open` | Historical failed/cancelled attempts and an account ready to open Stripe |
| `paidwallet`, `paidgateway` | Paid financial records and receipts |
| `refunded` | Previously paid, refunded to wallet |
| `deferred`, `dropped` | Synthetic confirmed deferred charge, and cancelled deferred charge |

The generated **`server/.temp/sprint2-manifest.json`** records current IDs, student IDs, term labels, course/offering IDs and graduation planning terms. It is ignored by Git. Never paste authentication tokens into evidence files.

**Term keys:** use `open` for all s2 cases unless another key is named; `closed` for expired-draft checks; `copyTarget` for copying; `reminder7`/`reminder24` for reminders. Year labels are synthetic and intentionally separated; actual dates are relative to startup. Planning uses the actual next available Winter/Spring/Summer returned by the API, printed in the manifest. Payment fixtures retain their existing 2029 deadline; this version must be refreshed before that deadline if used in later years.

**QA courses:** 101 = 6 hours (lecture/tutorial/lab, 2 each); 102 = 2-hour core prerequisite; 103 requires 102; 104 mandatory when failed; 105 unpublished; 106 passed by draft; 107 DMET-only; 108 semester 10; 109 Spring-only; 110 = synthetic 28-hour base; 111 = 4 hours; 112 = 5 hours; 113 = 6 hours; 114 = 2-hour elective. Synthetic hours make pricing boundaries reproducible; they are not curriculum claims. Graduation remaining-course calculation currently excludes electives, so graduation fixtures use core courses.

QA 101 has group 1 at 08:00 on Saturday/Sunday/Monday, group 2 at 10:00 on those days, lecture LAST with exactly one free seat, lecture FULL with none, and lecture CLASH overlapping group-1 tutorial. Counts come from seeded schedule references. Other QA components use distinct afternoon slots across the week, including the tutorial required by QA 110. QA 101 + QA 104 + QA 114 is a valid 10-hour combination once every component is assigned. Only the explicitly labelled CLASH alternative intentionally overlaps.

## Evidence and verdict rules

Open the generated **`server/.temp/sprint2-results.csv`** in a spreadsheet and save a copy outside `.temp` before recording results. It includes each case's steps/expectations and expands the A/U matrix separately for every feature group. Add run date and requirement IDs from the coverage register as needed. Every row starts NOT RUN. Record before/after states, seat counts and wallet amounts where applicable. A disabled button proves only UI behavior; replay the request to prove backend rejection. A successful mutation needs a refresh/readback and the next role's view. A missing workflow/provider is BLOCKED, never PASS. Resetting overwrites the blank sheet, so preserve completed copies separately.

Apply **U01-U08** to every feature group below, and **A01-A08** to each endpoint exercised. These are part of its acceptance, not optional finishing checks. Record individual sub-results if a row has several assertions; one failure makes the row FAIL.

## Coverage register

This preserves the earlier documentation-based inventory of 69 implemented candidates. Passing this suite, including dependencies, determines actual completion. It does not assume the earlier count was a verified acceptance result.

**Current source-review warning:** Req 119's advisor notifications are attached to the legacy override submit/withdraw handlers, while the newer dedicated `/overrides/slot-changes` submit/withdraw handlers do not contain the same calls. C01/C02/N04 deliberately expect the required notifications and should expose this gap. The fixture checker reports a diagnostic if an actual slot-change submission creates no advisor notification; a successful fixture check does not waive that product failure. Fixing application requirements is outside this test-data change.

| Requirement IDs | Cases |
|---|---|
| 24 | O01-O03 |
| 35, 36, 37, 38, 39 | W01-W07 |
| 40, 41, 42, 43, 44, 45, 46, 47, 48 | C01-C08 |
| 62, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 82 | D01-D12 |
| 83, 84, 85, 86, 87, 88, 90, 95, 96 | E01-E10 |
| 91, 93, 94, 97, 98, 99, 100, 101, 102, 127 | F01-F10 |
| 103, 104, 105, 106, 107, 109, 110, 111, 112, 113, 114 | G01-G08 |
| 108, 115 | X01-X04 |
| 116 | K01-K04 |
| 118, 119, 121, 122, 123, 124, 125, 126 | N01-N07 |
| Partial 59, 63 | D02, D03, D07; bachelor/mandatory policy coverage remains incomplete |
| Partial 117, 120 | N08; only implemented event sources are executable |
| Missing 60, 64, 65, 66, 67, 68, 69, 81, 92 | BLOCKED; do not count synthetic states as implementation |

## O — Offering duplication (administrator)

| Case | Steps | Expected result |
|---|---|---|
| O01 | Nadia → Course offerings → copy from `open` into `copyTarget`. Record source QA 101 counts and target QA 101 KEEP slot first. | Existing target QA 101 skipped and unchanged (KEEP, capacity 17). Other source offerings copied as unpublished drafts with instructors, eligible groups, slots, rooms and maximum capacities. New slot IDs; assigned counts zero. No schedules, enrollments, requests or history copied. |
| O02 | Repeat the same copy. Open an added offering, inspect room/instructor conflicts, review and publish one. | Repeat skips existing courses, no duplicates/overwrites. Inspect any reported room/instructor conflicts; ordinary QA afternoon slots do not conflict. Unpublished copies cannot be used in scheduling before publication. |
| O03 | Try same source/target, target earlier than source, missing target and unknown IDs. Replay copy as Salma and student. | Specific validation/404 or role refusal; target data unchanged. |

## D — Advising drafts, sessions, review and reopening

| Case | Steps | Expected result |
|---|---|---|
| D01 | Salma → Students → create → Schedule → choose `open` → create draft. Repeat with noprefs. Try duplicate creation and rapid double-click on a fresh run. | Preferences shown for create; no preferences does not block noprefs. Exactly one schedule per student/term, initially Draft; no student visibility yet. |
| D02 | Open draft's editor. Inspect eligible courses. Search QA codes. | QA 114 eligible elective, QA 102 eligible core; QA 103 excluded (unmet prerequisite), 105 excluded (unpublished), 106 excluded (passed), 107 excluded (major), 108 excluded (progression), 109 excluded (season). QA 104 is mandatory and already selected. |
| D03 | Add QA 114 to draft, observe hours before saving; save, leave and reopen. Remove it, discard, then remove and save. Try removing QA 104 through UI and by omitting it from PUT. | Initial selected=8, allowed=30, extra=0, remaining=22; adding QA 114 gives 10/30/0/20. Discard preserves stored courses; save persists removal. Mandatory removal refused without changing data. |
| D04 | Open same draft in two tabs, save in first, then save changed selection in stale second. Try empty/incomplete permitted draft on create. | Stale save 409, first edit retained. Incomplete draft can save and reopen; validation explains remaining work. |
| D05 | In draft, open QA 101 sessions. Assign group-1 lecture, tutorial, lab; save. Move all three to group 2. Refresh another student's session options after each action. | Week reflects exact slot IDs; old capacities released, new capacities consumed once; counts survive refresh. Types cannot be interchanged. Removing a course with sessions is refused. |
| D06 | With group-1 tutorial assigned, try lecture CLASH. Try lecture FULL. Then remove lab, verify one seat returned; remove all QA 101 sessions, then remove optional QA 101 and restore it. | Clash/full requests refused atomically. Unchanged original assignment on failure. Each removal releases exactly one seat; selected course remains until course removal is saved. |
| D07 | Open invalid → Schedule → validation. Also inspect closed and inactive drafts. | All relevant issues shown together: missing mandatory QA 104, prerequisite QA 102, unpublished QA 105, missing components, 38 selected hours over 30. Ready action refused. Closed/inactive edits refused server-side. |
| D08 | Use create's new draft: select only QA 101, save, assign all group-1 components; validate; mark Ready for Student Review. Log in as create. | No blocking issues; state becomes Ready, student sees read-only schedule, receives notification and can request a change. Staff direct draft edits now refused. Repeated mark does not duplicate notification/state transition. |
| D09 | Before changing reopen, log in as that student and view processed schedule. As Salma, reopen with blank reason (fail), cancel a valid confirmation, then reopen with `Correct timetable after review`. | Successful reopening changes to Draft, retains reason/actor/date and adds one history row. Student no longer sees schedule until it is complete/valid and marked Ready again. Repeating reopening is refused. |
| D10 | Repeat draft creation/edit/session/ready/reopen permissions as Mina. Attempt as Nadia, normalone and review. Try Salma opening a student assigned to Ahmed. | Coordinator allowed. Admin/students cannot mutate advising drafts. In-system advisor access to another advising student is allowed where the shared draft policy permits it; do not report this as a privacy defect. |
| D11 | LAST-SEAT, after ordinary tests: separate Salma/Ahmed profiles open racea/raceb; both select QA 101 lecture LAST while still free; save almost simultaneously. | Exactly one winner; the other gets full/stale conflict. LAST assigned count=1 and remaining=0. Losing schedule retains its old assignments. Remove winner's slot; capacity returns to 1. |
| D12 | On a fresh run, Nadia changes a QA 101 assigned slot's time to clash with another assigned component, or unpublishes its offering. Refresh review's validation as staff. Restore afterward/reset. | Validation detects the changed live offering and no success hides a blocker. If the administrative edit is correctly blocked, record that path and use the invalid fixture for validation; do not bypass guards in the live database. Deleted-session/malformed historical fixtures require separate developer injection and must be marked BLOCKED if no UI operation can create them. |

## W — Whole-schedule swaps (normal students)

| Case | Steps | Expected result |
|---|---|---|
| W01 | normalone → My schedule → See other groups → request 5CS2. Try no desired group, own group, duplicate submission/double-click. | Current 5CS1 and complete schedule auto-filled and not editable. One active request only; own/ineligible groups refused. Request visible in own history as Open. |
| W02 | normaltwo → Swap requests → Requests you can complete → view schedule. Compare normalwrong and normalone views. | normaltwo sees QA 101's full lecture/tutorial/lab and desired group; requester identity absent from screen and API response. Wrong course set and requester self cannot complete it. |
| W03 | normaltwo completes W01. Record all three slots and group values before/after for both students. | Atomic exchange of 5CS1/5CS2 and every component. Course codes unchanged, offering capacities unchanged. Both histories show Completed; both receive private notifications; no partner identity leak. |
| W04 | normalone creates a new request for the other eligible group, cancels withdrawal confirmation, then withdraws. Retry withdrawal, and try withdrawing completed W01. | Cancel leaves Open; confirm gives Withdrawn with history/time. Final states cannot be withdrawn. Only requester can withdraw. |
| W05 | Fresh run: normalone requests 5CS2. normaltwo and normalthree load it and complete almost simultaneously. | Only one completes; other gets conflict. Exactly two students swap; no partial move or capacity change. |
| W06 | Fresh run: after submitting a request, Nadia edits the open term so registration closes before yesterday, advising deadline yesterday, swap deadline yesterday (preserve date ordering). Refresh history and eligible list; replay completion/withdrawal. | History derives Expired; eligible list omits it; completion/withdrawal refused. Reset immediately afterward because this closes other s2 workflows. |
| W07 | Fresh run: normaltwo opens its own request for 5CS1, then completes normalone's request for 5CS2. | normaltwo's old request closes automatically with the corresponding history explanation. Stale desired membership, unpublished target, other-term schedules and different subjects must be revalidated if changed between list and completion; use A-series replay checks. |

## C — Slot-change requests and decisions

| Case | Steps | Expected result |
|---|---|---|
| C01 | review → My schedule → request a lecture change for QA 101 with `Prefer group 2 on Saturday`. Repeat for tutorial with empty preference, and lab. | Each identifies term, course, component and actual current slot; note optional. Submitting does not move any seat. Requests appear Pending in My slot changes; Salma notified. |
| C02 | Cancel withdrawal confirmation for one Pending request; then withdraw it. Attempt repeat withdrawal and withdrawal as reviewother. | Withdrawn only once, scoped to owner; no seat movement. Salma receives withdrawal notification. |
| C03 | Salma → Slot changes. Search review's student ID/name/QA 101. Filter status, advisor, course and date, including combinations and no matches. Open detail, return, refresh URL. | Only assigned students' requests for advisor; Mina sees all including reviewother (submit one as that student). Filters and return context retained; details correspond to selected row. |
| C04 | Open pending lecture request, compare group 1, group 2, FULL, LAST and CLASH. | Shows current and alternatives, remaining seats and conflicts. FULL unavailable; CLASH conflicts with group-1 tutorial. Preview alone makes no changes. |
| C05 | Approve lecture to group 2 with optional response note; sign in as review. Replay decision. | Exact replacement shown, old seat +1/new seat -1, schedule stays Ready for Student Review; student sees Approved and response. Repeating cannot reverse/double-move. |
| C06 | Reject another Pending component, cancel first then confirm with note. | Rejected with actor/note; schedule and capacities unchanged. Approved/rejected/withdrawn cannot be decided again. |
| C07 | Try new change as draft, reopen (processed before D09), inactive, normalone, and after closing deadline at the end. Forge another student's schedule/course or a component not assigned. | Only own Ready schedule before deadline is accepted; no direct student replacement-slot assignment. Duplicate pending request for same component must not create duplicate work. |
| C08 | Fresh run: create lecture requests for review and reviewother, both staff choose LAST simultaneously. Also race withdrawal against approval on one request. | One final-seat winner; losing request/schedule/capacities unchanged. Withdrawal/approval has one final outcome; observer views reload correctly. |

## E — Extra-hours requests, decisions and choice

| Case | Steps | Expected result |
|---|---|---|
| E01 | Salma → extra → Extra hours → New request, choose open, QA 111, 2 extra hours, valid reason, preview only. Repeat with repeated. | New: 28+4=32 total, allowance 30, 2×800=EGP1,600. Repeated: 2×1,000=EGP2,000. Server owns eligibility and quote; no stored request/payment yet. |
| E02 | extra preview QA 112 with 3 extra hours; QA 113 with 4; QA 111+112 exceeding 34. Repeat QA 113/4 for verifiedextra. Try probation. | Ordinary +3 accepted (33 hours, EGP2,400), ordinary +4 refused without accepted-plan evidence, >34 always refused. verifiedextra +4 accepted (34, EGP3,200); GPA 3.70 refuses increases. Never infer graduation from semester alone. |
| E03 | Try blank reason, 0/negative/fractional requested hours, wrong overflow (1 instead of 2), missing course, selected QA 110, unoffered/unpublished/wrong-major/unmet-prerequisite offerings. Tamper quote price/role. | Validation/refusal with no new request and no client-controlled pricing. If UI excludes invalid values, replay API via A-series. |
| E04 | Preview E01, change extra's draft in another tab, submit old quote. Restore 28 hours, preview afresh, double-click submit. | Old quote refused; fresh request created once; duplicate unresolved request blocked. No hours activated. For approval-staleness test, change draft after request, expect approval refusal, reject stale request and restore before normal submission. |
| E05 | Mina → extra-hours requests. Search extra's human ID; filter Rejected and paginate its 27 records; then clear. Filter advisor, decision, settlement option and status against m9 accounts. | Correct subset, no repeated page rows, filter changes reset page. Pending first where configured. No matches clearly distinguished from empty dataset. Detail contains student/advisor, courses, hours, eligibility, itemized quote, decision, settlement and submitted date. |
| E06 | Mina approves E04's fresh pending request: blank note first, then `Eligibility and price reviewed`. Nadia/Salma try decision route. | Blank note refused; only coordinator decides. Awaiting Payment Choice, saved note/actor/time. Draft and wallet unchanged. Relevant notifications appear. |
| E07 | Mina rejects reject's independent pending request, cancelling confirmation first. Salma withdraws withdraw's independent request, cancelling first. Try Ahmed withdrawal and final-state withdrawal. | Correct final status/history; no payment offered after rejection/withdrawal; only submitting advisor withdraws pending requests. |
| E08 | extra student opens approved request, checks every price line, chooses Pay Now; cancel first. Retry same choice; attempt to switch from stale tab. m9.choice chooses installment instead. | Pay Now → Awaiting Payment, no charge/activation yet. Same choice idempotent, conflicting choice refused. Installment choice → Awaiting Deferred Confirmation; choosing alone creates no charge. Confirm it with s2.instready (Req 92: Deferred, charge on installment 2, courses active, wallet unchanged, repeat click replays) and check s2.instnone (button disabled, reason shown, no change). |
| E09 | Log in as extra, repeated, m9.rejected and m9.failed. View My requests and decision timeline. | Own pending/rejected/approved/failed/history states visible accurately; explicit Failed from m9 fixture, no other student's details. History does not merge choice with successful settlement. |
| E10 | Fresh run: race coordinator approval against submitter withdrawal; race two different student settlement choices in separate same-account profiles. | One persisted final decision/choice; no duplicate history, charge or usable hours. The loser sees updated state/conflict. |

## F — Payments, receipts, financial lists and reversal

Record each request's displayed amount **A** before paying: m9 amounts come from the unchanged catalogue seed, not the QA 1,600 quote. Never assume every fixture costs the same.

| Case | Steps | Expected result |
|---|---|---|
| F01 | m9.wallet → Extra hours → pending payment → Wallet. Record wallet, selected courses and hours; pay, refresh, retry stale page. | Wallet becomes 5,000−A once, one debit/financial record, status Paid, approved courses/hours activate once. Receipt has wallet method/reference. |
| F02 | m9.short attempts wallet, then chooses gateway. On Stripe use the declined test card; return and cancel, then retry with the successful test card. | Insufficient wallet never partially debited; decline no activation. Retry success yields one gateway payment and activation; wallet remains 100. Application asks for no real card/CVV/password. |
| F03 | m9.failed and m9.cancelled retry successfully. m9.open cancel checkout then retry. Double-click Pay; open same checkout in two tabs. | New attempts/history tracked, stale/repeated outcome cannot double-charge. Only confirmed gateway success activates courses. A cancelled/expired old checkout cannot later charge through a stale browser outcome. Expiry requires waiting past its displayed expiry; mark NOT RUN if skipped. |
| F04 | m9.paidwallet and m9.paidgateway → financial history → receipt → download PDF. m9.deferred → deferred confirmation → PDF. | Amount, student, term, method/reference/date match persisted record. Deferred document says outstanding installment/due amount/date, never “paid receipt”. Files open and contain readable content. |
| F05 | As Mina and Nadia open Extra-hours financials; record baseline totals. Search by student ID, request reference/ID, payment reference and deferred reference copied from details. | Each search returns matching records, own detail links correct, all required columns shown. Students/advisors cannot use staff list/export/detail endpoints. |
| F06 | Filter Paid/Deferred/Refunded/Cancelled, settlement option, dates and combinations. Choose today's Cairo date for newly generated records; try reversed/impossible dates. Clear all. | Filters compose, counts agree with visible records, date errors do not show false success. Boundary-specific tests use timestamps from exported data; no claim of midnight coverage unless exact boundary records were exercised. |
| F07 | Export an empty subset, one student's subset and all filtered results. Open CSV in a text editor and spreadsheet; compare counts, amounts, options/status/references to API/display. | Only matching records exported, stable headers, quoting correct, no other students leaked. Check values beginning with formula characters are escaped if present; label that subcase NOT RUN if fixture has none. |
| F08 | Nadia opens m9.paidgateway record. Empty reason (fail), cancel, then refund with reason. Record wallet before B. Retry and race same refund as Mina. | Status Refunded, wallet B+A exactly once, retained original reference/date/amount, one refund ledger entry, owned courses/hours revoked. Refresh student history and notifications. No double credit. |
| F09 | Mina cancels m9.deferred's outstanding charge, after empty-reason and cancel-dialog checks. Retry. | Charge/request Cancelled; installment line cancelled; courses/hours revoked; wallet unchanged, no refund credit. Existing dropped is a final-state refusal control. Synthetic deferred state tests cancellation, not Req 92 confirmation. |
| F10 | After F01, assign a session to an activated course in its draft and refund; check seat released. Separately mark another paid draft Ready for Review and attempt reversal. | Ownership survives assignment; refund releases seat once. Ready/processed schedules refuse unsafe reversal without wallet/ledger/course changes. Missing-ledger/ownership corruption and standalone-transaction refusal need a separate isolated fault-injection test, not hand edits to the running demo; record BLOCKED here if not exercised. |

## Member 10 ? ordered manual run (Google excluded)

Use the running Sprint 2 API on port 5002. All passwords are `Password123!`. Do not restart between cases: restarting resets progress. Staff: `salma.advisor@guc.edu.eg`, `mina.coordinator@guc.edu.eg`, `ahmed.advisor@guc.edu.eg`. Student logins below use `s2.<key>@student.guc.edu.eg`. Use separate browser profiles for roles.

Creation starts at **Students ? open student ? Graduation plan ? Start private draft**. The sidebar Graduation plans page lists existing plans; it does not create one.

1. **106, private incomplete draft:** Salma opens Students ? Sprint Two graduate (`s2.graduate`) ? Graduation plan ? Start private draft. Assign QA 102 to the first offered planning term and leave QA 103 unassigned. Save private draft and refresh. Expect saved incomplete plan. Check Mina's list, Ahmed's list, and graduate's student Graduation plan: none may expose Salma's private content. Use their own role-specific routes when checking access, not just an advisor URL that a role guard blocks.
2. **104, edit:** Salma returns to the student's Graduation plan ? Edit private draft. Change QA 102's term, Save private draft, refresh and verify. Open two editing tabs; save a change in one, then a different change in the stale tab. Expect stale-write error, not overwriting. Finish with QA 102 in the first term and QA 103 unassigned.
3. **105, delete:** Use the separate `planprivate` fixture. Salma ? Graduation plans ? Sprint Two planprivate ? Delete draft. Cancel first and verify it remains; confirm on the next attempt and verify it disappears. Preserve graduate's plan for subsequent cases. Another advisor must not gain delete access.
4. **107, submit:** Open graduate's plan. With QA 103 missing, submission must be blocked with an explanation. Edit and try QA 103 in the same/earlier term than QA 102; expect prerequisite validation to prevent submission (validation may occur at save). Correct QA 102 first, QA 103 later; save, Open plan, Submit for Coordinator review and confirm if prompted. Expect Awaiting Coordinator; no Edit/Delete actions, and refresh preserves state. Student cannot view it as accepted yet.
5. **110, lists:** Salma's Graduation plans lists her submitted graduate plan. Mina's Graduation plans lists it too. Ahmed's own list must not expose Salma's private drafts or present her submissions as his. Verify a remaining private draft stays absent from Mina's list; create another unfinished draft if you deleted the only one.
6. **111, filters:** Mina ? Graduation plans ? Plans. Test Status Awaiting Coordinator/Accepted, Advisor Salma, Submitted from/to covering the actual submission date. Combine filters, test a no-match date range, clear all, and open/back from a result. Expect matching records and retained filter context; private drafts excluded.
7. **112, search:** Mina searches graduate's ID copied from the student details, Salma's displayed name, and `salma.advisor@guc.edu.eg` separately. Try a nonexistent value, then clear. Expect matching records or an explicit empty result.
8. **113, rejection/resubmission:** Mina opens `plansubmit`, tries Return for changes with an empty Response note (must fail), then supplies a meaningful note. Cancel confirmation once (must remain submitted), then confirm. Salma opens that student's Graduation plan: expect editable private draft and retained response/history. Correct and Save private draft, then Submit for Coordinator review again. Mina must see the resubmitted record; other roles must not see its private intermediate state.
9. **113, acceptance:** Mina opens graduate's submitted plan. Blank Response note must fail. Enter a meaningful note and Accept plan. Verify Accepted, actor/date/note/history after refresh. Repeating or using a stale opposing decision must not undo acceptance. Salma cannot edit/delete it.
10. **114, student access:** Log in as `s2.graduate` ? Graduation plan. Verify QA 102 and QA 103 in the accepted terms. Log in as a different student: their own view must not return graduate's plan. `s2.planaccept` provides a separate seeded accepted display check; it does not prove the acceptance action.
11. **109, approve exit exam:** Salma ? Students ? `s2.exit` ? Graduation plan ? exit-exam panel. Request QA 102 with a concrete explanation; blank reason must fail. Mina ? Graduation plans ? Exit exams ? open exit's request. Blank Response note must fail; add a note and Approve exit exam. Verify final status and notifications. Salma starts exit's private plan, leaves QA 102 unassigned, chooses its Approved exit-exam request, saves and submits. It must accept the approved substitution without also assigning the course.
12. **109, reject exit exam:** Mina ? Graduation plans ? Exit exams ? `s2.exitreject` ? enter Response note ? Reject request. Ahmed (the request creator) checks the response. The rejected exam cannot replace QA 102 in a plan; leaving it unassigned without another valid approval must block submission. Any complete plan must place that course in a valid term. Repeat decisions must not change the final result. `s2.exitinvalid` is the nonfailed-course refusal control.

Record PASS/FAIL and actual result for each numbered case. Requirements 104?107, 109?114 are covered; Req 116 is NOT RUN in this sequence. Google configuration/error feedback alone does not pass Req 116. Detailed graduation, exit-exam and optional calendar cases follow.

## G — Graduation planning

| Case | Steps | Expected result |
|---|---|---|
| G01 | Salma → graduate student → Graduation plan. Create private plan with QA 102 in first available term, leave QA 103 unassigned; save, reload. | Unfinished private draft persists. Mina, Ahmed and graduate cannot read it, including direct API ID (404). Only creating advisor can edit. |
| G02 | Edit G01, move QA 102, save; attempt stale second-tab save. Try placing QA 103 in same/earlier term as QA 102 and submit. Correct QA 102 first term, QA 103 later term. | Stale edit refused. Missing course/prerequisite order blocks submission; corrected plan passes. Invalid season or >term limit must fail when introduced using actual remaining course choices; API cannot submit arbitrary passed/foreign courses. |
| G03 | Salma opens planprivate and deletes: cancel first, then confirm. Attempt as Ahmed; repeat delete after success. | Cancel preserves draft; owner deletion removes it. Other advisor refused; later fetch 404. Submitted/accepted deletion refused. |
| G04 | Submit graduate's complete G02 plan. Double-click; try editing/deleting afterward. | Submitted once, read-only awaiting coordinator; coordinators notified. No student access yet. Advisor sees own submitted plan, not another advisor's private drafts. |
| G05 | Mina → Graduation plans. Search graduate's student ID and Salma name/email. Filter submitted/accepted, advisor, submission dates, combinations, no matches. Open and return. | Correct subset; private drafts never included. Context remains in URL; response fields and history match record. |
| G06 | Mina rejects plansubmit with note (blank/short note fail, cancel confirmation leaves submitted). Salma corrects and resubmits. | Rejection returns plan to owner's private draft, preserving decision history. Student and other advisors cannot see private corrected draft. Resubmission creates new submission metadata without losing history. |
| G07 | Mina accepts graduate or resubmitted plan, after validation. Student reads own accepted plan; another student attempts same ID. Repeat decision and stale contradictory decision. | Accepted final, dated note/actor/history, student access only after acceptance. Replay cannot reverse acceptance. Same student/term accepted-plan evidence is available to extra-hours eligibility. |
| G08 | planaccept student inspects existing accepted view; wrong-role route test as normalone/admin. Two coordinators/tabs decide the same submitted plan at once on a fresh run. | Correct accepted courses/terms and permissions; exactly one final decision. If academic data changes before acceptance, server revalidates and refuses an outdated plan. Never treat a seeded acceptance as proof of the accept endpoint. |

## X — Exit exams and plan substitution

| Case | Steps | Expected result |
|---|---|---|
| X01 | Salma → exit student → graduation/exit-exam request. Select QA 102, enter a concrete explanation of why no valid placement remains; blank/short reason first. Submit twice. | One pending request with saved course/advisor/reason/date; duplicate refused. Coordinator gets action notification. Note: current writer verifies single failed course and explanation, but does not independently prove every possible term placement; record this as an academic-rule review limit. |
| X02 | Mina → Graduation plans → Exit-exam requests. Search/filter, open X01, approve with required note. Student exit reads status/response. Retry decision. | Final Approved with actor/date/note; student/advisor notified; own student view only. Other student's URL refused. |
| X03 | Mina rejects exitreject's request with note. Student checks response. As Salma create exit's graduation plan, select approved exam instead of placing QA 102; submit. | Rejected course must still be planned. Approved exam replaces only its exact single failed course; omission without approval, wrong student's approval, and assigning both course and exam refused. |
| X04 | Attempt request for exitinvalid, inactive, normalone, and a nonfailed course on graduate. Try student/admin request creation and student/advisor decision. | Eligibility/role checks refuse; no request created or decision changed. Stale concurrent approve/reject results in one decision. |

## N — Notifications, dashboard and activity

| Case | Steps | Expected result |
|---|---|---|
| N01 | Before other changes, Mina → Dashboard. Group pending work by student type, request type and advisor; follow student/request links. Repeat after W03/C05/E06/F01/G07. | Normal swap and advising states reflect real actions, correct blocking step and owner; no manual status selector. Links reach matching records. Missing processing/deferred workflows remain blocked, not labelled complete. |
| N02 | Coordinator/admin → Schedule activity, and reopen student's activity tab. Page through 28 seeded rows. Filter action/date and search student ID, Salma name/email. Export displayed rows. | Per-student scope enforced; global includes all. Actor name/email/role, version, date/reason retained; filters/search compose. CSV matches displayed rows (not a claim to export all pages). D09 adds one actual reopening row. Processing rows are synthetic. |
| N03 | Mina → probation → record semester standing with GPA 3.70. Inspect student's bell and local mail. Record another probation semester; then 3.69; then two probation semesters again if below semester ceiling. | Counter 1→2 sends one warning mentioning two semesters and possible termination next semester. Third probation no duplicate threshold warning; recovery resets counter; new pair warns again. Advisor/student cannot submit standing changes. |
| N04 | Mina assigns/reassigns an advisor for empty. Inspect recipient advisor's notifications and local mail. Use C01/C02 on review and reviewother. | Assigned advisor notified; slot submission/withdrawal reaches correct assigned advisor, not unrelated advisor; message links and human student IDs correct. |
| N05 | Right after startup, Salma/Mina inspect reminder and urgent notifications. Refresh/revisit after scanner repeats hourly. | Five-day schedule gets seven-day reminder; twelve-hour schedule gets 24-hour reminder. Deduplication on repeated scans; inactive/processed/expired/no-schedule students excluded. Capture before/after counts. CLI smoke check separately runs scanner twice, without waiting an hour. |
| N06 | In a disposable run use admin term editor to bring reminder7 deadline within 24 hours (registrationEnd must precede it); wait for next hourly scan. | A new 24-hour reminder may appear once, distinct from earlier seven-day reminder. Crossing deadline stops reminders. Mark NOT RUN if timing window not exercised; do not restart launcher because that resets all data. |
| N07 | Open bell → notifications, filter unread/all, mark read, follow links; switch accounts in same browser after logout. | Recipient isolation, count updates, correct role-safe navigation, no previous user's saved destination/token. Email capture verifies generation/recipient only, not external delivery. |
| N08 | Track student and coordinator notifications during W01/W03, D08/D09, C05/C06, E04/E06/E07, F01/F08/F09, G04/G07 and X01/X02. | Implemented sources produce the correct recipient/type/link once after committed changes. Explicitly mark missing mandatory-removal, processing, deferred-confirmation and financial-reversal-request creation sources BLOCKED; direct refund execution is not a reversal request. Fail any implemented decision source that sends no required notification. |

## K — Calendar synchronization

| Case | Steps | Expected result |
|---|---|---|
| K01 | Run without Google credentials, normalone and reopen before D09 → calendar section → connect/sync. Staff attempts calendar endpoints. | Missing provider configuration explained, no fake connection or success. Staff refused. Unprocessed advising schedule cannot sync; other student's term/schedule cannot be requested. This covers failure/permissions only. |
| K02 | OPTIONAL REAL PROVIDER run: configure Google variables as described in README, using a test Google account and registered redirect `http://127.0.0.1:5002/api/calendar/google/callback`. Restart with `npm.cmd run demo:member10`. Connect normalone through Google, cancel consent once, then consent. | Provider-owned OAuth screen; application never requests Google password. Correct connected account; cancelled flow recovers. Expired/replayed/altered OAuth state refused. Record any provider setup blocker rather than claiming a pass. |
| K03 | Sync normalone and advising reopen's processed schedules before D09. Inspect Google GUC Schedule calendar. Sync twice. Perform W03 and sync again. | Recurring lecture/tutorial/lab events match course/title/type/time/room/instructor and Cairo teaching dates. No duplicates on second sync; changed slots update/remove stale events. Users cannot sync each other's schedule. |
| K04 | Disconnect, try sync, reconnect. Revoke access in Google and retry; simulate provider network failure. | Clear disconnected/expired/failure states, useful retry, no false success or partial duplicate event set. A failed provider call is not evidence of successful synchronization. Remove the test calendar through Google after the run if desired; stopping MongoDB does not delete external events. |

`--calendar` preserves the supplied `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `GOOGLE_CALENDAR_REDIRECT_URI` and `CALENDAR_TOKEN_ENCRYPTION_KEY`. It still uses disposable local data, captured email and the selected payment provider. Do not commit these credentials. Manual demos now preserve Google OAuth configuration by default; `--calendar` remains compatible. Only `check:sprint2` blanks OAuth configuration. Connecting still requires the student to start OAuth and grant consent.

## A — Manual API/security matrix

Use browser DevTools Network → an actual request → Copy as fetch; paste into Console only in the disposable session and change one field at a time. Alternatively use Postman. Keep the real route/body/version from the observed request. Use the current manifest for valid IDs. Delete Authorization for unauthenticated checks; obtain the other test account's token through its login for role checks. Never upload tokens with screenshots/HAR files. Re-read the affected record and counts after each refusal.

| Case | Variation to repeat on every exercised read/mutation family | Expected |
|---|---|---|
| A01 | No token, invalid token, token after explicit logout | 401; no data/mutation |
| A02 | Each wrong role; admin is not automatically coordinator; normal vs advising student | 403 or scoped 404, never authorized mutation |
| A03 | Right role, another student's request/receipt/plan; other advisor's private plan; withdrawal by nonsubmitter | 403/404 and no leaked resource; broad advising draft access is a documented exception |
| A04 | Malformed ID `bad-id`, well-formed absent ID `000000000000000000000001`, wrong-resource ID | 400/404, never 500; no changes |
| A05 | Missing body/required fields, wrong scalar/array types, invalid enum, negative/fractional hours, invalid date, unexpected fields where strict | Useful validation; no persisted partial action |
| A06 | Saved `expectedUpdatedAt`/version from an older tab; replay final decision/payment/reversal | Conflict or documented idempotent replay; no duplicate state/seat/money/history |
| A07 | Inject roles, student ownership, allowed hours, eligibility, quote costs, capacity or final payment status | Server ignores/rejects untrusted authority and recalculates; client cannot grant access or activate money/hours |
| A08 | Deadline just before/after; stale changed offering, schedule or academic data; simultaneous last-seat/payment/decision | Live revalidation, atomic winner, loser unchanged. For exact millisecond boundaries or transaction-failure injection not feasible manually, record BLOCKED and request isolated automated evidence. |

Endpoint families: `/offerings/copy`; `/advising-schedules/students/:studentId`, `/:scheduleId`, `/eligible-courses`, `/validation`, `/offerings/:offeringId/sessions`, `/ready-for-review`, `/reopen`; `/swap-requests` and its eligible/mine/complete/withdraw routes; `/overrides/slot-changes`, `/slot-changes/me`, `/slot-changes/:id/withdraw`, `/list`, `/:id/detail`, `/:id/alternatives`, `/:overrideId/resolve`; `/extra-hours/requests` preview/list/detail/decision/withdraw/settlement/payment routes and `/financial-records` list/detail/PDF/export/reverse routes; `/graduation-plans` and `/exit-exam-requests` options/list/detail/create/edit/submit/decision/student routes; `/students/:id/semester-standing`; `/pending-work`; `/schedule-activity`; `/calendar`. Use mounted route files as the authority for exact HTTP verbs.

## U — Interface and regression matrix

Run against offering copy, draft editor, swap list, slot-change list/detail, extra-hours request/payment/history, financial filters/details, graduation editor/decisions, exit exams, dashboard/history/notifications and calendar.

| Case | Steps | Expected |
|---|---|---|
| U01 | Desktop at 1280×720, 1440×900, 1920×1080; long draft name and multiline reasons; light/dark | One heading, readable fields/statuses, reachable actions, no unintended horizontal page overflow; inspect screenshots visually |
| U02 | Keyboard Tab/Shift+Tab/Enter/Space; open every dialog, cycle focus, Escape, reopen | Visible focus, accessible labels, focus stays in dialog and returns to trigger, no keyboard-only traps |
| U03 | DevTools network Slow 3G on initial page and list refresh | Loading state; existing rows retained during refresh; no fabricated empty data |
| U04 | Block relevant API URL in DevTools, reload; unblock and Retry. Block only save after entering text, retry afterward | Error near action, retained text/selections, retry succeeds once, no false success. Do not stop launcher to simulate failure: that destroys the test database |
| U05 | Search quickly with slow requests, Enter, change filters, no matches, clear, detail/back, refresh URL | Latest response wins, no duplicated Enter request, filters restore; none-exist differs from none-match |
| U06 | Double-click all consequential actions, cancel each confirmation, stale tab after another role acts | One persisted transition; cancel changes nothing; stale action explained, state refreshed |
| U07 | Direct wrong-role/unknown URL; login redirect; explicit logout then another role; back links/sidebar | Correct access/not-found page, preserved URL, useful way home/back, one active destination; no cross-account redirect or data leak |
| U08 | Recheck profile, student search/history/preferences, offerings/groups, schedule export, wallet/notifications after tests; inspect console | Existing journeys still work, no uncaught browser errors; unrelated academic/evaluation records intact within test run |

## Closing the run

Reconcile all 69 candidate requirement IDs against their cases plus A/U results. Report separately: fully passed, failed, blocked integrations/provider, and not run. Include defect steps, fixture key, actual response/status, expected persisted result, screenshot and commit/branch. Do not add HTTP checks, parent tests and requirements as though they were the same unit. Stop the launcher when finished; keep only sanitized evidence and the results sheet.

This suite cannot establish unimplemented Req 81/92 behavior, real GUC email delivery, a payment-provider certification, screen-reader conformance, load/security certification, or exact fault/rollback boundaries without corresponding additional tests. Its fixtures make the implemented user journeys reproducible and identify those gaps explicitly.
