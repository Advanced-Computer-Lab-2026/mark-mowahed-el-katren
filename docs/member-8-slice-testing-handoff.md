# Member 8 slice testing handoff

Updated 2026-11-25. This note carries context from the Member 8 implementation conversation into a fresh test-planning chat. Recheck the current source and Git status before relying on it; code and current requirements outrank this summary.

## Project and working context

- Project: GUC MET advising and scheduling app; React/Vite client, Express/Mongoose API, MongoDB.
- Developer: team Member 8, working Sprint 2 requirements on `feat/member-8-credit-hour-summary`.
- Current HEAD when this note was written: `2f70c40` (`finished req 103,108,115`). The working tree was clean at that point.
- Stay on this branch. Do not create/switch branches, reset, discard changes, commit, or push unless the user asks. Inspect `git status` first and preserve any new user work.
- Useful project sources: [Sprint 2 requirements](sprint-2-requirements.md), [architecture](architecture.md), [verification history](verification.md), [team ownership](team-ownership.md), [design implementation brief](../design/implementation-brief.md), [UI/UX agreement](../design/ui-ux-agreement.md), and [CLAUDE.md](../CLAUDE.md).
- The implementation brief calls for real API/browser verification and safe throwaway data. There is no committed server test suite. Be precise about what ran; don't treat an old report or successful build as proof of a current end-to-end journey.

## Slice status and test scope

| Slice | Requirements | Current code status | What has actually been verified for Member 8's work |
|---|---|---|---|
| 1 | Req 73, Req 71 | Implemented. Req 71 allows otherwise eligible electives through the same eligibility checks. Req 73 displays selected/allowed/extra/remaining credit hours in the advising draft editor. | Req 71 direct eligibility smoke check, server syntax check, client build and diff check passed. Req 73 client build passed. No live API or browser journey was run for these changes. |
| 2 | Req 40 (shared with Member 7) | Student slot-change submission and shared request-kind contract are implemented. | Syntax/smoke/Mongoose checks and client build were reported earlier. No live endpoint or browser journey was run; the user chose to defer testing. |
| 3 | Req 69 | Not implemented. Member 2's Req 64 removal-request model and creation flow are absent from this checkout. | No test cases can exercise a real removal request until the request contract/writer exists. Do not confuse `OverrideRequest` with mandatory-course removal. |
| 4 | Req 81 | Not implemented. Req 79 validation, Req 80 review-ready, Req 82 reopen, schedule activity history, slot changes, and extra-hours states exist. | No Req 81 processing tests yet. User decided that pending mandatory-course removal must block processing. |
| 5 | Req 103, 108, 115 | Req 103 reuses the existing graduation-plan editor and server validation. Reqs 108/115 were added to the existing exit-exam request model/Coordinator decision workflow. | Changed backend modules passed `node --check`, client build passed, and `git diff --check` passed. No live API/database/browser test was run. |

### Slice 1 specifics: Reqs 71 and 73

- `server/src/services/courseEligibility.js` is shared by draft eligibility, draft save/validation, and Req 83 extra-hours eligibility. Course type no longer rejects an otherwise eligible elective.
- The remaining eligibility rules still apply: active course, major scope, term season, not already passed, all prerequisites passed, recommended semester at or below the student's current semester, published offering in the selected term, and not already selected or mandatory.
- Important integration effect: eligible electives can now qualify for Req 83 extra-hours requests too. Test this shared behavior as well as the Req 71 draft list/add/save journey.
- `client/src/pages/advisingDrafts/DraftEditorPage.jsx` displays the four Req 73 totals. Selected and remaining respond to unsaved add/remove choices; allowed and extra come from the server response. Extra hours count only for paid/deferred requests. An unavailable allowance displays as unavailable.
- Suggested Req 71 cases: qualifying elective appears in the list and saves; each disqualifier above is excluded/refused server-side; mandatory elective is not addable; selected elective is not duplicated; another term/unpublished offering is refused; Req 83 preview handles a qualifying elective and still rejects each eligibility failure.
- Suggested Req 73 cases: initial values; adding/removing courses updates selected and remaining before save; assigned sessions don't double-count a course; allowed null; settled vs pending extra-hours requests; remaining can be negative and Req 79 reports the issue; values are correct after save/reload.

### Slice 2 specifics: Req 40

- Student route: `/student` dashboard and `/student/slot-changes` history. Request submission is only for an advising student while the schedule is `ready_for_student_review` and before the term deadline.
- The server derives student/course/component/current assigned slot; the student cannot directly change the slot. Optional preference note is allowed.
- Shared storage uses `OverrideRequest` with `requestKind: "slot_change"`; legacy override requests remain separate by kind and keep their prior behavior.
- Suggested cases: eligible request with and without note; wrong role/no token; draft/processed schedule; after deadline; unassigned component; wrong term/course; stale/concurrent submit; ensure schedule entries and seat counts do not change; existing override paths still work.

### Slice 3 specifics: Req 69 dependency

