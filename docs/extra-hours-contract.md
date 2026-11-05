# Extra-hours integration contract — Member 6

## Current state (2026-11-06)

Member 1 took over Member 6's requirements on `feat/member-6-extra-hours`. Where this document's numbered sections disagree with the list below, the list and [architecture.md](architecture.md) are current; the sections are kept as Member 6's design history.

- **Req 72:** removing a course is part of the draft editor's save (`PUT /api/advising-schedules/:scheduleId`). A mandatory course can't be removed. The `DELETE /api/schedules/advising/...` route in section 11 no longer exists.
- **A draft's courses** are `selectedCourses` plus any course in `entries`, not `entries` alone. Every draft write increments `__v`. This replaces the D10 handling.
- **Access:** any advisor in the advising system may preview, submit and read requests for any active advising student. Only the submitting advisor may withdraw. Approval no longer depends on the student's current advisor. This replaces D7 and the "assigned advisor" rows in section 13.
- **Requested courses** follow the Req 70 rule, or are repeated courses (latest attempt failed or unattended). The exact-semester `eligibleGroups` check is gone.
- **Messages and notifications** name the student, term and courses, never database IDs or field names.
- **Screens** live in `client/src/pages/extraHours/`. The coordinator's requests page accepts `sort=waiting` (pending first). Dashboards load once, with no refresh button or polling.
- **Not merged:** the dark theme (sections 14 and 17), the `/design/` and `server/test/` ignore rules, and the branch notes in CLAUDE.md.
- **Tests:** the `server/test/` suites named in sections 12-17 were never committed, so they can't be rerun from the repository, and their `npm run test:...` scripts were removed from `server/package.json`. Current evidence is in [verification.md](verification.md).

Date: 2026-11-02. Status: Phases 1–3 implemented and tested, including browser verification of Phase 3. Real graduation assessment and settlement/payment/activation remain pending. See sections 11–13 for implemented interfaces.

The user approved preparing this contract, then explicitly directed Member 6 to implement first without waiting for teammate confirmation. No teammate acceptance is claimed and no messages have been sent. Rules labelled **Requirement** come from `project-requirements.xlsx`, sheet `Functional Requirements`. Rules labelled **Proposal** remain design candidates; Member 6 may choose and document implementation decisions within the authorized phase. Teammate review is a later integration activity, not an approval gate.

This document takes precedence over conflicting design proposals in CLAUDE.md section 20. The requirements spreadsheet remains authoritative. Sections 11–13 distinguish implemented interfaces from the remaining proposals below. Later implementation sections supersede earlier planning snapshots in this file.

UI/UX update: CLAUDE.md section 24 and section 14 below supersede older permanent-page form/detail UI descriptions. Request, calculation, authorization and financial business rules are unchanged.

## 1. Ownership and scope

Sprint 2 ownership follows CLAUDE.md section 19. `team-distribution.md` describes the older Sprint 1 split and must not be used to assign Sprint 2 work.

| Owner | Requirements / responsibility | Integration boundary |
|---|---|---|
| Member 6 | 72, 83, 85, 87, 90, 96, 97, 100, 102 | Draft course removal, submission/search/decision/withdrawal, settlement choice, own history, financial filters, reversal |
| Member 2 | 59, 60, 63–68 | Standard allowance and mandatory-course selection/removal request data |
| Member 8 | 69–71, 73, 81, 92 and other assigned work | Approved mandatory removal, eligibility, schedule processing, installment confirmation and deferred activation |
| Member 5 | 84, 95 and notifications/history work | Shared coordinator request list/details and request decision/status history |
| Member 9 | 86, 88, 91, 93, 94, 98, 99, 101, 127 | Request filters, student approved-request details, payment/retry, receipts, financial list/search/details |
| Members 1 and 3 | Draft validation and slot management | Schedule edit rules, slot reservations and capacity |
| Member 10 | Graduation plans | Evidence for graduation within one year, together with academic eligibility owners |

**Proposal:** Member 6 maintains the shared request/financial schemas and lifecycle service; Members 5, 8 and 9 extend their agreed queries and call the shared lifecycle service. Do not create separate competing models or duplicate mutation logic.

## 2. Existing code and constraints

- `User.js`: Student has `studentId` (human identifier), `advisor`, `currentSemester`, `gpa`, `academicStanding`, and EGP `walletBalance`. Role checks use `permissionRole`, including `advising_student`. Reuse `deriveAcademicStanding` and `PROBATION_GPA_THRESHOLD` rather than duplicating the threshold.
- `middleware/auth.js`: `authenticate`, `requireRole`, and `requireAdvisorInSystem` exist. These do not themselves enforce student ownership.
- `StudentSchedule.js`: one schedule per `{ student, academicTerm }`; states are `draft`, `ready_for_student_review`, `processed`. There is no extra-hours allowance or activation provenance field.
- `ScheduleGroup.js`: shared entries contain `offering`, `lectureSlot`, `tutorialSlot`, `labSlot`, and require at least one slot. They reference offerings and embedded slot IDs, not Course IDs. Do not add slotless entries or change this shared schema without the schedule owners' agreement.
- `academicHistory.js`: `buildAcademicHistory(student, { includeMandatoryCandidates: true })` returns latest failed/unattended candidates. Approved mandatory-removal decisions are not integrated here yet. It is not a complete authority for requirement 72 by itself.
- `WalletTransaction.js`: refunds require `student`, `type: refund_credit`, positive `amount`, `relatedEntityType`, **`relatedEntityId`**, and `balanceAfter`. Preserve the existing EGP representation and cents rounding at wallet boundaries.
- `notifyUser.js`: call after commit; delivery failures are logged, not thrown. The helper currently accepts `{ type, title, message, sender }`; it does not persist related-resource arguments even though Notification supports those fields.
- Phase 2 now defines ExtraHoursRequest and its read-only calculator (section 12). ExtraHoursFinancialRecord, installment model, and settlement/activation lifecycle services remain unimplemented.
- CLAUDE.md section 18 records an earlier standalone MongoDB transaction limitation. Current database topology has not been checked in Phase 0. Verify transaction support before financial mutation work; never silently fall back to partially committed writes.

## 3. Requirements that every owner must preserve

