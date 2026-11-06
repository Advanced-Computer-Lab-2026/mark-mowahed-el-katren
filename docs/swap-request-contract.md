# Whole-schedule swap request contract: Member 4 and Member 1

**Status: proposal, not yet agreed (2026-11-06).** Nothing here is built. Once Member 4 agrees, the agreed parts move into [architecture.md](architecture.md) and this note records the decisions.

Member 4's Req 35 creates swap requests and Req 37 completes them. Member 1's Reqs 38 and 39 list a student's own requests and withdraw an open one. Member 5's Req 36 lists the requests a student can complete, and Reqs 117 and 122 notify and count them. All of these need one model. Member 4 owns it; Member 1 builds against it.

## What exists today

- `GET /api/schedules/me/swap-options` (Req 34) returns the published groups in the student's term whose course-code set exactly matches theirs.
- `AcademicTerm.swapDeadline` exists and must be on or after the advising deadline.
- The labels `Swap Request Open`, `Swap Completed`, `Swap Withdrawn` and `Swap Expired` are already in `students.controller.js` and the client's `studentsShared.js`.
- `utils/workflowStatus.js` has no swap branch yet. A normal student with a schedule is always "Schedule Assigned".
- There is no swap-request model, route or screen.

## Proposed model: `SwapRequest`

One document per request, in a new `models/SwapRequest.js`. The current group and schedule are copied when the request is made, so the history in Req 38 still shows what was offered after a completed swap changes the live schedule.

| Field | Type | Notes |
|---|---|---|
| `requester` | ref User, required | A normal student, taken from the token, never the body. |
| `academicTerm` | ref AcademicTerm, required | From the requester's processed standard schedule. |
| `requesterSchedule` | ref StudentSchedule, required | The schedule at submission. Req 37 revalidates it. |
| `currentGroup` | `{ scheduleGroup, groupNumber, major, semester }` | Copied at submission. The student can't edit it. |
| `courseCodes` | [String], sorted | The exact course-code set. Reqs 36 and 37 match on it. |
| `currentSessions` | [{ courseCode, type, groupNumber, day, startTime, endTime, room }] | A copy of the complete current schedule, for display only. Live checks use the real schedule. |
| `desiredGroups` | [{ scheduleGroup, groupNumber, major, semester }], at least 1, no repeats | Each must be one of the student's swap options at submission. |
| `status` | `"open"` \| `"completed"` \| `"withdrawn"` | Default `"open"`. Expired is derived; see below. |
| `completedBy`, `completedAt` | ref User, Date; default null | Set by Req 37. |
| `completedIntoGroup` | `{ scheduleGroup, groupNumber }`, default null | The desired group the requester moved into. |
| `withdrawnAt` | Date, default null | Set by Req 39. |
| timestamps | | `createdAt` is the submission time. |

**Indexes:** a partial unique index on `{ requester, academicTerm }` where `status: "open"` enforces "only one active swap request" even when two submissions arrive at once. Add `{ academicTerm, status }` and `{ "desiredGroups.scheduleGroup", status }` for Req 36's lookups.

## Statuses and the Expired rule

Open → Completed (Req 37) · Open → Withdrawn (Req 39) · Open → Expired (when the swap deadline passes)

- **Expired is worked out, not stored.** A stored `"open"` request whose term's `swapDeadline` has passed reads as Expired everywhere. No scheduled job is needed, and it can never be wrong.
- A shared helper in `utils/swapRequests.js` returns the effective status, `effectiveSwapStatus(request, term)`, and its label. Every route, the dashboard and `workflowStatus.js` use it, so no two screens disagree.
- Completed, Withdrawn and Expired are final.
- **Every status change is one conditional update** on `{ _id, status: "open" }`, made after checking the deadline. If a completion and a withdrawal race, exactly one wins and the other gets a 409. Req 37 already needs a transaction; its status change belongs inside it.

## Routes and who builds them

Proposed base: `/api/swap-requests`, all `authenticate` + `requireRole("normal_student")`, mounted in `app.js` before `notFound`.

| Route | Req | Owner | Purpose |
|---|---|---|---|
| `POST /` | 35 | Member 4 | Submit with `{ desiredGroupIds }` before the deadline. |
| `POST /:id/complete` | 37 | Member 4 | Complete an eligible open request, swapping both students atomically. |
| `GET /mine` | 38 | Member 1 | My requests, newest first, with group details and effective status. |
| `PUT /:id/withdraw` | 39 | Member 1 | Withdraw my own open request. |
| `GET /eligible` | 36 | Member 5 | Open requests I can complete, without the requester's identity. |

Routes with a fixed path (`/mine`, `/eligible`) are registered before `/:id` routes.

## Member 1's routes in detail

### `GET /api/swap-requests/mine` (Req 38)

200 `{ requests: [{ _id, status, statusLabel, academicTerm, currentGroup, courseCodes, currentSessions, desiredGroups, createdAt, swapDeadline, completedAt, completedIntoGroup, withdrawnAt, canWithdraw }] }`. `status` is the effective one. It never includes the other student's identity.

### `PUT /api/swap-requests/:id/withdraw` (Req 39)

- 200 `{ message: "Your swap request was withdrawn.", request }`.
- 404 for a malformed or unknown ID, or another student's request, so other students' requests can't be discovered.
- 409 "This swap request was already completed." / "…already withdrawn." / "This swap request expired when the swap deadline passed."
- No notification, because the student did it themselves.

## Questions for Member 4, with recommendations

1. **Copy the current group and schedule onto the request, or always read them from the live schedule?** Copy them, as above. After a completed swap, the live schedule shows the new group, so history would otherwise show the wrong "from" group.
2. **Should the requester see who completed their swap?** No. Req 36 hides the requester from the other student, so the same privacy should apply in reverse. Show the group they moved into.
3. **What does Req 37 check against the desired groups?** The completer's current group must be in `desiredGroups`, still published, with the exact `courseCodes` set and both schedules processed in the same term, all rechecked inside the transaction.
4. **Where do the screens go?** On My schedule, with no new sidebar item. Member 4 adds "Request a swap" to the existing "See other groups" dialog. Member 1 adds a "Swap requests" section listing the student's requests with a Withdraw action. Member 5 adds the requests a student can complete in the same area.
5. **Who updates `workflowStatus.js` for normal students?** Member 4, as part of Req 122, using the shared helper: an open request is "Swap Request Open", and the latest final request gives "Swap Completed", "Swap Withdrawn" or "Swap Expired".
6. **Which notifications are sent?** Completing a swap notifies both students through `utils/notifyUser.js` (Member 5's Req 117 covers the wording). Submitting and withdrawing send none.

## Next step

Member 4 replies with any changes to the model, statuses or route names. Once agreed, the quickest path is a small first pull request from Member 4 with `SwapRequest.js`, the `utils/swapRequests.js` helper and the route file, plus a short section in [architecture.md](architecture.md). Then Req 35 and Reqs 38 and 39 can be built at the same time. Member 1 can open that first pull request for Member 4's review instead, but only with Member 4's agreement.