- There is no mandatory-course removal request model, request creation route, or Member 2 workflow in this checkout. Reqs 64-68 are also missing.
- `server/src/services/mandatoryCourses.js` is the shared transcript-based decision authority and documents the extension point for approved removal evidence. `OverrideRequest` is not the right model.
- Before Req 69 tests can be implemented, agree with Member 2 on the Req 64 request fields/statuses and how approval changes the mandatory-course decision. Approved removal must also update an unprocessed draft consistently; if assigned sessions are removed, seat counts need the existing session-assignment logic.

### Slice 4 specifics: Req 81 agreed blockers

Processing must call `validateAdvisingSchedule` / `hasBlockingIssues`, require review-ready state, record/increment `StudentSchedule.processedVersion`, and append a `processed` `ScheduleActivity` entry atomically. The existing architecture requires processing to use the slot-change version so a concurrent submission cannot race past processing.

Agreed processing blockers:

- Any pending slot-change request.
- Any pending mandatory-course removal request (explicitly confirmed by the user). This cannot be wired until the Req 64/69 model/status contract exists.
- Extra-hours requests in any unresolved model status: `pending`, `awaiting_payment_choice`, `awaiting_payment`, or `awaiting_deferred_confirmation`. Failed Pay Now attempts remain `awaiting_payment` and still block. `paid` and `deferred` are settled; terminal `rejected`, `withdrawn`, `cancelled`, and `refunded` requests do not themselves block.
- Req 92 installment confirmation is not implemented. Req 81 can block `awaiting_deferred_confirmation`; processing that relies on those hours remains blocked until Req 92 activates them.

Req 81 is officially listed as depending on Req 79, which exists. To implement the user's additional mandatory-removal blocker completely, first obtain the Req 64/69 persistence contract and writer. The other Req 81 contracts are already documented in `docs/architecture.md`.

Suggested cases: invalid draft blocked with Req 79 issues; correct/wrong schedule state; each blocker state and non-blocker state; pending slot change; pending removal; versions/history entry updated exactly once; parallel processing attempts; race between processing and slot-change submission; processed schedule visible to its own student; no new pre-processing slot-change submission after processing; transaction failure leaves schedule/history/request versions unchanged.

### Slice 5 specifics: Reqs 103, 108, 115

- **Req 103:** `server/src/controllers/graduationPlans.controller.js`, `server/src/services/graduationPlanning.js`, and `client/src/pages/graduationPlans/GraduationPlanEditorPage.jsx` already support draft creation/assignment and complete-plan submission. Submission rechecks remaining courses, term seasons, prerequisite order, per-term allowance, and an approved exit exam as a replacement for its exact failed course. Do not create a second graduation-plan model/editor. Verify the full workflow and identify any Req 103 gap before changing it.
- **Req 108:** Advisor entry point is the advising student's **Graduation plan** record section. The options and submission endpoints are:
  - `GET /api/exit-exam-requests/options/students/:studentId` — Advisor in the advising system.
  - `POST /api/exit-exam-requests` with `{ studentId, courseId, reason }` — Advisor in the advising system; creates `pending` request.
  - The server requires an active advising student, exactly one remaining failed course matching the request, and a 10-1000 character reason. Pending or approved requests for that course prevent another submission; a rejected request can be resubmitted.
  - Important rule to review: the Advisor's explanation and Coordinator review carry the reason the course cannot be placed; current code verifies the single remaining failed course but does not algorithmically prove every stated placement impossibility.
  - Submission notifies active Coordinators for Req 120.
- **Req 115:** `GET /api/exit-exam-requests/me` is advising-student-only and returns only that user's requests. `/student/graduation-plan` shows status, submitted date, Advisor explanation and Coordinator response, including when no accepted plan exists.
- Existing Req 109 decision APIs/UI are Coordinator-only, accept/reject with required response note/version, and are in the existing `ExitExamRequest` workflow.
- Suggested cases: exactly one remaining failed course, no failed course, multiple remaining failures, course mismatch, not-currently-remaining course, malformed/unknown/inactive student, reason boundaries, duplicate pending/approved, resubmission after rejection, Advisor outside advising system, race/duplicate submission, Coordinator decision still final, response note appears for owning student, another student/role cannot read it, empty request history, and student page with requests but no accepted plan.

## Test-data and environment safety

- Never run `npm run seed:evaluation` against the configured database. It clears/reseeds its target. Confirm `MONGO_URI` points to a disposable database first.
- Normal server startup calls `reseedOverrides()`, which deletes override requests. Do not start the API against a shared database just to test these changes.
- In the implementation session, no `mongod` command and no `mongodb-memory-server` package were available; recheck the fresh environment. Prefer an isolated replica set for transaction/concurrency cases. Do not install dependencies or modify seed data without the user's approval.
- No DB writes or seeds were performed for the changes summarized here. Do not claim end-to-end verification based on the syntax/build checks.

## Prompt for the next agent

> Read `docs/member-8-slice-testing-handoff.md`, then inspect current `git status`, requirements, implementation, and dated verification notes. I want test cases for Member 8's slices, not code changes yet. Produce a requirement-by-requirement matrix with setup/fixtures, action, expected UI/API result, negative/role/ownership/concurrency coverage, and safe cleanup. Separate cases that can be designed now from cases blocked by the missing Req 64/69 contract. Identify mismatches between this handoff and current code. Do not seed or connect to a database until I confirm it is disposable; do not commit, switch branches, or modify application code.