1. **Requirement 59:** standard allowances: semesters 3–4 = 34, 5–6 = 30, 7 = 28, 8 onward = 24. Probation is GPA >= 3.70; reduced allowance is `Math.ceil(baseAllowance * 0.75)` and no increase is allowed. Semesters 1–2 are not specified here: return an explicit unsupported case until the academic owner resolves them.
2. **Requirement 83:** no extra hours for probation; total <= 34; at most +3 above standard allowance unless graduating within one year. Repeated hours cost EGP 1,000; new hours cost EGP 800. Server calculates eligibility and prices.
3. **Requirement 87:** approval confirms eligibility and itemized cost, requires a response note, and does not activate hours/courses.
4. **Requirements 90–92:** remain Awaiting Payment Choice until a choice is confirmed. Pay Now requires successful payment before activation. Installment confirmation creates an outstanding charge linked to the next installment and immediately activates hours/courses, without wallet/gateway charging.
5. **Requirement 96:** withdrawal is allowed only before decision, while pending; approved/rejected/paid/deferred requests cannot be withdrawn.
6. **Requirement 102:** an eligible cancelled request's paid charge is refunded to the wallet once; an unpaid deferred charge is removed from the installment with no wallet credit. Revoke related hours and unapplied schedule additions and retain reversal history.

## 4. Decisions requiring explicit agreement

| ID | Question | Proposal / handling until agreed | Owners |
|---|---|---|---|
| D1 | What hours are charged when a whole course crosses the standard allowance? | Implemented in section 12: full course hours contribute to projected load; explicit positive per-course requestedExtraHours are charged. Their sum must exactly equal the additional overflow beyond existing usable allowance. | 6; later consumers follow the interface |
| D2 | Can several requests coexist in a term? | Implemented in section 12: one unresolved request per student/term, enforced by a partial unique index. Paid/deferred hours count cumulatively. | 6; 8/9 maintain settlement states atomically |
| D3 | How is graduation within one year proven? | Integration point implemented; actual assessment remains pending. Default unverified evidence permits only the normal cumulative +3 limit. Larger requests receive an explicit verification error; semester alone never grants the exception. | 10/academic owners supply assessment; 6 consumes it |
| D4 | Which installment is next? | A durable installment identity with student, due date and reference; deferral links to it. No free-text placeholder presented as a real installment. Missing installment prevents confirmation without partial activation. Exact model is open. | 8, 9, 6 |
| D5 | When is a request eligible for cancellation? | Define actor, trigger and persisted cancellation authorization/reason before reversal. Paid/deferred status alone does not prove eligibility. Define treatment when some/all courses are processed. | 6, 8, 9, schedule owners |
| D6 | Can the student change settlement choice? | Initially no switching after confirmation; identical retries return the existing result. A later switching policy must prove there is no in-flight payment/deferral. | 6, 8, 9 |
| D7 | Who may withdraw after advisor reassignment? | Implemented: only the requesting advisor while still assigned and in the advising system. The new advisor may read prior requests but cannot withdraw another advisor's request. Coordinator can reject a stale request. | 6; later consumers follow the interface |
| D8 | What happens when eligibility/pricing changes before approval? | Implemented: recalculate and compare a stable fingerprint of items/price/GPA/allowances/draft version. Changed facts => 409, requiring rejection/withdrawal and fresh submission; newly ineligible requests return their eligibility error. Original snapshots remain unchanged. | 6; later consumers follow the interface |
| D9 | How are mandatory status and repeat pricing derived? | Share canonical course identity and transcript semantics. Current mandatory status accounts for later passes and approved removals. Separately agree repeated-price classification, including prior passed repeats; do not infer it from mandatory status. | 2, 8, 9, 6 |
| D10 | Do draft entries reserve seats? | Use the slot owners' reservation policy; remove/release only seats actually reserved. Define course additions before slot assignment without invalid shared entries. | 1, 3, 8, 6 |

These are documented design items, not teammate approval gates. For Phase 1, D9's mandatory authority and D10's removal behavior are decided in section 11. Pricing and financial decisions remain for their implementation phases.

## 5. Proposed shared service interfaces

This table is the original proposed interface map; section 12 records actual Phase 2 signatures. Object IDs identify database documents; human student-ID search is a separate query.

| Interface | Inputs | Output / responsibility | Owner agreement |
|---|---|---|---|
| `getAdvisingAllowance` | student, academicTerm, session | `{ baseAllowance, standardAllowance, isProbation, rulesVersion }` | 2 + 6 |
| `getMandatoryCourseDecision` | studentId, academicTermId, courseId, session | `{ isMandatory, basis, approvedRemovalId }`; includes req 69 decisions | 2 + 8 + 6 |
| `getGraduationWindow` | student, academicTerm, session | `{ withinOneYear, evidence, rulesVersion }` | 10 + academic owners |
| `calculateExtraHoursEligibilityAndPricing` | studentId, academicTermId, requestedItems, session | Validated item snapshots, extra-hour total, EGP total, eligibility evidence; no writes | 6 with D1/D9 agreed |
| `activateExtraHoursRequest` | requestId, settlementRecordId, actorId, session | Applies request allowance/course entitlement once; validates term/slots/eligibility and records provenance | 6 maintains; 8/9 invoke |
| `revokeExtraHoursRequest` | requestId, reversalId, actorId, session | Revokes only this request's active hours and unapplied additions; follows processed-course policy | 6 + 8 + schedule owners |

All reads and writes participating in settlement/reversal must receive the same session. These helpers must not commit their own independent transactions. The payment/deferred/reversal orchestrator owns the transaction. External gateway calls and notifications run outside it.

## 6. Proposed shared records

### ExtraHoursRequest

Retain student/advisor/term, reason, requested item snapshots, decision and settlement-choice timestamps. Add eligibility evidence and a rules version. Each item separates full course hours from chargeable requested hours after D1 is resolved. Identify a term-specific offering when known, and validate its Course identity and term. Server totals must match item sums; arrays must be nonempty and duplicate items rejected.

Persist append-only lifecycle events with event ID, from/to state, actor/source, timestamp and reason/reference so Member 5 can implement requirement 95. Do not overwrite decision/reversal history on retries.

### ExtraHoursFinancialRecord

Retain student/request/term, EGP amount, settlement option, method, unique reference, status, `paidAt`/`deferredAt`, and reversal audit fields. Add a durable installment/deferred-charge link for deferral, plus payment/wallet references as applicable. Preserve original settlement metadata after reversal.

**Proposal:** one settlement record per request, enforced by unique `request`; payment retries have separate payment-attempt records maintained by Member 9. A confirmed deferred record later paid through the installment must update its paid state and audit history through the same contract. Reversal uses actual settlement state, not the original choice alone.

