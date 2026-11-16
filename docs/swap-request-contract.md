# Whole-schedule swap request contract: Member 4 and Member 1

**Status: proposal, not yet agreed (2026-11-06).** Nothing here is built. Once Member 4 agrees, the agreed parts move into [architecture.md](architecture.md) and this note records the decisions.

> **Update, 2026-11-07.** Member 4 accepts every proposal below unchanged, and the shared
> foundation is built: see [Agreed decisions and what was built](#agreed-decisions-and-what-was-built-2026-11-07)
> at the end. That section also records three points this proposal did not cover; Member 1
> acknowledged them on 2026-11-11 (see [Member 1's acknowledgment](#member-1s-acknowledgment-and-what-was-built-2026-11-11)).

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

---

## Agreed decisions and what was built (2026-11-07)

Member 4's reply. **All six questions above are accepted as proposed, with no changes to the
model, statuses or route names.** The shared foundation is built on
`feat/member-4-swap-requests` so Reqs 38 and 39 no longer wait on Req 35.

### Answers to the six questions

| # | Question | Decision |
|---|---|---|
| 1 | Snapshot or read live? | **Snapshot, as proposed.** Copies are display-only; every decision rechecks the live schedule. |
| 2 | Does the requester see who completed the swap? | **No, as proposed.** Only the group they moved into. Privacy is symmetric with Req 36. |
| 3 | What does Req 37 check? | **As proposed.** Completer's current group in `desiredGroups`, still published, exact `courseCodes` match, same term, both schedules processed, deadline not passed, all inside the transaction. |
| 4 | Where do the screens go? | **As proposed.** My schedule, no new sidebar item. Member 4 extends the existing "See other groups" dialog in `StudentDashboard.jsx`. |
| 5 | Who updates `workflowStatus.js`? | **Member 4, under Req 122**, not in this slice, so the shared file is touched once. |
| 6 | Which notifications? | **As proposed.** Completion notifies both students through `notifyUser`; submitting and withdrawing notify nobody. `Notification.type` is a free string, so no model change. |

### Three points the proposal did not cover

Member 1 should read these: the first one changes what Req 38 displays.

1. **The completer's own open request.** If a student with an open request completes
   someone else's, their group changes and their own request can never be fulfilled.
   It is **closed in the same transaction** as `withdrawn`, with a new additive field
   `withdrawnReason: "completed_other_swap"` (Req 39 sets `"student"`). This reuses a final
   status Member 1 already handles. Req 38 may use the reason to explain a withdrawal the
   student did not perform. A separate `superseded` status was rejected as a fourth state
   for Members 1 and 5 to handle for little gain.
2. **Req 30 can invalidate an open request.** A coordinator may reassign a normal student at
   any time, leaving `currentGroup` stale and the course set possibly wrong. **Req 37
   compares the requester's live group against the snapshot and returns 409 when they
   differ.** Req 30 itself is not changed, since it belongs to another member.
3. **Capacity is conserved, so no seat arithmetic runs.** A completion exchanges the two
   students' `entries` and `scheduleGroup` **wholesale** rather than rebuilding each from a
   group template. Every slot's `assignedCount` is therefore unchanged by construction, and
   "no partial swap" and "neither student's subjects change" become structural instead of
   checked.

### What is on the branch

| File | Contents |
|---|---|
| `server/src/models/SwapRequest.js` | The model exactly as proposed, plus `withdrawnReason`. Exports `SWAP_REQUEST_STATUSES` and `SWAP_WITHDRAWAL_REASONS`. |
| `server/src/utils/swapRequests.js` | `effectiveSwapStatus`, `isSwapDeadlinePassed`, `swapStatusLabel`, `isSwapRequestActionable`, `swapRequestConflictMessage`, `SWAP_STATUS_LABELS`. |
| `server/src/routes/swapRequests.routes.js` | Router mounted at `/api/swap-requests` with `authenticate` + `requireRole("normal_student")` applied once. No handler yet. |
| `server/src/app.js` | One mount line, so no one else needs to edit it. |

**Indexes created:** partial unique `{requester, academicTerm}` where `status: "open"`;
`{academicTerm, status}` and `{"desiredGroups.scheduleGroup", status}` for Req 36;
`{requester, createdAt: -1}` for Req 38.

### Notes for Member 1 building Reqs 38 and 39

- **Read status through the helper, never `request.status`.** `effectiveSwapStatus(request, term)`
  needs the request's `AcademicTerm` populated or loaded; without it, it returns the stored
  status and will never report `expired`.
- `swapRequestConflictMessage(effectiveStatus)` returns the exact 409 sentences this
  proposal specified for Req 39, so withdrawing and completing refuse a stale tab in the
  same words. It returns `null` while the request is still actionable.
- Withdrawal should be **one conditional update** on `{_id, requester, status: "open"}` after
  checking the deadline, so a withdrawal racing a completion loses cleanly with a 409.
- Set `withdrawnReason: "student"` for Req 39.
- The route file has a marked place for fixed paths: register `/mine` **above** the `/:id`
  marker, or Express will match `mine` as an id.
- Returning another student's request as 404 rather than 403, as this proposal specifies,
  keeps other students' requests undiscoverable. The `requester` filter belongs in the query.


---

## Member 1's acknowledgment and what was built (2026-11-11)

Member 1 accepts Member 4's three additional points without changes, and has built Reqs 38 and 39
against the merged model. The contract is in [architecture.md](architecture.md).

- **`completed_other_swap`:** Req 38 shows it as "Closed automatically when you completed another
  student's swap", so it does not read as a withdrawal the student made.
- **Req 30 staleness and wholesale exchange:** no effect on Reqs 38 or 39.

**One addition to the agreed `GET /mine` shape.** Req 38's text says "submitted *or completed*"
requests, so the response is `{ requests, completedByMe }`. `requests` is unchanged from the
proposal. `completedByMe` lists the requests the student completed for someone else, through the
same `serializeSwapRequest`, so neither student's identity is sent. There, `currentGroup` is the
group the viewer moved into and `completedIntoGroup` the group they left.

**One change in Member 4's dialog**, agreed with the user: "See other groups" now also loads
`/mine`, and while the student has an open request in that term it explains that it must be
withdrawn instead of offering a submit that Req 35 would refuse. A successful submit refreshes
the new Swap requests card. Nothing else in the dialog changed.

**For Member 4:** `/mine` queries `completedBy`, which has no index. That is fine at today's size;
add `{ completedBy: 1, status: 1 }` to the model if the collection grows.

---

## Member 5's Req 36 implementation (2026-11-15)

`GET /api/swap-requests/eligible?academicTermId=<id>` is mounted before parameter routes on
the shared router. It returns only open, not-expired requests for which the signed-in normal
student's processed standard schedule still qualifies. Candidate eligibility is checked
against live schedules and published groups; stale requests are omitted and Req 37 remains the
final atomic check. The response reuses `serializeSwapRequest`, so it does not expose the
requester or completer identity.

The eligible requests are displayed in the existing **Swap requests** card on My Schedule,
separate from the **See other groups** dialog used to submit a request. The student can review
the requester's complete session snapshot and desired groups, then complete Req 37 after
confirmation. No new sidebar destination or model was added. Runtime/API and browser
verification remain pending.
