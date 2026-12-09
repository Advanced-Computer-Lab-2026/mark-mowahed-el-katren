# Requirements audit — 27 November 2026

Audited the working tree on `feat/DB`, including its existing uncommitted changes, against **docs/project-requirements.xlsx**: 128 functional requirements, the Non-functional Requirements rubric, the curriculum and Evaluation DB sheets. This is an audit, not a fix PR. No application fixes or changes to the persistent evaluation records were made. Test mutations used disposable local replica sets. No real email, Stripe or Google calls were made.

**Do not treat this report as a complete acceptance pass.** Every functional requirement is accounted for below, but individual cases range from executed workflows to source review. Browser page loading is not proof that every control, boundary, race or integration works. Unverified acceptance criteria remain open.

## Evidence and scope

- Frontend production build passed. Its main JavaScript chunk is 712.48 kB (194.43 kB gzip); the build emits a size warning. This is a performance review item, not a measured response-time failure.
- Existing isolated backend regression: **75 passed, zero failed**. Covers eligibility, request workflow, course removal and financial reversals, including concurrent refunds, rollback, stale versions and ownership.
- Helper/routing suites: **14 passed, zero failed**. SMTP protocol behavior uses a local test transport; it does not prove real inbox delivery.
- Compact evaluation check: **23 HTTP checks passed**, plus fixture integrity checks. Includes draft/review/process, decisions, plan/exit resubmission, swaps and wallet payments.
- Sprint 2 disposable smoke suite: **43 HTTP checks passed**, plus reminder deduplication, pagination and financial-fixture assertions.
- Additional adversarial probe set: **379 observations**, covering role-specific GET endpoints, malformed queries, unauthenticated/student access, private drafts and the targeted reproductions below. The generic GET sweep returned no 5xx; it is not 379 requirements passed. Some query parameters are intentionally ignored by endpoints that do not support them.
- Additional CRUD/input tests cover authentication failures, logout revocation, course create/read/update/delete/duplicate refusal, term creation/date-order refusal, malformed IDs, invalid CSV atomicity and account status changes. Detailed evidence is in the local artifacts below.
- Existing multi-role browser regression stopped at an outdated dashboard selector. Node reports 74 passed and two failed, but the failures are the one browser subtest and its parent, not two product defects. It expected `.extra-hours-work-row strong`; the current dashboard visibly contained two pending extra-hours requests. Its later interaction assertions were **not executed**.
- An independent headless browser sweep exercised role pages. Final route/layout results are recorded in the browser appendix. OAuth configuration alerts are expected in these deliberately offline fixtures.
- Initial scratch probes used three nonexistent UI paths and an incorrect account-status endpoint. Those harness mistakes are excluded from product findings; corrected paths were used in the follow-up. An initial lecture-count probe selected the wrong term; the corrected QA-term reproduction below is the evidence used.

The test counts overlap in implementation and scenarios. Do not add them together to calculate requirement coverage or marks.

## Ownership conventions

Current Sprint 2 owners come from `docs/team-ownership.md`. **Member 1 took over Member 6's requirements**; findings in that area should go to Member 1, with the original Member 6 allocation noted. Current Sprint 1 member numbers are not documented; this report says “Sprint 1 owner unassigned” rather than inventing a number. Shared model defects need coordination across the listed members, not duplicate independent fixes.

## Confirmed findings

### D01 — High: installment settlement is a dead end

**Req 92: Member 8. Integration: Req 90, Member 1 (original Member 6); receipt/history consequences: Member 9.**

Selecting Next University Installment moves a request to `awaiting_deferred_confirmation`. There is no HTTP handler or UI action that performs the promised confirmation, creates the installment charge and activates the hours. `buildExtraHoursFinancialRecord` only constructs a model; it does not write or settle it. Seeded deferred records bypass this missing user journey.