Use one authoritative record status and derive convenience booleans; avoid independently writable `isRefunded`/`isCancelled` flags drifting from status. If retained for compatibility, update them only inside the lifecycle transaction.

### Activation provenance

**Proposal:** an ExtraHoursActivation record uniquely keyed by request, linked to student, term, financial record and schedule. Store activated extra hours, course/offering entitlements, applied entry references, actual reservation references, activation/revocation timestamps and reversal reference. Only active records contribute to usable allowance. An existing schedule course must not become owned by a later activation merely because it appears in that request.

Do not store a mutable extra allowance on User. Compute term allowance from the shared base calculation plus active entitlements. Schedule processing and subsequent requests must use the same calculation. Concurrency across activations for one student/term requires a common conditional version/lock write in the transaction; snapshot reads alone do not prevent aggregate-limit write skew.

Exact activation storage and installment schema require agreement before migrations/model creation. No new collections are created by Phase 0.

## 7. Proposed transitions and command ownership

| From | Command | To | Owner / committed effects |
|---|---|---|---|
| none | submit | `pending` | 6: validation, item snapshots, submission event |
| `pending` | approve | `awaiting_payment_choice` | 6: revalidate, decision/note/event; no activation |
| `pending` | reject | `rejected` | 6: decision/note/event |
| `pending` | withdraw | `withdrawn` | 6: actor/time/event |
| `awaiting_payment_choice` | choose Pay Now | `awaiting_payment` | 6: choice/time/event only |
| `awaiting_payment_choice` | choose installment | `awaiting_deferred_confirmation` | 6: choice/time/event only |
| `awaiting_payment` | verified successful payment | `paid` | 9: financial record + wallet debit if applicable + activation + event |
| `awaiting_deferred_confirmation` | confirm installment | `deferred` | 8: outstanding installment charge + financial record + activation + event |
| `paid` | eligible cancellation/refund | `refunded` | 6: wallet credit + WalletTransaction + revocation + reversal history |
| `deferred` and charge unpaid | eligible cancellation | `cancelled` | 6: cancel installment charge + revocation + reversal history; no wallet credit |

No standalone `approved` state is needed: approval lives in `coordinatorDecision`. `awaiting_deferred_confirmation` is a proposed new state requiring Members 8/9 agreement.

Payment attempt failure/cancellation does not activate or erase an approved request. Member 9 records attempt status; Member 5 exposes Failed/Cancelled history required by req 95. The request remains retryable in `awaiting_payment` unless a separately authorized lifecycle cancellation occurs. Do not confuse a cancelled gateway attempt with a reversed request.

Conditional transitions use expected current state and version. Same successful command retry returns the existing result; a competing incompatible command returns 409. Unique command/provider references prevent duplicate wallet writes, deferred charges, settlement records and activation. A failed transaction leaves all participating records unchanged.

## 8. Proposed HTTP and query boundaries

Use one route family under `/api/extra-hours`; extend shared controllers rather than mount competing implementations. Endpoint paths follow CLAUDE.md section 20 unless noted below.

| Action | Owner | Contract |
|---|---|---|
| `POST /requests` | 6 | student database ID, explicit academicTermId, requested items/hours per D1, reason; server prices |
| `GET /requests` | 5 + 6 + 9 | Shared list: 5 owns list DTO; 6 adds human `studentId` search; 9 adds advisor/decision/settlement filters |
| `GET /requests/:id` | 5 + 9 | Shared details; coordinator view req 84 and own approved student view req 88; includes eligibility/itemized prices/history |
| `PUT /requests/:id/decision` | 6 | `{ action: approve or reject, responseNote }`; nonempty trimmed note |
| `POST /requests/:id/withdraw` | 6 | pending only, authorized requesting advisor |
| `POST /requests/:id/settlement-choice` | 6 | `{ choice: pay_now or deferred_installment }`; ownership required |
| payment/retry and deferred-confirmation commands | 9 / 8 | Exact HTTP paths remain open; invoke shared activation within their transaction |
| `GET /financial-records/me` | 6 | Own records only; authenticated identity, no arbitrary student override |
| `GET /financial-records` | 9 + 6 | Shared financial list/search (9), date/option/status filters (6); coordinator/admin only |
| `GET /financial-records/:id` | 9 | Financial details req 101; same DTO and access scope |
| `POST /financial-records/:id/reverse` | 6 | reason and cancellation eligibility evidence per D5; coordinator/admin only |

Requirement 72 remains under `/api/schedules/advising/:studentId/courses/:offeringId` (DELETE), with explicit `academicTermId` query. Here studentId is a database ID; the search query studentId is the human ID. Document this distinction in endpoint docs.

**Proposal:** common list envelope `{ records, pagination: { page, limit, total, totalPages } }`; page >= 1, default limit 25, max 100; stable descending relevant date then `_id`. Financial list rows expose student ID/name, request ID, amount/currency, option, method, transaction/deferred reference, installment summary, relevant date and status.

**Proposal:** financial `startDate`/`endDate` accept YYYY-MM-DD in Africa/Cairo, include both dates using UTC bounds `[startOfStartDay, startOfDayAfterEnd)`. Handle timezone offsets with a timezone-aware implementation, not fixed UTC+2. Filter/sort by original settlement date (`paidAt` for initial Pay Now, `deferredAt` for initial deferral), unchanged by reversal or later installment payment. Reject invalid/reversed ranges. Combine filters with AND. Define exact human-ID matching with list owners; do not pass raw user regular expressions to MongoDB.

## 9. Access, schedule consistency and workflow

- Proposed advisor mutation policy: authenticated, active, in advising system, assigned to the student; withdrawal additionally checks requesting advisor per D7. Student reads/choices are scoped to own IDs. Coordinator/admin rights vary by action: administrators do not gain coordinator decision permission automatically.
- Req 72 requires advising student, matching term and `scheduleType: advising`, conditional `status: draft` write, existing offering and current nonmandatory determination. Respect D10 capacity ownership. Return the updated schedule without changing another term.
- Agreement must define locking/version checks shared by mandatory-removal and draft-edit services so concurrent mandatory/processing changes cannot invalidate removal checks.
- Proposed errors: 401 unauthenticated, 403 disallowed role/assignment, 404 missing or inaccessible own resource, 400 invalid input/business eligibility, 409 stale/incompatible transition or duplicate unresolved request. Keep existing error-handler conventions.
- Extend `deriveWorkflowStatus` and every relevant caller together. Processed schedules must not be overridden by historical paid/deferred records. Pending overrides, extra-hours approvals, choices, payment and draft readiness need explicit precedence agreed with Members 1/5/8. Persist lifecycle facts, derive display status; do not let advisors manually choose workflow status.
- After commit, notify submission/decision/withdrawal/settlement/reversal recipients through the shared helper. Member 5 owns delivery/history integration; lifecycle audit must survive notification failure.

