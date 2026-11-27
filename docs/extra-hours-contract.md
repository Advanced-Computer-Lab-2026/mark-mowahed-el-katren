# Extra-hours integration agreement

Current implementation, 2026-11-06. Covers FR72, 83, 85, 87, 90, 96, 97, 100 and 102. Member 9's FR86, 88, 91, 93, 94, 98, 99, 101 and 127 were added on 2026-11-24; see [Payment](#payment-member-9). This replaces the former phase diary and proposed schemas. The requirements workbook remains authoritative. Implemented behavior is recorded here; future integration obligations are not claims that teammates have accepted or implemented them. Original ownership and the Member 1 handover are recorded in [team-ownership.md](team-ownership.md).

## Rules and permissions

- FR59: semesters 3-4 allow 34 hours; 5-6 allow 30; semester 7 allows 28; 8-10 allow 24. GPA >= 3.70 means probation: ceil(75% of the base allowance), with no extra hours. `advisingAllowance.js` is the authority; semesters 1-2 are unsupported.
- FR83: projected hours <= 34 and ordinarily <= standard allowance +3. A verified graduation-within-one-year assessment permits the larger exception, never exceeding 34. Never infer graduation from semester alone.
- Full course hours contribute to the schedule; only explicitly allocated extra hours are charged. New extra hours cost EGP800 each; repeated extra hours EGP1000. Sum of requested extra hours must match the additional overflow after already active hours. Example: draft28 + course4 - allowance30 = 2 extra hours = EGP1600 for a new course.
- Latest failed/unattended transcript outcomes make a course repeated/mandatory; a later applicable pass clears the earlier failure. Future-term outcomes do not affect an older term. Other requested courses follow shared course eligibility; the old exact offering-group semester restriction is superseded.
- An authenticated active advisor in the advising system may submit for any active advising student. The advisor list defaults to assigned students, but direct access is broader. Only the submitting advisor can withdraw, and only while pending. Assignment changes do not invalidate approval automatically.
- Coordinator alone approves/rejects; both need a nonblank response note. Admin may read requests and manage financials but cannot decide. Students may choose settlement only on their own approved request and read only their own financial history.

## Lifecycle and concurrency

| Trigger | From | To | Effects |
|---|---|---|---|
| Advisor submits server quote | None | pending | Immutable pricing/eligibility snapshot and history |
| Coordinator approves | pending | awaiting_payment_choice | Revalidates quote; no activation or charge |
| Coordinator rejects | pending | rejected | Required note; no activation |
| Submitting advisor withdraws | pending | withdrawn | History; a fresh request is then possible |
| Student chooses Pay Now | awaiting_payment_choice | awaiting_payment | Saves immutable choice; no payment yet |
| Student chooses installment | awaiting_payment_choice | awaiting_deferred_confirmation | Saves choice; no ledger charge yet |
| Successful wallet or gateway payment (FR91) | awaiting_payment | paid | Wallet debit if any, financial record and draft courses, in one transaction |
| Failed or cancelled gateway payment (FR93) | awaiting_payment | awaiting_payment | Attempt and history only. No record, charge or activation; may be retried |
| Student confirms the installment charge (FR92) | awaiting_deferred_confirmation | deferred | Next open `Installment`, financial record, outstanding ledger charge and draft courses, in one transaction. No wallet or gateway |
| Staff refunds eligible paid record | paid | refunded | One wallet credit, revoke owned draft additions, retain audit |
| Staff cancels eligible unpaid charge | deferred | cancelled | Cancel outstanding ledger line, revoke additions, no wallet credit |

Same-choice retries replay safely; a conflicting settlement choice is refused. Version checks prevent stale decisions and competing approval/withdrawal. Partial unique student/term indexing prevents multiple unresolved requests. Rejected/withdrawn history does not block a fresh request. Never accept browser totals, allowance, role or eligibility as authoritative.

## HTTP interfaces

All routes below are under `/api/extra-hours` and require authentication. Inspect current controller serializers for complete response fields; extend them rather than creating competing APIs.