Reproduce: approve Maya's pending request as Mina, sign in as Maya, choose Next University Installment and confirm the choice. The separate confirmation required by the page cannot be completed. A route inventory confirms there is no deferred-confirmation writer. The existing regression explicitly asserts that choice creates no charge; that test passing is not Req 92 passing.

Expected: a reachable confirmation action atomically creates the linked outstanding installment charge and activates approved courses/hours without wallet/gateway charging. Actual: the request waits indefinitely. Evidence: `server/src/services/extraHoursSettlement.js:6`, `server/src/routes/extraHours.routes.js`, `client/src/pages/extraHours/ExtraHoursRequestDetail.jsx:97`.

### D02 — High: courses needing multiple weekly sessions can be under-scheduled

**Primary: Member 3 (76–78), Member 1 (79). Shared Sprint 1 schedule/offering owners (22, 28–31); processing Member 8 (81), calendar Member 10 (116) consume the incomplete timetable.**

The curriculum's first note explicitly says four lecture hours mean two lectures, and four tutorial hours mean two tutorials (MATH 103 example). Each schedule entry stores only one `lectureSlot`, one `tutorialSlot` and one `labSlot`. Validation tests whether each required type has one slot, not the required number of sessions or total scheduled hours.

Reproduction in the disposable QA fixture: Karim's complete QA 101 draft initially has zero blocking issues. Increase the catalogue course's lecture hours from two to four, leaving its single lecture assignment unchanged. Validation still returns **zero blocking issues**, with total course hours increasing from six to eight. There is no way to assign a second lecture day to the same entry.

Expected: required weekly sessions are represented and validated before review/processing. Evidence: `server/src/models/ScheduleGroup.js:18`, `server/src/services/draftValidation.js:169`. This is a shared data-model limitation, not merely a calendar display issue.

### D03 — High: graduation plans ignore offering publication

**Members 8 (103) and 10 (104, 107, 113); shared contract with Sprint 1 Req 27.**

Req 27 explicitly limits graduation planning to published offerings. Plan entry construction and final assessment use catalogue seasons and term records without checking the course's published offering in that term.

Reproduction: on the disposable dataset, return Seif's complete plan to draft and set the offerings in its planning terms to unpublished (14 offerings changed). Submit it as Salma with the current version. **HTTP 200**, status `submitted`, with no submission issues. Its QA 102/103 entries remain accepted as valid placements. Database writes here establish the adverse test precondition; they are not a claim that the administrator UI permits every unpublish operation.

Expected: unpublished/missing offerings cannot be selected or accepted as valid plan placements. Evidence: `server/src/services/graduationPlanning.js:152` and `:242`; `server/src/controllers/graduationPlans.controller.js` submission path. Acceptance uses the same assessment, so the validation gap affects that boundary too; acceptance after this specific mutation was source-reviewed, not separately executed.

### D04 — High: bachelor eligibility excludes required German courses

**Member 2 — Req 59; downstream Req 60.**

The workbook says all semester 1–6 courses must be complete, allowing only one or two failed courses if English/RPW is complete. The implementation explicitly excludes German courses from the semester 1–6 completeness check.

Reproduction: remove DE 101/202/303/404 outcomes from Yassin's disposable transcripts and evaluate eligibility. Result: `eligible: true`, zero missing semester 1–6 courses, and the summary claims all relevant courses are passed. This is an observable mismatch with the supplied workbook. If the university has approved a German exception, document that exception; it is absent from this requirement text.

Evidence: `server/src/services/bachelorProject.js:105` and `:149`.

### D05 — High: retrying semester standing invents a second semester

**Member 4 — Req 118; affects academic profile/allowance consumers.**

Reproduction: send the same `PUT /api/students/:id/semester-standing` body `{ "gpa": 4 }` twice for Farah. Both return 200. Semester advances **5 → 6 → 7**, consecutive probation goes **0 → 1 → 2**, and the second call creates the two-semester warning. No academic-term identity or expected record version distinguishes a new official semester from a repeated submission.