## 10. Review and implementation handoff

| Review | Status |
|---|---|
| Spreadsheet requirements 59, 61, 69, 72, 83–88, 90–102 checked | Completed locally on 2026-11-02 |
| Existing User, schedule, transcript/history, wallet, auth and notification interfaces inspected | Completed locally |
| Contract and CLAUDE.md precedence/status documented | Completed locally |
| D1–D10 and shared fields/services reviewed by teammates | Pending; no agreement claimed |
| Current MongoDB topology and financial transaction capability checked | Pending before financial mutation implementation |
| Runtime code, new schemas, endpoints or migrations implemented | Not part of Phase 0 |

Next step after Phase 1: request model and eligibility/pricing, then request submission/search/decision/withdrawal, settlement choice/history, financial filters and reversal, with UI and verification in each slice. Do not defer all UI verification until the end.

## 11. Phase 1 implementation decisions and verification

User direction: implement Member 6 first; teammates integrate afterward. The following are the established requirement 72 interfaces, not proposals awaiting confirmation.

### Mandatory authority (D9, removal portion)

`server/src/services/mandatoryCourses.js` exports `getMandatoryCourseDecisions(studentId, academicTerm)`, returning a Map keyed by Course ID with `{ isMandatory, basis, approvedRemovalId }`. Latest failed/unattended outcome as of the selected term is mandatory; a later recorded pass within that window clears it. Future-term outcomes do not change an older term's draft. New courses without a transcript record are nonmandatory.

`academicOutcomes.js` provides shared chronological outcome ordering to this service and the existing academic-history service. No approved mandatory-removal model exists yet; `approvedRemovalId` is null. Members 2/8 must extend this authority when their removal decision flow is built, rather than bypass mandatory protection or repurpose prerequisite/capacity OverrideRequest documents. Repeat-price classification remains a separate future decision.

### Draft capacity policy (D10, removal portion)

Advising draft slot selections do not reserve seats. This matches `seed-advising-schedules.js`, which writes selections without changing assignedCount. Requirement 72 removes the entry only; it never decrements offering capacity. Slot/processing owners must reserve seats when applying assignments. Any later change to reserve seats in drafts must introduce explicit per-draft reservation provenance and atomically update both reservation and removal behavior.

### API and write consistency

`DELETE /api/schedules/advising/:studentId/courses/:offeringId?academicTermId=<ObjectId>&version=<integer>`:

- studentId and offeringId are database IDs. academicTermId is required; version is optional for API callers and always sent by the UI.
- Advisor must be currently assigned and in the advising system; coordinator is allowed. Administrators/students cannot mutate. Student must be active and advising.
- Only an advising schedule in `draft` may be changed. Mandatory course => 400; unauthorized => 401/403; absent schedule/offering => 404; non-draft/stale concurrent edit => 409.
- A single conditional MongoDB update matches schedule identity, student, term, draft status, exact entry snapshot and __v, removes the offering's entries, and increments __v. This supports standalone MongoDB without multi-document capacity writes. Legacy missing __v is supported.
- Other future draft writers must also increment __v. Transcript/assignment writers are separate collections: this operation does not promise cross-collection transaction isolation against simultaneous academic-record or advisor-reassignment changes. If such live workflows are added, coordinate them through a shared lock/transaction policy.
- Returns `{ message, schedule }`; the updated schedule includes courses, totalCreditHours, version, canEditDraft, calendar and sessions.

`GET /api/schedules/students/:studentId?academicTermId=...` now adds the same course/permission metadata. Each course includes offeringId, courseId, courseCode, courseName, creditHours, isMandatory, mandatoryReason and canRemove. Existing student-own schedule/PDF response behavior is preserved.

### Frontend and validation

`/staff/student-schedules/:studentId` displays the course table, mandatory tags, hours, inline confirmation/Cancel, pending-save disabling, and success/errors. An optional academicTermId URL query selects a term; removal always uses the loaded term. The response updates the calendar, table and total; a failed write reloads that term's current permissions/state. No link to an unimplemented mandatory-removal page is added.

Verification: `cd server; npm.cmd run test:req72` passed 11 scenario subtests (12 reported tests including parent) using real JWT/HTTP/Mongoose in a uniquely named `req72_test_*` database. Tests cover advisor/coordinator success, own term only, seat-count preservation, failed/unattended protection, later/future passes, role/assignment restrictions, draft states, active/advising requirements, invalid inputs, stale versions, concurrent removal, empty drafts and legacy versions. Fixture records are removed afterward; the configured application's database is not used for test data. Empty test collections may remain. The client production build and changed backend syntax checks passed. Browser interaction has not been verified in this session.

Phase 1 adds services, a route, controller behavior, UI and a test script. It creates no application schema fields, collections, seed records, or extra-hours request/payment endpoints.

## 12. Phase 2 — request model and eligibility/pricing

### Scope and files

- `server/src/models/ExtraHoursRequest.js`: request snapshots, state vocabulary, decision/choice/withdrawal fields, history-event shape, optimistic document locking, and the partial unique index for one unresolved request per student/term.
- `server/src/services/advisingAllowance.js`: pure `getAdvisingAllowance(student)` calculates standard hours using semester/GPA, returning baseAllowance, standardAllowance, isProbation, academicStanding and rulesVersion. Semesters 1–2 are explicitly unsupported because req 59 defines no allowance for them.
- `server/src/services/graduationEligibility.js`: `getGraduationWindow({ student, academicTerm, session })` is the future trusted graduation-service integration point. It currently returns student/term-specific **unverified** evidence. Actual curriculum/plan-based graduation assessment is not implemented.
- `server/src/services/extraHoursEligibility.js`: exports the default read-only calculator and a server-only factory for connecting a graduation resolver. It never accepts eligibility, prices, or graduation flags from the client's payload as authoritative.
- `server/test/extraHoursEligibility.test.js`; run from server using `npm.cmd run test:extra-hours`.