| Method/path | Consumer and input |
|---|---|
| GET /options | Advisor; studentId, academicTermId |
| POST /requests/preview | Advisor; studentId, academicTermId, requestedItems[{offeringId, requestedExtraHours}] |
| POST /requests | Advisor; preview input + reason + quoteFingerprint |
| GET /requests | Staff; student Mongo ID/term/status/pagination and human studentId search; FR86 filters advisor, decision=none/approved/rejected, settlementOption=none/pay_now/deferred_installment, settlementStatus; sort=waiting, updated or created |
| GET /requests/:id | Authorized staff, or the owning advising student for any request status |
| PUT /requests/:id/decision | Coordinator; action=approve/reject, responseNote, version |
| POST /requests/:id/withdraw | Submitting advisor; version |
| GET /requests/me | Advising student; all of their own requests, including pending and rejected |
| POST /requests/:id/payments/wallet, /payments/gateway | Owning student; version (optional). The gateway call also resumes or retries |
| GET /requests/:id/payments/:paymentId; POST .../check, .../cancel | Owning student |
| GET /financial-records/me/:id and .../pdf | Owning student; receipt or deferred-payment confirmation |
| GET /financial-records/:id | Coordinator/admin; one record with its request |
| GET /financial-records/export | Coordinator/admin; CSV of every record matching the list's search and filters |
| POST /requests/:id/settlement-choice | Owning student; choice=pay_now/deferred_installment, version |
| POST /requests/:id/deferred-confirmation | Owning student; version (optional). Replays safely when already deferred. 409 when no open installment, stale, or the hours no longer fit the draft; 503 without transactions |
| GET /financial-records/me | Student; own history |
| GET /financial-records | Coordinator/admin; search (student ID, request ID, transaction or deferred-charge reference), studentId, startDate, endDate, settlementOption, status, page, limit |
| POST /financial-records/:id/reverse | Coordinator/admin; reason (1-500 characters), version |

Dates filter original `recordedAt` using inclusive Africa/Cairo calendar days, including DST. Reversal must not move a record into a different original-date bucket. Search uses escaped literal student IDs. Waiting sort prioritizes pending records before newer history.

## Member 5 request visibility (Reqs 84 and 95)

The Coordinator's existing `GET /requests` queue and `GET /requests/:id` detail page satisfy Req 84: the record shows student, requesting Advisor, requested courses and hours, eligibility snapshot, itemized price, Coordinator decision, settlement status and submission date. The shared detail page renders the same decision and chronological history for authorized readers.

Req 95's student history is `GET /requests/me` and `GET /requests/:id`. The list includes all requests owned by the signed-in advising student, and detail access checks ownership without requiring approval first. Advisors in the advising system and coordinators retain their existing authorized detail access. FR95's **Failed** is `settlementStatus: "payment_failed"`, with a `payment_failed` history event, since 2026-11-24.

## Shared data and integration responsibilities

Reuse `ExtraHoursRequest`, `ExtraHoursFinancialRecord`, `ExtraHoursInstallmentCharge`, `StudentSchedule` and `WalletTransaction`; do not create parallel payment/request collections.