Expected: a retry of the same semester result must not advance progression or manufacture a second consecutive probation outcome. Evidence: `server/src/controllers/students.controller.js:389`. This is not a request to prevent legitimate results for two distinct semesters; the endpoint currently cannot identify that distinction.

**Fixed, 27 November 2026 (later):** `GET /students/:id` now returns the Student document's `updatedAt`; `PUT /:id/semester-standing` requires it back as `expectedUpdatedAt` and writes with an atomic `findOneAndUpdate({ _id, updatedAt: expectedUpdatedAt }, ...)` instead of `save()`, so a repeat with the same (now-stale) version is refused with 409 instead of reapplied. Verified 23/23 on a throwaway replica set, including the exact Farah reproduction (5→7, 0→2 no longer happens; a genuine next semester still succeeds) and the existing Req 118 suite's full scenario set unchanged. See `docs/verification.md`'s "Req 118 fix" entry. D06 below (the boolean-GPA input) is a separate defect in the same endpoint and is still open.

### D06 — Medium: boolean input changes GPA and advances semester

**Member 4 — Req 118 entry workflow; shared profile validation.**

Reproduction: send `{ "gpa": true }` to the semester-standing endpoint. **HTTP 200**, GPA becomes **1.00**, and the semester increments. `Number(true)` passes the range check. Expected: reject non-numeric boolean input without mutation. Evidence: `server/src/controllers/students.controller.js:374`.

**Fixed, 27 November 2026 (later):** the gpa must now already be a JS `number` before any coercion or range check; a boolean, string, `null`, array or object is rejected with 400 and nothing is mutated. Verified with dedicated tests in `server/test/req118-semester-standing-d05.test.mjs` (`{ gpa: true }`, `{ gpa: [4] }`, `{ gpa: { value: 4 } }`, `{ gpa: null }`, each refused with the record unchanged). See `docs/verification.md`'s "Req 118 fixes" entry.

### D07 — Medium: older notifications cannot be retrieved

**Sprint 1 Req 5 owner unassigned; Member 5 owns the related Req 117 notification experience.**

Reproduction: create 105 already-read notifications for Nora Normal in the disposable database. GET with `limit=100&page=1` and `limit=100&page=2` returns the **same 100 records**. Five older notifications cannot be reached through the list. The UI requests 100 and provides no older-page control; unread filtering does not recover older read history.

Expected: a supported route through the complete notification history. Evidence: `server/src/controllers/notifications.controller.js:5–35`, `client/src/pages/NotificationsPage.jsx`. This is history truncation, not data deletion.

### D08 — Medium: malformed term IDs produce server errors

**Sprint 1 Req 17 owner unassigned; shared UX “Design for errors”.**

Reproduction as Nadia: `PUT /api/terms/not-an-id` with `{ "season": "Spring" }`. Actual: **500**, exposing the Mongoose ObjectId cast message. Other resource detail endpoints in the same test correctly return 404. Expected: a client-safe 400/404 and no database mutation. Evidence: `server/src/controllers/terms.controller.js:110`, `server/src/middleware/errorHandler.js`.

### D09 — Medium, source-confirmed: schedule CSV exports do not neutralize formulas

**Member 4 — Req 126.**

Reopening reason and actor text are exported using CSV quoting only. A reason beginning `=1+1` is emitted as a quoted formula cell, which spreadsheet applications may interpret rather than display as literal text. Quote escaping alone does not neutralize formulas. Evidence: `client/src/pages/scheduleActivity/scheduleActivityExport.js:20`. Export code inspected; opening the generated CSV in Excel was not executed. Classify as an export-safety defect with a client-dependent manifestation, not a demonstrated Excel execution.

## Observations requiring a decision or further proof

These are **not counted as confirmed workbook failures**:

- **Inactive requester still participates in a swap:** deactivate the owner of the open evaluation swap, then list/complete it as the matching active student. It remains visible and completion returns 200. Members 4/5 (37/36), shared Req 10. Req 10 explicitly blocks login but does not explicitly say that existing requests are cancelled; agree whether inactive schedules may be changed before labelling this a requirement failure.
- **Exit-exam eligibility trusts the explanation:** creation/approval check the single failed-course condition and reason text; they do not independently prove that no next-term placement exists. Members 8/10 (108/109), `graduationPlanning.js:211`, `exitExamRequests.controller.js`. A human coordinator may be intended to judge the explanation. A false explanation plus a clearly available placement needs a separate acceptance decision.
- **Reminder mail retry:** notification deduplication is claimed before mail delivery. If SMTP fails after the claim, another scan sees the same notification key and skips delivery. Member 5 (121), `utils/notifyUser.js`. Source-reviewed retry gap; no live SMTP outage/recovery reproduction was performed.
- **Legacy override flow remains alongside slot changes:** My schedule still offers “Override requests → New request” for advising students, separately from Req 40. The old submission stores no assigned slot, while its old approval handler expects one. Members 7/8 and shared UI need to establish whether that older flow is supported or should be retired. Not treated as a proven regression of the new slot-change endpoints.
- **Test maintenance:** the old browser suite's dashboard selector no longer matches the redesign. Its failure prevents subsequent interaction assertions from giving useful evidence. Shared QA responsibility; no current member assignment documented.

## Integration and evaluation-readiness gaps

- **Real SMTP remains deliberately deferred/unconfigured.** Req 2's actual OTP delivery, 13, 118 and the real-email portion of notifications/reminders cannot receive an end-to-end pass. Members 4/5 and the Sprint 1 authentication/advisor owners depend on environment configuration. Local capture/protocol tests are not real mailbox delivery. This is not newly blamed on those members as missing implementation.
- **Stripe:** wallet success/refusal and reversal paths are exercised; live checkout, decline, successful return and transaction-reference verification were not run in this audit. Members 9 and 1 (original 6): 90/91/93/94 and payment notifications. Stripe test mode satisfies the workbook's sandbox intent; do not reintroduce the removed local fake gateway.
- **Google:** recurrence construction and OAuth/sync implementation were reviewed; actual consent, recurring events, duplicate prevention and disconnect were not tested against Google in this audit. Member 10, Req 116. Provider-disabled browser alerts were expected test setup, not UI failures.
- **Curriculum correction to the earlier audit:** the workbook does include the authoritative curriculum. All **65 explicit course codes across 66 rows** are present in the catalogue, with matching normalized hour fields and prerequisite lists. Duplicate DMET 502 rows are accounted for. Elective placeholders without concrete codes cannot be compared as named courses; the seed supplies ten catalogue electives. Catalogue completeness does not solve D02's session representation problem.
- **Evaluation data:** roster stays 15 advising, 10 normal, five advisors, coordinator and administrator. Some approval/rejection cases must be reused sequentially. Five financial histories on one confirmation day and one student's multi-date activity history are limited demonstrations of date/advisor filtering and financial pagination. These are fixture limitations, not evidence the filters themselves fail.

## Requirement-by-requirement ledger

“Partial” means some runtime/source evidence exists and no listed finding proves failure, **not** that all acceptance criteria pass. “Review” means implementation/source or page presence was checked, but the end-to-end action remains unverified. “Blocked” refers to missing live integration evidence. A finding ID overrides a partial pass for the affected criterion. Main source families and executed suites are recorded to make follow-up reproducible.