Phase 2 itself added no HTTP endpoints or frontend screens. Phase 3 now mounts the model through authorized request workflows (section 13). Financial records, payment execution and schedule activation remain unimplemented; a calculation result alone grants no entitlement.

### Established calculation input/output

```javascript
const quote = await calculateExtraHoursEligibilityAndPricing({
    studentId,            // database ObjectId or its string representation
    academicTermId,
    requestedItems: [
        { offeringId, requestedExtraHours: 2 },
    ],
    excludeRequestId: null, // server-only: revalidate an existing request itself
    session: null,          // optional caller-owned MongoDB session
});
```

Use offeringId rather than a client-provided course snapshot: the server loads its Course and confirms term, publication, active flag, major, recommended progression, eligibleGroups, offering season and completed prerequisites. Requested courses cannot be completed, duplicated or already in the draft. The starting schedule must be an advising draft within its existing usable allowance; invalid over-limit drafts must first remove the courses needing approval.

```text
existingUsableAllowance = standardAllowance + existingActiveExtraHours
projectedTotalHours = currentSelectedHours + sum(full requested course hours)
neededExtraHours = max(0, projectedTotalHours - existingUsableAllowance)
sum(item.requestedExtraHours) must equal neededExtraHours and be positive
each item's requestedExtraHours is a positive integer <= its full course hours
totalCost = sum(item.requestedExtraHours * server-selected ratePerHour)
```

This resolves D1 by charging only the allocated extra hours. Example: standard 30, draft 28, selected new course 4, requested extra hours 2 => projected 32 and EGP 1,600. The advisor explicitly assigns chargeable hours among selected courses; the calculator does not silently allocate mixed repeated/new overflow. Every included item must carry at least one extra hour. Courses that fit entirely within allowance should use the ordinary draft-add flow, not a zero-priced extra-hours item.

Repeated classification uses the latest recorded failed/unattended outcome as of the selected term; later passes make a course completed/ineligible. Future outcomes cannot satisfy prerequisites or change historical pricing. Rates are EGP 1,000 repeated and EGP 800 new per requested extra hour. No client-supplied rate or subtotal is used.

Return shape: `{ requestedCourses, totalCourseCreditHours, totalExtraHours, totalCost, currency, eligibility }`. Each item stores course/offering IDs, canonicalCode/title, courseCreditHours, requestedExtraHours, isRepeated, ratePerHour and costSubtotal. Eligibility stores schedule ID/version, GPA/semester, base/standard allowance, selected and active-extra hours, projected load, maximum cumulative extra allowance, graduation evidence, check time and rulesVersion (`extra-hours-v1`). This replaces the older ambiguous totalCreditHours field in section 20's schema sketch.

### Cumulative hours, evidence and consistency

- Request states paid/deferred imply successful atomic activation in the future settlement contract. Their totalExtraHours count toward the current term's usable allowance. Refunded/cancelled requests and other terms do not. Future activation/reversal writers must maintain this invariant and evolve the reader when activation provenance is introduced.
- Normal cumulative extra allowance is `min(3, 34 - standardAllowance)`; verified graduation within one year allows up to `34 - standardAllowance`. Both projected course load and usable allowance stay <=34. Probation is always rejected using GPA, even if stored standing is stale.
- The default resolver does not prove graduation. Requests exceeding normal cumulative +3 receive 409 requiring verification; a verified non-graduating assessment receives 400. Do not present the graduation path as production-complete until connected to real academic evidence.
- `createExtraHoursCalculator({ assessGraduation })` accepts a **trusted server function**, not an HTTP option. It must return matching string studentId/academicTermId, boolean verified/withinOneYear, source, and a nonempty reference for verified evidence. Tests inject a fixture resolver to exercise graduation limits; this is not a production graduation assessment.
- One unresolved request is enforced at the database level for pending, awaiting_payment_choice, awaiting_payment and awaiting_deferred_confirmation states. The partial index uses `$in` and requires MongoDB 6.0+. It was created and exercised against the currently configured server in an isolated database.
- The calculator only reads and is not a reservation/transaction. Submission/approval/activation must recalculate and guard against changed draft version, active entitlement totals, GPA and academic records. Do not expose excludeRequestId as a freely client-controlled bypass. Duplicate-key conflicts map to 409 in the future submission controller.
- Model document validation checks item sums/rates, allowance derivation, graduation evidence scope, overflow math and cumulative limits. Stored snapshot edits are rejected on document save and optimisticConcurrency prevents competing saves. Raw collection writes/query updates bypass document middleware: future application writers must use the shared lifecycle service and must not query-update pricing snapshots. History events are shaped here; Phase 3 must append them through its mutation service.

### Verification

22 reported tests passed (20 database scenarios, one allowance test, and the database parent). They cover partial/mixed pricing, exact GPA threshold, unverified and verified graduation paths, maximum 34, cumulative settled hours, unresolved requests, term isolation, eligibility/prerequisites, input validation, tampered snapshots, real-index concurrent insertion, nested snapshot protection and competing document saves. Syntax checks for the four new backend modules passed. Fixtures live in a unique `extra_hours_test_*` database and are cleaned by known IDs; application/evaluation records are untouched. Empty test collections may remain. No frontend files changed in Phase 2, so the previous successful client build was not rerun.

Phase 3 submission, shared list/search, coordinator decisions and advisor withdrawal are now implemented below. Graduation assessment remains an explicit academic-service integration task, not a teammate-confirmation gate.

## 13. Phase 3 — request workflows, UI and verified behavior

Requirements 83, 85, 87 and 96 are wired end to end. Requirement 72 remains implemented by Phase 1. The shared request list/detail reads support teammates' later additions; do not introduce competing controllers or DTOs.

### Mounted API

All routes below are under `/api/extra-hours` and authenticate the caller. Advisors must be in the advising system for all these routes.