- Request stores course/price/eligibility snapshots, coordinator response, settlement choice, history and version. Quote fingerprints detect changed drafts, eligibility and prices.
- Financial record stores original amount/currency, settlement option, request/student/term, real payment or installment references, original recordedAt and reversal audit. A later-paid installment retains its original deferred confirmation date and paid ledger history.
- `buildExtraHoursFinancialRecord(...)` returns an **unsaved** document. Input: request, paymentMethod, transactionReference or deferredChargeReference, real installment {id, reference, dueDate}, confirmedAt. It does not pay, confirm, save or activate.
- `buildExtraHoursInstallmentCharge(record)` likewise returns an **unsaved** child ledger document. The billing parent is the `Installment` model (below).
- Activation writers must update request state, financial evidence and draft additions in a single transaction. Add offerings to `selectedCourses`; where session entries are added, stamp `entries[].extraHoursRequest` with the owning request. Do not invent slot IDs or infer ownership from a matching course. Atomic provider confirmation/idempotency is the payment owner's responsibility.
- Reversal requires a matching request/record and an advising draft. Processed/review-ready schedules, ambiguous course ownership, missing/mismatched installment links and unsafe remaining hour totals are refused. The transaction rolls back wallet, ledger, request, record and schedule changes together. Standalone MongoDB returns HTTP503 without partial writes.
- Paid reversal creates one positive `refund_credit` WalletTransaction with student, relatedEntityType=request, relatedEntityId, amount, currency and balanceAfter. Unpaid cancellation creates no wallet credit. Keep original payment and paid installment history.
- Req72 uses `PUT /api/advising-schedules/:scheduleId` with selectedCourses and expectedUpdatedAt. No old DELETE-course route. Mandatory courses, assigned sessions, inactive/non-advising students, non-draft state, expired deadlines and stale saves prevent edits. Draft selections do not reserve seats; do not decrement offering capacity on removal/refund without explicit reservation provenance.
- `mandatoryCourses.js` is the shared transcript decision authority. An OverrideRequest is **not** an approved mandatory-course-removal request. Members 2/8 must integrate approved removal evidence into the shared authority.
- `graduationEligibility.js` now resolves Member 10's accepted `GraduationPlan` evidence. It returns verified evidence only for the same student and requested academic term when the plan was accepted within the last 366 days and that term appears in its server validation snapshot. The source is `accepted_graduation_plan` and the plan ID is the nonblank reference; missing, old or term-mismatched evidence stays unverified. Resolver injection remains server-side only, and semester number is never evidence.
- Notifications run after commits and failures do not undo saved decisions/refunds. Text uses human student ID/name and term, not raw request IDs. Legacy display normalization preserves stored audit text. Durable delivery/outbox and cross-feature history are separate Member 5 work; do not send duplicate notifications from every caller.

## Payment (Member 9)

Code: `services/extraHoursPayments.js` (rules and the only payment writer), `services/paymentGateway.js` (gateways), `services/extraHoursDocuments.js` (receipts), `utils/extraHoursStatus.js` (derived status and request reference).

- **One writer.** `settlePayment` rechecks eligibility, builds the record with `buildExtraHoursFinancialRecord`, debits the wallet if chosen, adds the courses to `selectedCourses`, and sets the request to `paid`, all in one transaction. The amount always comes from the approved request. Without transactions it answers 503 and changes nothing.
- **Recheck.** The approved price stands. Eligibility, hours, publication and the draft are checked again before a checkout opens and inside the transaction. An unrelated draft save does not block payment; a draft that no longer fits, or is no longer a draft, gives 409 before money moves.
- **Attempts** are embedded in `ExtraHoursRequest.paymentAttempts`, so the request's version allows one open try at a time. A wallet payment is refused while a gateway try is open. No card field exists anywhere.
- **The gateway decides.** The browser's word is never used: `check` asks the gateway and saves the result once. A payment finished without coming back is applied by the next check. A captured payment that can't be applied, or whose amount differs, is refunded at the gateway and the try is closed as failed.
- **Failed is derived.** The stored status stays `awaiting_payment`, so the unresolved-request index, workflow labels and Req 81's blocking rule are unchanged. `settlementStatus` becomes `payment_failed` while the latest try is failed. A cancelled or expired try returns to `awaiting_payment`.
- **Gateways.** Stripe Checkout is the only gateway. A `sk_test_` `STRIPE_SECRET_KEY` is required; missing/live keys never fall back. Old pending local attempts are cancelled and can be retried on Stripe. Historical settled records remain intact.
- **Request IDs** are shown and searched as `EH-` plus the last eight characters (`requestReference`).
- **Documents.** A record is a receipt only when it has `paidAt`. Otherwise it is a deferred-payment confirmation, never called a receipt, and shows nothing due once cancelled.
- **Ownership and seats (shared with Members 3 and 6).** `applyCourseSessions` stamps `extraHoursRequest` on a new entry for a course a settled request paid for, so FR102 can remove it. A reversal now also releases the seats those sessions reserved (Req 76); before, they stayed taken.
- **Member 8's FR92** is the deferred writer; see the next section. Pay Now never accepts a deferred request (`assertPayable`).

## Installment confirmation (Member 8, FR92)

Code: `models/Installment.js`, `services/extraHoursDeferred.js` (rules and the only deferred writer). `activateCourses` and `checkStillApplies` are exported from Member 9's `extraHoursPayments.js` and shared unchanged; **Member 9 should review that export.**