| Req | Sprint | Responsible member | Audit status | Evidence / remaining work |
| --- | --- | --- | --- | --- |
| 1 | 1 | Sprint 1 owner unassigned | Partial | Wrong password 401; inactive 403; object input 400; valid fixture logins. Source: auth.controller.js / notifications.controller.js. |
| 2 | 1 | Sprint 1 owner unassigned | Blocked ? real email | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: auth.controller.js / notifications.controller.js. |
| 3 | 1 | Sprint 1 owner unassigned | Partial | Logout 200; old token 401. Source: auth.controller.js / notifications.controller.js. |
| 4 | 1 | Sprint 1 owner unassigned | Partial | Five-role /auth/me and profile page loads. Source: auth.controller.js / notifications.controller.js. |
| 5 | 1 | Sprint 1 owner unassigned | Finding D07 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: auth.controller.js / notifications.controller.js. |
| 6 | 1 | Sprint 1 owner unassigned | Partial | Staff list/read queries and page loads. Source: students/advisors/users controllers. |
| 7 | 1 | Sprint 1 owner unassigned | Partial | List query smoke; exact matching boundaries not exhaustively asserted. Source: students/advisors/users controllers. |
| 8 | 1 | Sprint 1 owner unassigned | Partial | Malformed filter/query probes; combined business-filter correctness remains partial. Source: students/advisors/users controllers. |
| 9 | 1 | Sprint 1 owner unassigned | Partial | Student workspaces load. Source: students/advisors/users controllers. |
| 10 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: students/advisors/users controllers. |
| 11 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: students/advisors/users controllers. |
| 12 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: students/advisors/users controllers. |
| 13 | 1 | Sprint 1 owner unassigned | Blocked ? real email | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: students/advisors/users controllers. |
| 14 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: students/advisors/users controllers. |
| 15 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: students/advisors/users controllers. |
| 16 | 1 | Sprint 1 owner unassigned | Partial | Term creation 201; invalid date order refused. Source: terms.controller.js. |
| 17 | 1 | Sprint 1 owner unassigned | Finding D08 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: terms.controller.js. |
| 18 | 1 | Sprint 1 owner unassigned | Partial | Create catalogue course 201; duplicate 409. Source: courses.controller.js / courseCsvImport.js. |
| 19 | 1 | Sprint 1 owner unassigned | Partial | Catalogue list/detail. Source: courses.controller.js / courseCsvImport.js. |
| 20 | 1 | Sprint 1 owner unassigned | Partial | Course update/readback. Source: courses.controller.js / courseCsvImport.js. |
| 21 | 1 | Sprint 1 owner unassigned | Partial | Unused audit course deletion. Source: courses.controller.js / courseCsvImport.js. |
| 22 | 1 | Sprint 1 owner unassigned | Finding D02 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: offerings.controller.js. |
| 23 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: offerings.controller.js. |
| 24 | 2 | Member 1 | Partial | Copy implementation/page reviewed; copy mutation not executed. Source: offerings.controller.js. |
| 25 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: offerings.controller.js. |
| 26 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: offerings.controller.js. |
| 27 | 1 | Sprint 1 owner unassigned | Finding D03 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: offerings.controller.js. |
| 28 | 1 | Sprint 1 owner unassigned | Finding D02 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: scheduleGroups/schedules controllers. |
| 29 | 1 | Sprint 1 owner unassigned | Finding D02 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: scheduleGroups/schedules controllers. |
| 30 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: scheduleGroups/schedules controllers. |
| 31 | 1 | Sprint 1 owner unassigned | Finding D02 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: scheduleGroups/schedules controllers. |
| 32 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: scheduleGroups/schedules controllers. |
| 33 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: scheduleGroups/schedules controllers. |
| 34 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: scheduleGroups/schedules controllers. |
| 35 | 2 | Member 4 | Partial | Submit/withdraw API journey. Source: swapRequests.controller.js. |
| 36 | 2 | Member 5 | Partial | Eligible list, anonymous response inspected; inactive-owner observation. Source: swapRequests.controller.js. |
| 37 | 2 | Member 4 | Partial | Swap completion; second completion refused; inactive-owner observation. Source: swapRequests.controller.js. |
| 38 | 2 | Member 1 | Partial | Own request history endpoint. Source: swapRequests.controller.js. |
| 39 | 2 | Member 7 | Partial | Open request withdrawal. Source: swapRequests.controller.js. |
| 40 | 2 | Member 8 | Partial | Ready student creates lecture/tutorial/lab requests. Source: overrides.controller.js. |
| 41 | 2 | Member 7 | Partial | Student history endpoint/page. Source: overrides.controller.js. |
| 42 | 2 | Member 7 | Partial | Withdrawal and status refusal paths in smoke workflow. Source: overrides.controller.js. |
| 43 | 2 | Member 7 | Partial | Advisor/coordinator list. Source: overrides.controller.js. |
| 44 | 2 | Member 7 | Partial | List malformed/literal search smoke. Source: overrides.controller.js. |
| 45 | 2 | Member 7 | Partial | List filter/input smoke. Source: overrides.controller.js. |
| 46 | 2 | Member 7 | Partial | List/details implementation and page routes; exact selection flow partial. Source: overrides.controller.js. |
| 47 | 2 | Member 7 | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: overrides.controller.js. |
| 48 | 2 | Member 7 | Partial | Approve/reject request; schedule replacement through compact check. Source: overrides.controller.js. |
| 49 | 1 | Sprint 1 owner unassigned | Partial | Processed-only PDF guard source reviewed; PDF opening/print not executed. Source: scheduleGroups/schedules controllers. |
| 50 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: advisingStudents.controller.js. |
| 51 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: advisingStudents.controller.js. |
| 52 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: advisingStudents.controller.js. |
| 53 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: advisingStudents.controller.js. |
| 54 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: academicHistory service/controller. |
| 55 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: academicHistory service/controller. |
| 56 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: academicHistory service/controller. |
| 57 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: schedulingPreferences controller. |
| 58 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: schedulingPreferences controller. |
| 59 | 2 | Member 2 | Finding D04 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: advisingAllowance / bachelorProject.js. |
| 60 | 2 | Member 2 | Finding D04 dependency | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: advisingAllowance / bachelorProject.js. |
| 61 | 1 | Sprint 1 owner unassigned | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: mandatoryCourses / mandatoryRemovals services. |
| 62 | 2 | Member 8 | Partial | Clean student draft creation through API. Source: mandatoryCourses / mandatoryRemovals services. |
| 63 | 2 | Member 2 | Partial | Mandatory selection and removal refusal in draft tests. Source: mandatoryCourses / mandatoryRemovals services. |
| 64 | 2 | Member 2 | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: mandatoryCourses / mandatoryRemovals services. |
| 65 | 2 | Member 2 | Partial | Removal list endpoint/page. Source: mandatoryCourses / mandatoryRemovals services. |
| 66 | 2 | Member 2 | Partial | Removal list/query smoke. Source: mandatoryCourses / mandatoryRemovals services. |
| 67 | 2 | Member 2 | Partial | Removal list/query smoke. Source: mandatoryCourses / mandatoryRemovals services. |
| 68 | 2 | Member 2 | Partial | Removal detail route reviewed. Source: mandatoryCourses / mandatoryRemovals services. |
| 69 | 2 | Member 8 | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: mandatoryCourses / mandatoryRemovals services. |
| 70 | 2 | Member 8 | Partial | Eligibility rules/lookup tests; page load. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 71 | 2 | Member 8 | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 72 | 2 | Member 6 (now Member 1) | Partial | Mandatory/assigned course refusal; deletion stale-version/ownership regression. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 73 | 2 | Member 8 | Partial | Allowance/selected totals in draft tests. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 74 | 2 | Member 1 | Partial | Save/reservation sequencing and failure-preservation helper tests. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 75 | 2 | Member 3 | Partial | Session selection source and draft UI load. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 76 | 2 | Member 3 | Finding D02 | Atomic assignment source reviewed; multiple-session gap reproduced. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 77 | 2 | Member 3 | Finding D02 | Replacement via slot approval/assignment source; multi-session gap. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 78 | 2 | Member 3 | Finding D02 model limitation | Slot release implementation reviewed; multi-session gap. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 79 | 2 | Member 8 | Finding D02 | Zero-blocker validation incorrectly accepts under-scheduled hours. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 80 | 2 | Member 3 | Finding D02 dependency | Valid ready transition in compact API check. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 81 | 2 | Member 8 | Finding D02 dependency | Valid process transition, activity and notification. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 82 | 2 | Member 5 | Partial | Reopen validation source; reversal ready/processed protections. Source: advisingSchedules/advisingReview / sessionAssignment. |
| 83 | 2 | Member 9 | Partial | Eligibility price/caps/probation/ownership/stale preview tests. Source: extraHours services/controllers; wallet controller. |
| 84 | 2 | Member 5 | Partial | List/detail HTTP and role tests. Source: extraHours services/controllers; wallet controller. |
| 85 | 2 | Member 6 (now Member 1) | Partial | Literal search and pagination tests. Source: extraHours services/controllers; wallet controller. |
| 86 | 2 | Member 9 | Partial | Status/settlement/advisor filter tests. Source: extraHours services/controllers; wallet controller. |
| 87 | 2 | Member 6 (now Member 1) | Partial | Approve/reject/retry/stale decision tests. Source: extraHours services/controllers; wallet controller. |
| 88 | 2 | Member 9 | Partial | Approved own request reads and pricing. Source: extraHours services/controllers; wallet controller. |
| 89 | 1 | Sprint 1 owner unassigned | Partial | Wallet payment/refund ledger regression; wallet page load. Source: extraHours services/controllers; wallet controller. |
| 90 | 2 | Member 9 | Finding D01 dependency | Choice/replay/concurrent choice tests; missing downstream installment confirmation. Source: extraHours services/controllers; wallet controller. |
| 91 | 2 | Member 9 | Partial | Sufficient/short wallet checks; live gateway unverified. Source: extraHours services/controllers; wallet controller. |
| 92 | 2 | Member 8 | Finding D01 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: extraHours services/controllers; wallet controller. |
| 93 | 2 | Member 9 | Partial | Stripe provider-only helper checks; live retry unverified. Source: extraHours services/controllers; wallet controller. |
| 94 | 2 | Member 9 | Partial | Document fields/receipt source; live PDF visual inspection remains open. Source: extraHours services/controllers; wallet controller. |
| 95 | 2 | Member 5 | Partial | History lifecycle checks; no live deferral journey. Source: extraHours services/controllers; wallet controller. |
| 96 | 2 | Member 6 (now Member 1) | Partial | Creator-only withdrawal and terminal refusal. Source: extraHours services/controllers; wallet controller. |
| 97 | 2 | Member 9 | Partial | Owned financial histories and pagination checks. Source: extraHours services/controllers; wallet controller. |
| 98 | 2 | Member 9 | Partial | Staff financial list and role checks. Source: extraHours services/controllers; wallet controller. |
| 99 | 2 | Member 9 | Partial | Literal search/financial filters tests. Source: extraHours services/controllers; wallet controller. |
| 100 | 2 | Member 9 | Partial | Cairo date/DST/status/option/pagination tests. Source: extraHours services/controllers; wallet controller. |
| 101 | 2 | Member 9 | Partial | Staff detail and ownership/role checks. Source: extraHours services/controllers; wallet controller. |
| 102 | 2 | Member 10 | Partial | Concurrent refund, rollback, ledger cancellation and double-refund refusal. Source: extraHours services/controllers; wallet controller. |
| 103 | 2 | Member 8 | Finding D03 | Plan construction source plus published-offering reproduction. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 104 | 2 | Member 10 | Finding D03 validation | Draft edit UI/source; publication gap. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 105 | 2 | Member 10 | Review ? action unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 106 | 2 | Member 10 | Partial | Other advisor/coordinator/student private-plan access denied. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 107 | 2 | Member 10 | Finding D03 | Submission/resubmission APIs; publication gap. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 108 | 2 | Member 8 | Partial | Exit submission/retry API; no-placement proof remains review item. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 109 | 2 | Member 10 | Partial | Reject/readback/resubmit/approve API. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 110 | 2 | Member 10 | Partial | Advisor/coordinator lists. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 111 | 2 | Member 10 | Partial | List query guards/source; exact positive multi-advisor filter dataset limited. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 112 | 2 | Member 10 | Partial | List search/query guards/source. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 113 | 2 | Member 10 | Finding D03 validation | Return/resubmit/accept compact APIs; publication gap. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 114 | 2 | Member 10 | Partial | Student accepted-plan endpoint. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 115 | 2 | Member 8 | Partial | Student exit history plus rejected advisor details regression. Source: graduationPlanning / graduationPlans / exitExamRequests. |
| 116 | 2 | Member 10 | Finding D02 dependency; Google unverified | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: calendar.controller / calendarSync / googleCalendar. |
| 117 | 2 | Member 5 | Finding D07 history dependency; SMTP unverified; `deferred` waits on Req 92 | Source/page review only; execute the complete workbook action, invalid inputs and ownership boundaries before acceptance. Source: notifyUser / notifications / deadline reminders. **Follow-up, later on 27 Nov:** every event is now executed through HTTP, with exact-recipient and leak assertions (`server/test/req117-120-123.test.mjs`, 35/35; see verification.md). The only event without a production writer is `deferred` (Member 8, Req 92). |
| 118 | 2 | Member 4 | Finding D05, D06 (both fixed 27 Nov, later) | Duplicate and boolean GPA defects reproduced. Source: notifyUser / notifications / deadline reminders. |
| 119 | 2 | Member 4 | Partial | Submission/withdrawal notification assertions in smoke/compact suites. Source: notifyUser / notifications / deadline reminders. |
| 120 | 2 | Member 5 | Partial | Pending work/notification source and emitted fixture decisions; all types not individually asserted. Source: notifyUser / notifications / deadline reminders. **Follow-up, later on 27 Nov:** each type is now individually asserted (extra hours, graduation plan, exit exam, mandatory removal; active Coordinators only), 35/35 in `server/test/req117-120-123.test.mjs`. Financial-reversal requests were ruled not applicable (direct staff action; architecture.md). |
| 121 | 2 | Member 5 | Partial | Scheduled reminder deduplication assertions; real SMTP unverified. Source: notifyUser / notifications / deadline reminders. |
| 122 | 2 | Member 4 | Partial | Pending dashboard API and browser load. Source: pendingWork / scheduleActivity. |
| 123 | 2 | Member 5 | Partial | Processing/reopening audit data and scoped/global list. Source: pendingWork / scheduleActivity. **Follow-up, later on 27 Nov:** the real process and reopen endpoints wrote entries with every field and the correct versions. Refused actions wrote none. Both readers, the action filter and the student-ID search were checked, and other roles got 403. 35/35 in `server/test/req117-120-123.test.mjs`. |
| 124 | 2 | Member 4 | Partial | History queries and source; timezone boundary test not newly executed. Source: pendingWork / scheduleActivity. |
| 125 | 2 | Member 4 | Partial | History search/input probes. Source: pendingWork / scheduleActivity. |
| 126 | 2 | Member 4 | Finding D09 | Export source; formula neutralization absent. Source: pendingWork / scheduleActivity. |
| 127 | 2 | Member 9 | Partial | Financial export endpoint; CSV external viewing not executed. Source: extraHours services/controllers; wallet controller. |
| 128 | 1 | Sprint 1 owner unassigned | Partial | Malformed CSV rejected without catalogue writes; successful full CSV upsert not newly exercised. Source: courses.controller.js / courseCsvImport.js. |