| Method/path | Scope | Input / result |
|---|---|---|
| `GET /options` | Advisor | Assigned active students; optional database `studentId`/`academicTermId` returns advising terms, allowance, draft hours, eligible offerings and repeated/new rates. Existing unresolved requests supply a linkable ID and block another submission. |
| `POST /requests/preview` | Assigned advisor | `{ studentId, academicTermId, requestedItems }` => `{ quote, quoteFingerprint }`; no mutation. |
| `POST /requests` | Assigned advisor | Same selection plus nonempty reason (max 1000) and preview quoteFingerprint; recomputes, compares and creates pending request with submitted audit event. Returns 201. Client prices, status and advisor fields are ignored. |
| `GET /requests` | Advisor, coordinator, administrator | Shared `{ records, pagination }`. Advisors see current assigned students' requests; staff see all. Filters: human `studentId` literal substring, database `student`, database `term`, status, page and limit (default 25, maximum 100). Filters combine; sort createdAt/_id descending. |
| `GET /requests/:id` | Scoped advisor, coordinator/admin; own approved advising student | Shared detail, itemized snapshot, eligibility, decision, history and allowed-action flags. Unassigned advisors/other students receive 404. Students cannot list all requests or read pending/rejected requests. |
| `PUT /requests/:id/decision` | Coordinator only | `{ action: approve or reject, responseNote, version? }`; pending only. Approval recalculates; rejection can close a request that has become ineligible. Nonempty note max 1000. |
| `POST /requests/:id/withdraw` | Requesting and currently assigned advisor | `{ version? }`; active advising student and pending request only. |

Decision version, if supplied, must be an integer matching the current version; the UI always supplies it. MongoDB document optimistic locking protects all decisions/withdrawals even without a client version. Duplicate submission maps to 409 through the real unique index. Competing or repeated decisions/withdrawals return 409; no duplicate audit/notification action is performed. Financial-command idempotency remains for settlement work.

### Service boundaries and persistence

- `extraHoursWorkflow.js` owns authorization checks, canonical quote fingerprint, preview/submission, scoped lookup, decisions/withdrawal, shared DTO and post-save notification dispatch.
- `extraHoursOptions.js` supplies advisor form choices. `extraHoursCourseEligibility.js` is the single shared course eligibility check used by options and Phase 2 calculations.
- `controllers/extraHours.controller.js`, `routes/extraHours.routes.js`, and the app mount provide HTTP handling and scoped Mongoose error mapping.
- Added model field `coordinatorDecision.eligibilityValidatedAt` records the approval recheck time. Original eligibility/pricing snapshots remain immutable. History appends actor, time, from/to state and note.
- The preview fingerprint covers item identities/names/full and extra hours/rates/subtotals, totals, schedule ID/version, GPA/semester, allowance facts and graduation evidence. checkedAt is excluded. Fingerprints prevent stale previews from silently accepting changed prices; they are not authentication tokens.
- Approval moves pending to awaiting_payment_choice. Rejection/withdrawal moves to the respective final state. None of these operations change schedules, usable entitlement, seat capacity, wallet or financial ledger.
- Submitted/withdrawn events notify active coordinators; decisions notify the student and requesting advisor. Existing notifyUser handles in-app/email delivery after save. Failed email delivery reports notificationWarning without undoing the request action. This is best-effort delivery, not a durable outbox; the request audit remains authoritative.
- Rechecks are point-in-time reads across collections. A standalone MongoDB cannot provide transaction isolation across student, transcript, draft and request. Payment/deferred activation must revalidate and establish its atomic consistency boundary before applying any entitlement; an approved snapshot alone is insufficient.

### User interface

- Advisor list: `/advisor/extra-hours`; new form: `/advisor/extra-hours/new`; details: `/advisor/extra-hours/:requestId`.
- Coordinator list: `/coordinator/extra-hours`; review: `/coordinator/extra-hours/:requestId`.
- Sidebar links for advisor/coordinator; advisor profile and editable draft link to a preselected student/term form. New form shows assigned students, advising terms, eligible courses, repeated/new rates, full/allocated hours, projected load, required reason, server preview and explicit submit step.
- List search/filter/pagination lives in URL parameters; detail Back preserves list filters. Detail displays itemized charge, eligibility facts, reason, coordinator note and actor/timestamp history. Advisor pending withdrawal has confirmation/Cancel. Coordinator approve/reject requires a note. Loading/saving/error/empty states and stale-action reload are included.
- Shared UI files: `ExtraHoursRequestsPage.jsx`, `ExtraHoursRequestForm.jsx`, `extraHoursShared.jsx`, `ExtraHours.css`. Styling uses existing design tokens and table/button/badge classes.
- Settlement buttons, student settlement screen and global workflow-status integration remain Phase 4. Graduate exceptions remain unavailable until a real assessment resolver is connected.

### Verification and repeatability

- `npm.cmd run test:extra-hours-workflow`: 15 reported tests (14 scenarios plus parent) pass through real JWT/HTTP/Mongoose. Covers authorization, human-ID search and pagination, preview integrity, submission audit, revalidation, withdrawal states/reassignment, concurrent submissions, competing decisions, approval versus withdrawal, notification failure, and schedule/wallet/capacity isolation.
- Combined Phase 1/2/3 regression run: 49 reported tests passed using `node --test --test-reporter=dot test/draftCourseRemoval.test.js test/extraHoursEligibility.test.js test/extraHoursWorkflow.test.js` from server.
- Client production build passed. `npm.cmd run test:extra-hours-browser` passed all 16 reported tests, including a headless Chrome UI scenario: advisor preview/submit, coordinator student-ID search/review/approve, mobile width 390px without page overflow, and another advisor's confirmed withdrawal. Runtime exception list was empty.
- Browser tests use the built `client/dist`, installed Chrome (override with TEST_CHROME_PATH), a fresh temporary profile, and built-in CDP without downloaded dependencies. API traffic is redirected only to the isolated test server; other network requests are blocked. Mail transport is mocked for all workflow tests, so no real emails are sent. Browser startup required running outside the execution sandbox here.
- Fixtures use unique `extra_hours_workflow_test_*` databases and are removed by test-owned IDs. Application/evaluation data and seeds are untouched. Empty test collections and uniquely named temporary browser profiles may remain.

Phase 4 is implemented in section 15, preserving Member 8's installment-confirmation and Member 9's payment/receipt boundaries.

## 14. UI/UX revisit of phases 0–3 (2026-11-02)

The user supplied a shared UI/UX rulebook and TA direction to support dark mode everywhere and use contextual dialogs. Full source is preserved in ui-ux-rulebook-source.md; CLAUDE.md section 24 contains the actionable rules/checklist and takes precedence for future UI work.