- **Installment source (team decision pending).** No billing system existed, so `Installment` (student, academicTerm, sequence, unique reference, dueDate, status open/paid/cancelled) is a new local model. Nothing in the app creates installments yet: the registrar's process, or a seed, must. A request cannot be confirmed for a student/term with none. Teams may replace the source later; `findNextOpenInstallment` is the single lookup.
- **"Next installment"** is the earliest `open` installment of the request's term whose due date has not passed.
- **One writer.** `confirmDeferredInstallment` re-checks eligibility and the draft, picks the installment, saves the financial record (`paymentMethod: installment_ledger`, `deferredChargeReference: DEF-<request id>`), the outstanding `ExtraHoursInstallmentCharge`, the draft `selectedCourses` and the `deferred` request status with history, all in one transaction. Without transactions it answers 503 and changes nothing. The amount always comes from the approved request.
- **Idempotency.** A repeat on a `deferred` request replays. Unique indexes on request, record and reference stop a second charge.
- **Not atomic across systems.** The installment sits in the same database, so the transaction covers it. A future external billing system would need its own idempotency and rollback contract.
- **Reversal** is unchanged: cancelling an unpaid deferred record cancels the charge, revokes owned additions and never credits the wallet. It does not alter the `Installment`, which holds no balance.
- Request detail adds `deferred: { canConfirm, installment, blockedReason }` for the owning student; `settlementNextStep.available` is now true.

## UI agreement

Follow [ui-ux-agreement.md](../design/ui-ux-agreement.md) and existing shared controls/patterns. Light theme only; dark mode was explicitly removed on 2026-11-06.

Advisor creates/reviews extra hours inside student records. Coordinator/admin have student Extra hours tabs; coordinator has decision permission. Admin lands on Dashboard. Your work uses compact collapsed disclosures, pending-first rows, counts and arrows. Admin does not duplicate sidebar financial/student links; advisor combines override decisions/history and extra-hours updates. Notifications use the header bell. Advisor/coordinator Schedule asks for academic term first; explicit academicTermId links preserve context. Shared FormField descriptions provide helper spacing. No polling or permanent refresh control; load on navigation and retry failures. Constrained page roots are centered; tables/workspaces use available width.

## Who needs this agreement and what to explain

| Member | Read and discuss |
|---|---|
| 1 | This contract + architecture: draft selectedCourses/save/version rules, eligibility reuse, handover; no retired removal endpoint |
| 2 | Allowance (FR59), latest-outcome mandatory decisions, and the approved mandatory-removal evidence needed by the common service |
| 3 | Slot IDs, ownership markers, draft vs reserved seats, processed/review-ready reversal restrictions; coordinate activation with 8/9 |
| 4 | UI agreement: coordinator dashboard disclosures/counts/links, pending-first work; do not duplicate the extra-hours backend or sidebar entries |
| 5 | Request status/history and postcommit notifications; human IDs; failed delivery must not roll back commits; agree which owner sends each event |
| 7 | Schedule architecture: slot-change edits must respect versioning and extra-hours ownership; no direct unversioned overwrite of entries |
| 8 | FR92 installment confirmation: real installment identity, outstanding child charge, atomic activation; approved mandatory removal and processing boundaries |
| 9 | FR91 payment success/retry: provider idempotency, unsaved record factory, atomic activation, wallet refunds, immutable original references; reuse serializers for receipts/reports |
| 10 | Graduation evidence contract: verified identity/term/source/reference; no semester-based graduation guess |

Priority integration discussion: Members 1, 2, 3, 5, 8, 9 and 10. All frontend owners also follow the shared design agreement. This is a handoff checklist, not teammate sign-off.

## Testing and remaining limits

[README.md](../README.md) contains the ordered test scenario and existing evaluation accounts. The single local seed and server/test folder remain ignored by user preference; they are not available in a fresh clone. Synthetic settled records are fixtures, not payment-provider integration. [verification.md](verification.md) records actual dated runs, fixes and caveats. Installment confirmation (FR92) is implemented but has had only the checks recorded in [verification.md](verification.md); its installment source is a new local model awaiting team agreement. Approved mandatory-removal integration and durable notification delivery must not be described as completed here. Graduation evidence is now production code, but it remains unverified unless the same student has a recent accepted plan containing the requested term.