- **Phase 0:** adopt shared semantic themes, navigation, form/error patterns, badges and Dialog/ConfirmDialog. Review is not a new teammate approval gate.
- **Phase 1:** remove-course confirmation is modal, with Cancel/Escape and save disabling. Staff directory q survives opening/returning from student details. Calendar and schedule colors respond to theme.
- **Phase 2:** no change to eligibility/pricing logic. Full course hours and chargeable extra hours remain distinct. Preview shows allocated/needed/projected hours, explains invalid allocation and required reason, and reveals detailed eligibility on demand.
- **Phase 3:** queue-first layout with compact search/status controls. Request creation/detail, coordinator decisions and history open dialogs at the existing routes. Close preserves list filters; pending request fields/notes survive validation/server failures. A second explicit preview/submit step remains.
- **Global theme:** light/dark control on all authenticated shells and public auth/reset/health. Persisted guc-theme, initial OS preference and cross-tab sync. Semantic inputs, tables, cards, status messages and older inline light colors were updated; role/business actions are unchanged.
- **Accessibility:** native modal focus containment and inert background, explicit close/cancel, focus restoration, safe Escape for only the active layer, labelled inputs, text-plus-color statuses, keyboard testing, reduced-motion support, and internal scrolling for long tables/content. Shared unsaved guard covers modal closes, app links and reload/close; browser history blocking is not claimed.
- **Root fixes:** the original screenshot's large filter panel came from vertical flex labels with a 200px basis. The new toolbar uses a bounded responsive grid. A separate absolutely positioned hidden table label caused mobile page overflow; the header is now explicitly labelled and scroll containers contain their content. Table-row entrance animation is disabled in the Member 6 views to prevent clipping.
- **Scope at the UI revisit:** frontend, documentation and browser tests only. Graduation assessment remained pending; settlement/history were subsequently implemented in section 15.
- **Verification:** production build and isolated expanded Chrome flow pass, including themes, focus/Escape, discard warning preservation, queue heights and 375/768/1024/1440px layouts, request lifecycle, withdrawal and course removal. Dark-mode smoke checks also pass on student wallet, administrator profile and public login; the public control returns to light mode. Screenshots in client/.temp/ui-review are local ignored review artifacts, not application content. Email remains mocked; test data is cleaned from isolated databases.


## 15. Phase 4: student settlement choice and own financial history (2026-11-04)

### API and state transitions

All endpoints require an active advising_student session. Ownership always comes from the authenticated user.

| Endpoint | Input | Result |
| --- | --- | --- |
| GET /api/extra-hours/requests/me | optional status, page default 1, limit default 25 | Own coordinator-approved requests and pagination |
| POST /api/extra-hours/requests/:id/settlement-choice | choice: pay_now or deferred_installment; optional integer version | Serialized request, replayed, notificationWarning, message |
| GET /api/extra-hours/financial-records/me | page/limit | Own financial records, newest original confirmation first |

Pagination accepts scalar positive integers; maximum page 100000 and limit 100. Client cannot override ownership, prices or status.

Only approved awaiting_payment_choice with no option can change:
- pay_now -> awaiting_payment.
- deferred_installment -> awaiting_deferred_confirmation.

Save settlementOption, settlementSelectedAt, one audit event and request version. Same confirmed choice can be retried safely, including its old version and after subsequent settlement; return current state without additional events or notifications. Switching choices is 409. Optimistic concurrency makes simultaneous different choices single-winner. Wrong owner returns 404, wrong role 403, malformed input 400.

After the first save, best-effort notifications go to student/requesting advisor. Failure cannot undo the choice. No wallet, installment, schedule, capacity or financial-record write occurs.

### Financial handoff to Members 8/9

ExtraHoursFinancialRecord stores immutable student/request/term, EGP amount, option and original recordedAt; status paid/deferred/cancelled/refunded; payment method; unique successful transaction and/or deferred-charge references; paid/deferred dates; real installment ID/reference/due date; reversal audit and refund-wallet-transaction reference. One record per request. Original recordedAt remains stable when a deferred charge is later paid.

buildExtraHoursFinancialRecord in services/extraHoursSettlement.js is a server-only UNSAVED-document factory. It reads the approved request's trusted amount/ownership and requires its matching confirmed choice/awaiting state. It neither proves settlement success nor writes anything.

Future settlement writers must:
1. Revalidate academic/request/draft facts and verify actual wallet/gateway payment or real installment posting.
2. In one transaction apply the real ledger change, save its request-unique financial record, move request to paid/deferred and activate entitlement consistently.
3. Persist real references and protect duplicate callbacks/retries.
4. Notify after durable settlement. Never produce a paid receipt from an unpaid deferred record.

No installment collection or production settlement writer exists in this phase. Do not fabricate installment IDs or create records from the student choice endpoint. MongoDB must support transactions before enabling multi-document settlement. Current request DTO returns settlementNextStep with available:false and an honest pending message.

History returns option/status/amount/currency, method, references, original confirmation and payment/deferred dates, installment summary and reversal metadata. Students see only their own records. No genuine settlement records means an empty state. Deferred records are explicitly outstanding charges, not paid receipts.

### UI, workflow and verification

Student routes: /student/extra-hours and /student/extra-hours/:requestId; financial tab uses ?tab=history. Sidebar, dashboard reminder and wallet link provide entry points. Selection/details use shared dialogs; a second confirmation explains that choosing alone applies no money or hours. Cancel preserves selection. Lists support pagination, empty/loading/error/retry states and tab/page context. Themes and keyboard behavior follow the shared rulebook.

Workflow derivation receives batched requests in auth/me, staff directory/detail and advisor list/detail. Only the displayed schedule's term contributes. Priority is existing pending override, pending extra-hours approval, settlement choice, payment, installment confirmation, confirmed deferral, then underlying schedule status. Processed schedules remain processed; normal-student behavior is unchanged. Paid requests alone do not imply a draft is ready or processed.

Production build and 59 reported Phase 1-4 backend tests pass. Expanded Chrome run passes 26 reported tests, including mobile selection/cancel/confirmation, no financial record from choice, empty history and isolated seeded settled-record detail, both themes and earlier workflows. Email is mocked; fixtures use unique test databases and are cleaned. Tests and browser artifacts stay ignored.

Next: staff financial filtering (100), then refunds/cancellation and entitlement reversal (102), respecting the genuine settlement boundary above.

## 16. FR 100 and FR 102 implementation and final handoff (2026-11-04)

This section supersedes proposed filtering/cancellation handling in sections 4 and 8. No teammate confirmation gate is required. UI remains basic while the scrum master formulates the shared agreement.

### FR 100: staff financial filtering

GET /api/extra-hours/financial-records requires coordinator or administrator. Optional query fields:
- startDate, endDate: real YYYY-MM-DD calendar dates, inclusive in Africa/Cairo; converted to recordedAt >= start and < next local calendar day.
- settlementOption: pay_now or deferred_installment.
- status: paid, deferred, cancelled or refunded.
- studentId: escaped literal substring of the human student ID.
- page and limit: existing positive scalar pagination, defaults 1/25, max 100000/100.

Filters combine with AND. Original recordedAt controls both filtering and descending date/ID sorting, unchanged by reversal or subsequent installment payment. Invalid dates/enums/reversed ranges/arrays are 400. Timezone conversion uses Intl/IANA Cairo rules, including midnight DST gaps and 23/25-hour days.

Response: records/pagination/dateTimeZone. Staff records extend the existing financial DTO with student identity, version and reversalAction (refund, cancel_deferred or null). No separate financial-detail API or receipt implementation is added for Member 9.

### FR 102: cancellation authorization and atomic effects

POST /api/extra-hours/financial-records/:id/reverse requires coordinator or administrator and body reason (trimmed, 1-500 characters) plus current integer version. This staff command is the cancellation authorization; its actor/reason/date are durably recorded, rather than trusting a student cancellation flag or client-supplied amount.

Policy: request must be approved and exactly match the financial record's student, term, amount, currency, option and settled status. Its term must have an advising draft. Ready-for-review or processed schedules are rejected; the endpoint never resets them silently. Broader academic reversal after processing remains a separate future policy.

One transaction:
1. Read/validate financial record and request. An already matching reversed pair is an idempotent replay.
2. Validate and remove only this request's owned draft additions; ensure remaining hours fit standard allowance plus other paid/deferred requests. Write/increment the draft version to conflict with concurrent processing/editing/settlement.
3. For an unpaid deferred charge, validate/cancel its linked outstanding ExtraHoursInstallmentCharge. Do not credit wallet.
4. For a paid charge (wallet, gateway or later-paid installment), credit the full trusted amount to the student's wallet and insert refund_credit WalletTransaction with relatedEntityType=request, relatedEntityId=request ID and balanceAfter. Perform arithmetic in integer cents. Never refund to a client-selected destination.
5. Save record status refunded/cancelled, reversal actor/reason/date and wallet reference if applicable. Save matching request status and append one audit event referencing the financial record.
6. Commit, then send best-effort notifications. Retrying cannot create a second wallet credit, history event or notification.

All mutations share the same MongoDB session and snapshot/majority transaction. Validation or ledger failure after draft/wallet writes rolls back every write. A standalone database returns 503, never a partially completed fallback. Stale state, missing ownership, over-limit remainder, missing/mismatched installment charge and processed schedules are 409.

### New shared contracts for settlement owners

ExtraHoursInstallmentCharge is the authoritative extra-hours installment LINE ledger; unique financialRecord, request and reference, linked student/term/real installmentId, immutable amount/currency and status outstanding/paid/cancelled. Cancellation preserves the historical line and excludes it from outstanding totals. There is no independent installment-parent model or mirrored installment balance here.

Member 8 must use buildExtraHoursInstallmentCharge(record), validate/save it with the real deferred financial record, request and activation in ONE transaction. Installment totals must consume outstanding lines; payment must change line and financial-record status atomically. If another installment parent/balance is introduced later, its writer must join the same transaction; these writes cannot be left independent. A missing line is an integration error, not permission to invent or cancel an external installment.

StudentSchedule entries gain optional extraHoursRequest ownership without changing shared ScheduleGroup templates or filling legacy entries with null. Activation writers must mark only entries they truly add; subsequent editors must preserve ownership. Reversal never guesses ownership from course/offering identity. No separate mutable allowance is stored: changing request paid/deferred to refunded/cancelled removes its contribution from the existing allowance calculation. Drafts currently reserve no seats; do not release capacity. If future writers reserve draft seats, add real reservation provenance and transactional release before enabling reversal for those records.

All future activation/processing operations for this student/term must write the same schedule document/version inside their transaction to prevent aggregate allowance races. Existing Req 72 exact-entry compare retains the ownership marker.

### Trial and verification

Coordinator/admin route /staff/extra-hours-financials supplies basic filtering/pagination and a reason/confirmation dialog; already reversed rows disable actions. No live financial fixtures were created; genuine records arrive from Members 8/9.

Checks passed: production client build, 65 reported standalone backend regression tests, 16 isolated replica-set financial tests and 26 browser-suite tests. Replica tests exercise actual commits, competing refunds and rollback after wallet/draft or installment changes. Standalone tests verify 503 with no changed records. Browser verifies financial filtering and confirmation/cancel on mobile. Tests use unique temporary databases, mocked email and a separately started/stopped mongod; application database/service is untouched. Tests, profiles and screenshots remain ignored.

Configured application MongoDB is currently standalone: filtering works, live reversal remains unavailable until deployed with transaction support. Member 6's FR 100/102 code is implemented; full production settlement/reversal still needs Members 8/9 to write genuine records/lines and preserve schedule ownership.

## 17. Redesign migration on the feature branch (2026-11-05)

Main's design/ agreement supersedes the older UI notes in sections 13-16. Backend/API/financial contracts remain unchanged.

Queues and financial filters now reuse the shared useListQuery/ListToolbar behavior (300ms text debounce, immediate filters, URL state, cancellation of obsolete responses and retained results during refresh). Optional pageKey resets server pagination when filters change. Advisor request creation and request detail/review use dedicated pages; short record/reversal tasks use the existing shared Dialog and useConfirm. Nested dialogs and the older duplicate dialog/unsaved components were removed.

Student settlement/history uses real SectionTabs routes; legacy ?tab=history redirects. Req 72 and request entry links live in pages/students/StudentScheduleSection.jsx; the legacy staff schedule route still redirects with its academicTermId. Shared student workflow labels retain Awaiting Payment/Installment Confirmation and their distinct badge meanings.

Main's light tokens remain unchanged. The user's prior dark-mode requirement is preserved through optional theme/Theme.css overrides rather than new page-specific colors. Updated code follows the shared PageHeader, FormField, state views, Button and FormActions contracts.

Dated browser/backend evidence, the duplicate-click defect found/fixed, and remaining runtime/integration limits are in verification.md. The integration is on the existing Member 6 branch; local main is not modified and nothing is pushed.
