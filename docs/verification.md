# Verification and unresolved questions

## `seed:evaluation` covers every standalone feature seed (2026-12-12)

`seed:evaluation` used to run only `seed`, `seed:courses` and `seed:transcripts`. That left no
data for carpooling, swap alerts, a pending extra-hours handover case, payments (Member 9) or the
Member 2 scenarios. It now also runs `seed-member2`, `seed-member9`, `seed-demo-students`,
`seed-scheduling-preferences` and `seed-member8`. New scripts `seed:member9` and
`seed:demo-students` were added. The step order and the feature accounts are in README.

Checked on a throwaway database (`m3_chain_test`, dropped afterwards):
- **Order:** with preferences before demo students, `seed-demo-students` failed ("Spring 2026/2027
  already has offerings"). In the final order all eight steps exited 0, both on an empty database
  and again on the same database. `npm run seed:evaluation` itself passed the `--yes` flags
  through (exit 0, no dry runs).
- **24 of 24 feature checks over HTTP** (API on port 5056):
  - 13 accounts across all features signed in.
  - **Handover:** Mina reassigned `m9.pending` from Ahmed to Omar. Omar opened the handover with
    the pending extra-hours request and Ahmed as submitter, and had the assignment notification.
  - **Swap alerts:** `sem5.cs.a` saved a watch for group 2, and `sem5.cs.b` opened a 2 → 1 request
    (201). The first student got exactly one `swap_watch_match` alert.
  - **Carpool:** two rides on 2026-12-22, a 07:45 morning ride with 2 seats and a 14:30 return
    with 1 seat.
  - **Advisor AI:** Yara was visible to `ai.advisor`.
  - **Messaging:** Laila had her 5 conversations.
- **Not included:** `seed-sprint2.js`. Its guard refuses `university_scheduling` and it runs once
  per database. Its `s2.*` Sprint 2 QA scenarios still need `evaluation:prepare` /
  `evaluation:start`, and that compact roster has no carpool, `msg.*` or `ai.*` students. Neither
  setup alone holds every account; this is a team decision about the evaluation build.

## Direct messaging demo seed (Sprint 3, Member 3, 2026-12-12)

New: `server/src/seed/seed-messaging.js` (`npm run seed:messaging`, dry run by default, `--yes`,
`--remove`). `seed.js` calls it after the Advisor AI demo, and first clears every conversation,
direct message, block, report and `direct_message` notification, because it replaces all users.
The seed writes documents in the API's shapes and sends no email. Accounts are listed in README.

Checked on a throwaway database (`m3_seed_test`, dropped afterwards):
- **The chain:** `npm run seed:evaluation` (seed, courses, transcripts) completed.
- **24 of 24 checks** through the API on port 5056, plus two screenshots:
  - All demo accounts and Mina and Nadia signed in. Hana (deactivated) was refused with 403.
  - Laila had 5 conversations: 1 unread (Nadia), Omar "blocked by me", and Hana inactive
    (`canSend: false`). The study chat had 100 messages with more to load.
  - Tarek had Laila's question unread, and his bell and Laila's each showed 1. Omar saw he was
    blocked. Rana saw only her chat with Tarek and was refused Laila and Tarek's conversation (404).
  - Reports: 1 waiting (Omar's threat, reporter shown as an advising student) and 1 dismissed.
  - Laila's Sent was empty.
  - The live steps worked on the seeded data: Tarek's reply was 201 and Omar's send was 403.
- **Then run on the local development database** (`university_scheduling`) with the user's confirmation. A read-only check found the same state: Laila (Nadia 1 new, Omar blocked, Hana inactive), Tarek (Laila 1 new) and the reports (1 waiting, 1 dismissed).

## Direct messaging: administrators and full regression (Sprint 3, Member 3 UI, 2026-12-12)

Changes:
- `navigation.js`: Messages added to the administrator's sidebar and to the mailbox tab's roles.
- **Defect found and fixed:** the New conversation dialog stayed open over the conversation it had
  just opened, because `MailboxLayout` owns it and stays mounted. It covered **Send** (checked at
  1440×900 and 1920×1080). `NewConversationDialog` now closes before navigating. The step 2 check
  only looked at the address, so it missed this.
- `npm run build` passed.

Checked through the UI in headless Edge, each person in a separate browser context, against a
throwaway database (`m3_ui_test`, `seed.js` only, server restarted after each reset so indexes
exist; dropped afterwards). The API was on port 5056 and Vite on 5181. 29 of 31 checks passed,
and both failures were rechecked:

- **Sidebar:** for a normal student, an advising student, an advisor, the coordinator and the
  administrator, **Messages** in the sidebar opened the Inbox. The administrator's tabs were Inbox,
  Sent, Conversations and Reports, with no **New message** and the sidebar item highlighted.
- **The team's demo journey:**
  - Maya started a conversation with Nadia (administrator) and wrote to her. Nadia saw
    "Conversations 1" and the bell, replied, and started a conversation with Mariam, an advisor
    with no link to either.
  - After a refresh Maya's tab still said 1, and Mariam saw Nadia's message as "1 new".
  - Karim got "This conversation was not found." (API 404).
  - Maya reported Nadia's reply and blocked her. Nadia's view had no box and said why, and her
    reply through the API was 403, while her conversation with Mariam still worked.
  - The coordinator saw the report, with Maya as "Advising student".
- **Mailbox regression:**
  - The coordinator's broadcast to all advising students asked "Send this message to 10 people?",
    and Sent listed only it.
  - Maya's private reply showed "Reply sent". Her Sent had the reply only, with no direct
    messages, and the coordinator's Inbox showed it unread.
  - **Mark all as read** emptied the bell, and `/notifications` still redirected.
- **The two failures:**
  - The sent-record check ran before that page loaded. Opened directly, it showed the subject, the
    text and "10 people".
  - A console 404 for `/api/schedules/me` came from the normal student's home page, which handles
    "no schedule yet". It is unrelated to messaging.
- **Earlier runs also failed because of the checks themselves:** a click before the header button
  rendered, and pages sharing one browser's storage so a reload signed in as someone else.
- **Not checked:** the local development database, real email delivery, keyboard-only use, and
  widths below 1280 (at 1280×720 **Send** is below the fold until the page scrolls).

## Blocking, reporting and the staff Reports tab (Sprint 3, Member 3 UI, 2026-12-12)

New: `ReportMessageDialog.jsx` and `ReportsPage.jsx` in `client/src/pages/messages/`.
Edited:
- **Client:** `ConversationThread` (Block/Unblock, flags), `MailboxLayout` (staff Reports tab and
  count), `messagesShared.js`, `Messages.css`, `App.jsx` (the route, for coordinators and
  administrators), `navigation.js` (page title) and `actionFeedback.js` (popups for block,
  unblock, report and review).
- **Server:** the reports endpoint now also returns the people's `studentType`.

`npm run build` passed.

Checked against a throwaway database (`m3_ui_test`, `seed.js` only; dropped afterwards), API on
port 5056, Vite on 5181, headless Edge at 1440×900. Ahmed and Maya, and Maya and Nadia, had
messages. 27 of 28 checks passed on the first run, and the 3 follow-up checks passed:

- **Block/unblock:**
  - **Block** asked "Block Ahmed Advisor?" with Cancel focused, and Cancel changed nothing.
  - Blocking showed "Person blocked", the warning with "Unblock them above", the "You blocked this
    person" badge and an **Unblock** button. Ahmed's send was refused (403).
  - **Unblock** showed "Person unblocked" and brought the box back, and Ahmed could send again.
- **Report:**
  - Flags appeared only on Ahmed's messages. The dialog quoted the message and focused the reason,
    and an empty reason was refused.
  - Reporting showed "Message reported to staff" and the message then said "Reported".
  - After a refresh, a second report closed with "already reported" and showed "Reported".
- **Who sees Reports:** students and advisors had no Reports tab. A student opening
  `/messages/reports` saw "You don't have access to this page" and no report request was made. The
  first check expected a redirect, which isn't how `ProtectedRoute` works.
- **Count:** an administrator's own report raised the tab to "Reports 2", and the coordinator saw
  the same.
- **The list:** oldest first. It showed Ahmed's reported message, Maya as reporter, her reason and
  "Waiting", and not the rest of the conversation.
- **Review:** **Mark reviewed** with a note showed "Report marked as reviewed" and left one report
  with "Reports 1". When Nadia dismissed the last one through the API while Mina's dialog was
  open, Mina's decision got 409, the dialog closed, the list said "No reports waiting" and the
  count went.
- **Filters:** **Reviewed** stayed after a refresh and showed "Reviewed by Mina Coordinator" with
  the note. **All** showed the dismissal by Nadia. Dark mode was checked.
- **Found and fixed:** report people lacked `studentType`, so Maya showed as "Student". After the
  fix the API returns `studentType: "advising"`. The screenshots predate the fix.
- **Console:** apart from the refusals caused on purpose (403, 409) and `favicon.ico`, there were
  no errors.
- **Not checked:** the sender's view of being blocked beyond the existing warning, keyboard-only
  use, widths below 1440, and the local development database.

## Conversation unread counts and links (Sprint 3, Member 3 UI, 2026-12-12)

The user decided that reading a conversation also reads its Inbox notifications, and that a direct
message in the bell opens its conversation. Changes:
- **Server:** `markConversationRead` in `advisingMessages.controller.js` marks the caller's unread
  `direct_message` notifications for that conversation read in the same transaction, and returns
  `notificationsRead`.
- **Client:** `MailboxLayout` loads the conversation list once for the tab count and the page.
  `CONVERSATIONS_CHANGED_EVENT` was added. `relatedLink` and `relatedLinkLabel` handle
  `Conversation`. `NotificationBell` opens direct messages in their conversation.
  `ConversationThread` announces reads.
- `npm run build` passed.

Checked against a throwaway database (`m3_ui_test`, `seed.js` only; dropped afterwards), API on
port 5056, Vite on 5181, headless Edge at 1440×900. 25 of 26 checks passed:

- **API:** Maya had 3 unread direct-message notifications. Reading Ahmed's conversation returned
  `notificationsRead: 2` and left Karim's notification and Nadia's bell untouched. Reading again
  returned 0, and an outsider still got 404.
- **Tab and bell:** on Inbox the tab showed a teal "1" (screen-reader text "(1 unread)") and the
  bell showed 2. The bell popup's direct message opened Ahmed's conversation. The bell went to 0,
  the tab count disappeared and no popup appeared, and all of this held after a refresh.
- **Inbox:** an Inbox direct message read "Direct message", had no Reply, didn't contain the
  private text, and its **Open conversation** opened Karim's conversation with the message.
- **Conversations list:** opening a conversation from the list took the bell from 1 to 0.
- **Arriving while on Inbox:** a message sent while Maya was on Inbox brought the tab count back
  within the bell's one-minute check.
- **Regression:** a coordinator's ordinary message in the bell still opened in the Inbox.
- **The one failure** was the check reading the screen-reader text as visible text; the
  screenshot shows "Conversations" with a teal 1.
- **Known gap:** the notification is written just after the send transaction. If the reader's page
  reads the conversation in that instant (its 15-second check), that one notification stays
  unread. Opening it from the bell still reads it.
- **Not checked:** the local development database, or several open tabs at once.

## Conversation page (Sprint 3, Member 3 UI, 2026-12-12)

New: `client/src/pages/messages/ConversationThread.jsx` at `/messages/conversations/:conversationId`.
Also edited: `App.jsx` (route), `actionFeedback.js` ("Message sent") and `Messages.css`.
`npm run build` passed.

Checked in headless Edge against a throwaway database (`m3_ui_test`, `seed.js` only; dropped
afterwards), API on port 5056 and Vite on 5181. Data was made through the API: Maya wrote to Nadia
and to Mariam, and Mariam then blocked her. Ahmed wrote Maya two messages, and Karim wrote her 105.
31 of 33 checks passed. Both failures were mistakes in the checks; both cases passed when rechecked
correctly.

- **Opening:** from the Unread list, Ahmed's row opened the page with the Conversations tab still
  underlined. The header said "Ahmed Advisor" and "Advisor · email". The two messages came
  oldest first with line breaks kept, and the server's unread count became 0 with no popup.
- **Sending:**
  - An empty send said "Write a message."
  - **Send** added the message at the end as "You", emptied the box, kept focus and showed
    "Message sent". Ahmed's unread became 1.
  - Ctrl+Enter also sent, and the view stayed at the newest message.
- **Live updates:** a message Ahmed sent while the page was open appeared without a refresh and
  was marked read.
- **Back:** **Back to conversations** returned to `?filter=unread`, which then said "You're all
  caught up".
- **Blocked:** with Mariam's block there was no box, a warning explained why, and the header had
  a "Messages are blocked" badge. When Nadia blocked Maya while her page was open, the send was
  refused with the red popup and the page switched to the warning.
- **Long conversation:** Karim's showed the newest 100, scrolled to the end. After scrolling to
  the top, **Load earlier messages** added the other 5, the button went away, and the first
  visible message stayed put (56.0 px before and after). All 105 were in order. The first run
  measured before Puppeteer's click scrolled the list, so it was rechecked without that scroll.
- **Not a participant:** Karim opening Maya and Nadia's address saw "This conversation was not
  found." and a link back.
- **Administrator:** Nadia replied (Maya's unread became 1). At 1280×720 there was no sideways
  scrolling; the box is below the fold until the page scrolls. Dark mode was checked once colors
  had settled.
- **Console:** the only errors were the 403 and 404 the checks caused on purpose; the first run
  wrongly counted them as failures.
- **Not checked:** keyboard-only use with a screen reader (the list uses `role="log"`), widths
  below 1280, the local development database, and email.

## Conversations tab (Sprint 3, Member 3 UI, 2026-12-12)

New: `ConversationsPage.jsx` and `NewConversationDialog.jsx` in `client/src/pages/messages/`;
`MailboxLayout`, `messagesShared.js`, `Messages.css`, `App.jsx`, `navigation.js` (page title) and
`actionFeedback.js` ("Conversation opened") edited. `npm run build` passed.

Checked in headless Edge at 1440×900 against a throwaway database (`m3_ui_test`, `seed.js` only)
with the API on port 5056 and Vite on 5181. Data was made through the API: Maya wrote to Nadia,
Ahmed wrote to Maya twice, and Mariam blocked Maya. 24 of 25 checks passed on fresh data:

- Tabs read Inbox, Sent, Conversations, with Conversations underlined. Rows came newest first.
  Ahmed's row was highlighted with "2 new", Mariam's said "Messages are blocked" in red, and
  Nadia's started "You:" with the tag "Administrator".
- **Unread (1)** left one row, the filter was in the address, and the row and its count survived
  a refresh.
- **New conversation**: the search had focus, a hint showed before typing, "nadia" found Nadia
  with role and email, and **Message** opened Maya and Nadia's existing conversation with the green
  "Conversation opened" popup. An unmatched search said so. The first Escape cleared the search
  and the second closed the dialog. Karim's empty state offered the same button.
- The Inbox header still offers **New message**. Nadia (administrator), by address, saw Maya's
  conversation with "1 new" and had **New conversation**. A dark-mode screenshot was taken.
- **The one failure** was a console 404 for `favicon.ico` from the Vite dev server, which
  predates this change.
- **Not checked:** the conversation page (it shows "Page not found" until step 3), widths other
  than 1440, keyboard-only use of the list, and the local development database.

## Direct messaging API (Sprint 3, Member 9 backend; checked for the Member 3 UI, 2026-12-11)

Member 9's endpoints from PR #91 were checked over HTTP before any screens were built. The API ran
on a spare port (5056) against a throwaway database (`m9_msg_test`, seeded with `seed.js` only)
on the local replica set, and the database was dropped afterwards. Real email was off. The check
scripts were kept outside the repository. The browser was not used; no client screen calls these
endpoints yet.

- **First run: 73 of 75 checks passed, plus a separate deactivation check.** One failure was an
  error in the check itself (paging returned the right messages). Two real defects:
  1. `GET /api/messages` (Sent) listed direct messages, all with the subject "Direct message",
     and `GET /api/messages/:id` opened them.
  2. When the peer was deactivated, the thread and list still said `canSend: true`, but sending
     returned 409. The person record has no `isActive`, so a client could not know.
- **Fixed in `advisingMessages.controller.js`:** Sent and sent detail now exclude
  `audience: "direct"`; the list, thread and open responses add `peerActive`, and `canSend` also
  requires it. Contract updated in [architecture.md](architecture.md#direct-conversations-across-roles-sprint-3-member-9-api-member-3-ui).
- **Second run on a fresh database: 87 of 87 passed.**
  - **People search:** 401 without a token, 400 for one character, a student finds the
    administrator, the caller is excluded, at most 20 results, no password or token fields.
  - **Opening:** 201 then 200 with the same thread from either side; three parallel opens give
    one thread; self 400, malformed ID 400, unknown ID 404.
  - **Sending:** body trimmed; blank and 2001 characters are 400, 2000 is 201; the
    `direct_message` notification links to the conversation and leaves out the body.
  - **Unread:** only the recipient's count rises; six parallel sends counted 6; mark read gives 0,
    which persists, and leaves the other participant's count alone; opening a thread doesn't mark
    it read.
  - **Membership:** a third user gets 404 for read, send and mark read, and doesn't see the
    thread in their list.
  - **History:** chronological; `limit` and `before` page correctly; a `before` ID from another
    thread is 404.
  - **Blocking:** self 400; 201 then 200; both sides get 403 on send; history stays readable
    with both flags and `canSend: false`; other threads are unaffected; unblock 200 then 404.
  - **Reports:** own message 400, blank reason 400, outsider 404, duplicate 409; students and
    advisors get 403 for the queue and review; coordinator reviews (200), a second decision is
    409; the administrator sees the reviewer in `status=all`.
  - **Deactivated peer:** hidden from search; a new thread is 404 and sending is 409; the thread
    stays readable with `peerActive: false` and `canSend: false`; after reactivation both are
    true again.
  - **Mailbox regression:** coordinator message to selected people and the private reply still
    work; Sent keeps the reply and has no direct messages; administrators still can't broadcast
    (403).
- **Not checked:** email delivery and content (mail was off), and behavior on a standalone
  MongoDB without a replica set (transactions need one).

## Advisor schedule examples (Sprint 3, Member 1, 2026-12-10)

New: `services/scheduleSuggestions.js`, `controllers/scheduleSuggestions.controller.js` and
`POST /api/advising-schedules/:scheduleId/suggestions`; `validatePreferenceItems` is now exported
from the scheduling-preferences controller. Contract: [architecture.md](architecture.md#advisor-schedule-examples-sprint-3-member-1-backend-language-model-and-screens-by-member-10-2026-12-10).

Checked over HTTP against a disposable in-memory MongoDB seeded with the evaluation seed list
(seed.js through seed-sprint2.js), with the API connected to it. Scripts were kept outside the
repository; nothing touched `server/.evaluation` or a shared database.

- All 7 open seeded drafts answered 200 in 51–191 ms. Six returned examples within the allowance;
  the invalid draft returned `noFit` naming the unpublished QA 105.
- A request preference ("Saturday off", priority 1) produced examples without Saturday; added
  courses that meet on Saturday in every group were listed in `courseSet.leftOut` with the reason.
  An avoided Sunday 08:00–10:00 range moved the example that meets it to the top.
- A preview left the draft's `updatedAt`, courses and sessions unchanged.
- Example 1 applied through `PUT /:scheduleId` and seven session-assignment calls; the saved draft
  then had 0 blocking validation issues.
- Filling one QA 101 lecture group removed it from every example; filling all five returned no
  examples and "Every lecture group of QA 101 is full (groups 1, 2, LAST, FULL and CLASH)."
- Refusals: no token 401, student 403, invalid/unknown draft ID 404, unknown body field, bad
  `limit`, non-boolean flag, invalid preference day and non-array preferences 400. Coordinator 200.

Full regression: `npm run evaluation:check` passed all **23/23** compact-roster HTTP checks,
including draft create, ready/process, swaps and payments.

**Not verified:** the "always clash" explanation (no seeded pair clashes in every group), a
bachelor-project draft, and any browser screen (Member 10's interface does not exist yet). The
seeded offerings mostly have one group per session type, so many drafts yield only one or two
distinct examples; the presentation needs a fixture with several groups per course.

## Swap alert controls and alert destination (Sprint 3, Member 7, 2026-12-10)

New: `/api/swap-requests/watches` (list, create, edit, cancel), `GET /api/swap-requests/:id/alert`,
the Swap alerts part of the Swap requests card and the `/student?swapRequest=<id>` alert link.
Req 36's live eligibility filter was extracted unchanged into `filterEligibleSwapRequests` so the
alert destination shares it. Contract in [architecture.md](architecture.md#watch-controls-and-alert-destination-sprint-3-member-7-2026-12-10).

The focused ignored suite `server/test/swap-watch-member7.test.mjs` passed (**35 HTTP checks**)
against the real Express app and a disposable MongoDB 7.0.24 replica set seeded with the
evaluation fixtures, mail captured. It verified:

- role guard (advisor 403, anonymous 401) and an empty list before any watch;
- body validation, refusal of the student's own group, a group with different courses and a
  student with no eligible group; one active watch per term;
- creating a watch with zero matches; another student's edit/cancel answers 404;
- a matching request alerts the watcher once, without names; the alert opens as available,
  without `requester`, and answers 404 to a student who was not alerted;
- editing re-evaluates (`matchesNow: 1`) without a second alert;
- a withdrawn request still opens from its alert with `available: false` and a reason;
- cancel stops alerts, a second cancel or an edit of a cancelled watch is 409, and a new watch
  keeps the cancelled one as history and alerts an already-open request at once;
- completing from the alert, after which the alert reads completed and the watch reads
  `needs_update`; editing it refreshes its snapshots to the new group;
- Req 36's eligible list still answers after the refactor.

Full regression the same day: `npm run evaluation:check` passed fixture integrity and all
**23/23** compact-roster HTTP checks, including swap submission, completion and withdrawal.
`npm run build` in `client/` passed.

**Not verified:** no browser check of the new card controls, dialog and alert panel was run in
this session; the screens were checked only by a successful build and source review.

## Personalized swap availability alerts (Sprint 3, Member 4, 2026-12-09)

New: `SwapWatch`, `swapWatchMatching.js`, request-driven evaluation after a successful
`POST /api/swap-requests`, and a watch-driven evaluation entry point for Member 7's future
create/edit endpoints. The model and matching contract are in [architecture.md](architecture.md#personalized-swap-availability-alerts-sprint-3-member-4-backend).

The focused ignored suite `server/test/swap-watch-sprint3.test.mjs` passed twice against the
real Express route and a disposable MongoDB 7.0.24 instance with captured mail. It verified:

- a 5CS1 watch for 5CS2 receives an anonymous alert when 5CS2 opens a request accepting 5CS1;
- one active watch per student/term, cancellation history and replacement after cancellation;
- exact live course sets, both group directions, the original schedule IDs, processed standard
  schedules, active watchers, published groups, an open deadline and an open request;
- no match after a wrong subject set, live group reassignment, deactivation, reversed group
  mismatch, deadline expiry, watch cancellation or request withdrawal;
- no student name or email in the stored alert, and the expected request resource link fields;
- a real concurrent request-driven/watch-driven race creates exactly one notification, while
  subsequent evaluations report the same recipient/request pair as a duplicate.

Full regression: `npm run evaluation:check` passed fixture integrity (32 users, 271 offerings,
23 schedules) and all **23/23** compact-roster HTTP checks, including existing swap submission,
completion and withdrawal. The disposable database was removed; persistent evaluation records
and real email, Stripe and Google providers were not touched.

**Not in Member 4's slice:** watch endpoints, frontend controls and direct notification
destination are still Member 7's work. No browser claim is made for those controls.

## Carpooling backend (Sprint 3, Member 2, 2026-12-07)

New: `RideOffer`, `RideBooking`, `RideRequest`, `/api/carpool` (contract in [carpool-contract.md](carpool-contract.md)). No existing route, model or screen changed apart from mounting the router in `app.js` and naming the new actions in `client/src/api/actionFeedback.js`.

**Verified: 30 of 30 automated HTTP tests passed** (`server/test/carpool.test.mjs`, ignored), against the real app on a throwaway single-node replica set (port 27018, deleted afterwards), with mail on the offline capture transport:

- **Access:** 401 without a token; 403 for an advisor and a coordinator. Pickup areas and directions are listed.
- **Offering:** impossible, past and too-far dates, 0 or 7 seats, seats sent as text, unknown areas or directions, bad times and over-long notes are 400. "Repeat weekly" makes one ride per week with a shared `seriesId`; an until-date before the first date and more than 16 dates are refused. A second ride on the same day and direction is 409 and names the date; the other direction is accepted.
- **Browsing:** filters by date, direction and area work; your own rides are excluded; driver emails are hidden.
- **Seats:** a request is 201 `pending` and notifies the driver; requesting your own ride is 400 and a duplicate 409. Only the driver decides (passenger 403, stranger 404). Approval takes a seat, notifies the passenger with the driver's email, and then shows emails both ways; approving twice is 409. Rejection notifies the passenger. Leaving an approved seat frees it and notifies the driver.
- **Last seat:** two approvals at once for one seat give exactly one 200 and one 409 ("No seats are left"). A stress check of four approvals at once for two seats, over five rounds, gave exactly two winners and `seatsTaken` 2 every round.
- **One seat per journey:** a passenger with a seat can't request another for the same day and direction; a seat elsewhere closes their other requests as `matched_elsewhere`, which can no longer be approved; a driver can't take a seat on a journey they drive.
- **"I need a ride":** a backwards window and a past date are 400, a duplicate 409, and a driver can't post for a journey they drive. Drivers see others' posts without emails. Inviting needs the driver's own ride on the same day and direction (another day 400, another driver's ride 404, yourself 400, twice 409) and notifies the student. Accepting takes the seat, matches the post and exchanges emails; a matched post can't be cancelled. Declining and a driver taking back an invitation each notify the other side. Cancelling an open post closes its unanswered invitations. A direct booking also matches the student's open post, and leaving reopens it.
- **Cancelling a ride** closes its bookings, sets `seatsTaken` to 0, reopens matched posts and tells passengers the reason; cancelling twice is 409 and a non-driver gets 404. A cancelled ride stays readable only by its driver and former passengers.
- The existing `swap-slice-a.test.mjs` suite still passes (47/47) with the new router mounted.

**Not checked:** no screens exist yet (Member 8), so there was no browser check. Real email delivery wasn't checked: mail went to the capture transport.

## Evaluation seed and the D02 weekly-meetings rule (2026-11-27)

Draft validation now requires a session group to meet as often as the hours need (2 hours = one weekly meeting; MATH 301's 4 lecture hours are two lectures). Two seeds still created one meeting per type:

- `seed-member2.js` (`ensureOpenDemoOfferings`, rooms `M2-…`) gave every real course one lecture, tutorial and lab in group 1, so MATH 301 and similar courses showed "needs two lectures a week, but lecture group 1 has one". **Fixed:** group 1 now gets the meetings its hours need, using the same rule as `seed-demo-students.js`.
- `seed-sprint2.js` gave the synthetic credit-hour courses QA 110–113 one meeting. **Fixed:** extra meetings are added in the evening (a separate hour per type), leaving every existing QA meeting where it was.
- Audit on a disposable copy of the full evaluation seed (`server/test/seed-meetings-audit.local.mjs`, ignored): 271 offerings, 1,443 session groups. Before: 5 groups short (QA 110–113) besides the M2 courses the fix also covers; after: **0 short**.
- The persistent evaluation database was prepared before this rule and still has the old one-meeting groups. Fixing the seed does not change it; see "Open" below.

**Fixed: `evaluation:check` was failing** with "MandatoryCourseRemovalRequest: missing approved" (identically with and without the meeting fix). Commit 4c93a78 moved the approved removal fixture from Adam Fady (`m2.rem3fail`, kept in the 32-account roster) to Nour OverHours (`m2.rem158`, not kept), so compaction deleted it. The teammate's Nour fixture is kept; Adam again has a failed CHEMP 102 with an approved removal filed by his advisor, so the README's "approved/rejected history" is true and his pending MATH 103 and PHYS 101 cases are unchanged. After both seed fixes, `npm run evaluation:check` on a disposable database: fixture integrity passed (32 users, 15 advising, 10 normal, 271 offerings, 23 schedules) and **23/23 compact-roster HTTP checks passed**.

The persistent evaluation database is not changed by seed fixes. It gets them only through `npm run evaluation:reset`, which replaces all of its records; otherwise an administrator can add the missing meetings in the offering editor.

## UI/UX rubric pass, round 8: fixes and rehearsal (2026-11-27)

- Administrator overview: the setup checklist and dates now use the term open for advising, the same term as the page header (they named different terms before). Dashboards centre at wide widths (checked at 1885px). Section actions are small buttons ("Manage terms", "All records").
- Motion: page rise-in, dashboard stagger, arrow nudges, account menu. Probe: 4 staggered section animations on the coordinator overview; `motion-page-in` running immediately after navigating to Students.
- Rehearsal on a fresh disposable sandbox with the evaluation accounts: **26/26 workflow steps pass** (course exception, slot change, exit-exam rejection, plan return, extra hours to a wallet receipt, mark ready, process, draft creation, mandatory removal, refund, course creation and search, swap withdrawal, notification link, calendar state). Full 95-route sweep: no console errors, page overflow or raw values (two flagged links are inside closed disclosures).
- The persistent evaluation database and its running servers on 5002/5173 were not touched in any round. Server changes reach them only after `evaluation:start` is restarted.

## UI/UX rubric pass, round 6: requirements through the UI (2026-11-27)

Disposable sandbox only; scripted browser flows in `server/test/uiux-flows.local.mjs` (ignored). Each step checked the outcome text on the page.

| Flow | Result |
|---|---|
| Course exception: ask → advisor approves on Overview → student sees "Approved" and what happens next | Pass (also API: bad type, bad ID, blank reason → 400; duplicate → 409; withdraw and reject wording) |
| Slot change decided from Requests → student sees Approved | Pass |
| Exit exam rejected with a note → advisor reads it in the student's Graduation plan tab | Pass |
| Graduation plan returned with a note → advisor sees it on the plan | Pass |
| Extra hours approved → student confirms Pay Now | Pass |
| Wallet payment → receipt | Pass |
| Draft created from a clean student → course added → saved | Pass; found and fixed: saving returned to the Schedule tab without the term |
| Mark ready (complete draft) → student sees "Ready for student review"; incomplete draft keeps the button disabled with its reason | Pass |
| Process schedule → student sees Processed | Pass |
| Mandatory-course removal approved from Requests | Pass |
| Wallet refund from Records → Refunded | Pass |
| Course created through the form → found with the compact toolbar | Pass |
| Swap withdrawn | Pass |
| Notification opens the record with a breadcrumb back | Pass (checked by reading the page; the scripted text match failed on shell escaping) |
| Calendar card when Google is not configured | Pass (states the administrator must configure it); live Google not tested |

Regression after the server change: `runRegression.local.mjs` 75/75, helper and mail suites 14/14, `evaluation:check` 23/23.

Not driven through the UI this round (covered by `evaluation:check` at the API level, or not testable here): swap submission and completion, CSV import, offering copy/publish, schedule-group editing, advisor assignment, term creation, schedule reopening, exit-exam approval, plan acceptance, live Stripe and Google, password-reset email.

## UI/UX rubric pass (2026-11-27)

Branch `feat/ui-ux-rubric-pass`. Full evidence, route matrix and limits: [uiux-rubric-pass-progress.md](uiux-rubric-pass-progress.md).

- **Environment:** disposable in-memory replica set with the compact evaluation fixtures, API on 5099, static client build; headless Chrome 158 through DevTools. The persistent evaluation session (27028/5002/5173) was not touched. No Stripe, Google or real email calls.
- **Browser sweep:** 95 route/role combinations across all five roles and unauthenticated visitors at 1440×900, before and after the changes: no console errors, no page-wide horizontal overflow, no raw `undefined`/`null` text. Targeted states: dark mode (student schedule, coordinator dashboard, extra hours), 1280×720, 1920×1080, 320 and 640 wide (no page-wide overflow), notification paging, Start a plan dialog, gateway payment selection, validation issue link.
- **API:** 105 notifications page as 50 + 50 + 5 with 105 unique IDs (D07 fixed); `PUT /api/terms/not-an-id` returns 404 (was 500, D08 fixed); malformed course ID returns 404; malformed JSON returns a plain 400.
- **Regression:** existing ignored backend suites 78 passed, 0 failed; `evaluation:check` fixture integrity plus 23 compact-roster HTTP checks passed.
- **Contrast:** every new token pairing measured with the WCAG formula; the table is in the progress file. Coral fails as text (2.80 on white, 2.40 on cream) and is used only on navy. 2026-11-27: teal `#2EC4B6` replaced coral (2.17 on white, 1.86 on cream, 7.37 on navy, 8.01 on the dark sidebar); same identity-only rule.
- **Round 2:** all 95 routes at 720 CSS px (1440 at 200% zoom) and in dark mode: 0 page-wide overflow after fixing six extra-hours pages, no console errors. Keyboard trails recorded for the sidebar, skip link, Start a plan dialog, a destructive confirmation and a notification link. Print-media renderings of a receipt, a plan and a schedule. Advisor exit-exam notification verified live to open the student's plan with the coordinator's response. Main bundle 712 → 284 kB.
- **Regression source of truth:** `test/runRegression.local.mjs` on its own temporary replica set: 75 passed, 0 failed; helper and mail suites 14/14. A run against the `.env` MongoDB service timed out and is not counted.
- **Not run:** Edge; screen readers; live Stripe and Google; real printer/PDF output; independent usability testing. D01–D06 remain open.

## Saved evaluation audit (2026-11-27)

Read-only inspection against both university screenshots and the pasted prerequisites confirmed 32 users (15 advising, 10 normal, five advisors, coordinator and administrator), 23 schedules, 12 transcripts, 241 offerings and 90 courses including 10 catalogue electives. Audited references, seat counts and hydrated request/plan/financial validation passed; collection counts were unchanged. The private account-by-account report is `server/.evaluation/EVALUATION_GUIDE.md`, deliberately ignored because it includes real delivery destinations.

Remaining qualifications: SMTP is deferred and unconfigured; Stripe and Google settings exist but live provider flows were not exercised by this audit, and this database has no connected Google account. Official curriculum completeness is not independently established. Financial history has only five records on one confirmation day; activity history covers multiple dates but one student/advisor pair. Some decision demonstrations require sequential resubmission. This is not a new full Sprint 1 browser regression pass.

Seed dependency tracing found ten evaluation build files, five other active/optional utilities and two legacy evaluation archive candidates. No files were deleted. Package aliases `seed:req36` and `seed:req84-95` point to missing files and must not be used as evaluation instructions.

## Compact evaluation roster (2026-11-27)

User corrected the requested scope to exactly **15 advising students and 10 normal
students**. The earlier 163-account inventory below is historical and no longer the
intended evaluation dataset. Retained five advisors, one coordinator and one administrator
give **32 accounts total**. The original ten advising login names are retained, with
profiles selected for the documented scenarios. Related histories share students across
independent academic terms. Nora Nabil, Nora Normal and Hassan Normal start without
schedules/requests; Yassin has an empty bachelor-project draft for live work.

`evaluation:check` passed exact fresh-roster assertions, status/seat/reference checks
and **23 compact-roster HTTP checks**, including clean draft creation, ready/process,
three slot-change decisions, exit rejection/readback/resubmission/approval, graduation
return/resubmit/accept, swaps, insufficient/sufficient wallets and approval/settlement of
the remapped extra-hours request. Financial records and request snapshots validate
against retained students/schedules. The combined-seed bachelor's synthetic prerequisites
are completed explicitly and eligibility is asserted. A stale quote discovered while
combining records was fixed by withdrawing/resubmitting through normal request APIs.
All these checks use a disposable copy with captured email and no provider calls.

The README and generated account/result files now document the compact roster instead
of directing testers to removed accounts. SMTP delivery remains deferred by the user.
The saved local database was migrated successfully after an EJSON backup: **32 users,
15 advising, 10 normal, 23 schedules and 12 transcripts**. Reopening it with
`evaluation:inspect` passed persistence/reference/capacity checks. accounts.csv contains
exactly 25 students plus seven staff, and private routing now covers 32 identities across
the same ten inboxes. No reset is needed to apply this change locally.

## Persistent evaluation dataset and private email routing (2026-11-27)

Implemented on `feat/DB` following approval of a separate persistent local database.
Preparation reused the original account/course/transcript seeds and shared Member 2,
Member 9, cohort and Sprint 2 builders. The local database was actually populated:
163 users (106 advising, 50 normal, 5 advisors, 1 coordinator, 1 administrator),
76 non-QA catalogue courses (75 base plus the existing synthetic-code Seminar),
10 electives, 14 QA courses, 241 offerings, 88 schedules and 358 transcripts.
Catalogue completeness is relative to repository data, not independently verified
against a newly supplied official curriculum. Synthetic provider history remains labelled.

Evidence from this change:

- `npm.cmd run evaluation:check`: passed fixture inventory/state/seat/reference checks,
  the existing **43 HTTP checks**, and **6 additional HTTP workflow checks**. New checks
  cover complete draft → ready → processed, graduation accept/return, slot withdrawal,
  and insufficient-wallet refusal without balance/request mutation. Request setup also
  exercises submit/approve/reject/withdraw/complete APIs on separate students. Reminder
  deduplication, pagination and financial fixture assertions passed. Checks use a separate
  disposable database, captured mail and no external provider calls.
- `npm.cmd run evaluation:inspect`: passed after preparation stopped/reopened MongoDB;
  original manifest IDs and record counts were retained, and references/capacities matched.
- `npm.cmd run evaluation:start -- --smoke`, with `EVALUATION_PORT=5012`: passed persistent
  app startup, login/auth readback for coordinator, administrator, advisor and normal student,
  and Calendar status readback; shut down cleanly without consuming pending cases.
- Repeating `evaluation:prepare` on populated data refused before running seed scripts.
  The destructive reset was not needed to verify the final prepared dataset.
- Six ignored local tests in `server/test/evaluationMail.test.mjs` passed: normalization/
  deduplication, unmapped/injected/non-allowlisted recipient refusal, no Ethereal fallback,
  no-network fixture capture, SMTP protocol delivery with mapped recipient/authorized sender,
  and propagation of SMTP recipient rejection. These use a local SMTP fixture, not a real inbox.
- Private routing verified for all 163 seeded identities across exactly ten inboxes; the
  coordinator uses the user-designated priority inbox. Database files, mappings, credentials
  and local tests are Git-ignored. No real recipient addresses were added to tracked source.
- Client production build passed (existing large-bundle warning); changed server modules
  passed syntax checks and `git diff --check` passed.

Real SMTP configuration/delivery is **deferred at the user's explicit request**. No real
evaluation email was sent. Stripe and Google configuration were retained and startup
reported them present, but fresh hosted payment/consent/event delivery were not performed
in this task. The README contains commands, exact accounts, cases and remaining integration
acceptance steps. This evidence is not a claim that every sprint requirement passed.

## Draft course auto-save before session assignment (2026-11-26)

Implemented the fixes.md item in DraftEditorPage/DraftCourseSessions. A course-selection PUT
precedes session assignment only when selections changed; its returned updatedAt is used for
the session PUT. A failed course save stops the chain. Successful course saves remain saved if
the subsequent seat assignment fails, and unchanged assigned slots no longer reset pending
radio choices when the draft response arrives. Shared write and per-action synchronous guards
prevent concurrent UI writes/double clicks; backend contracts and seat transactions are unchanged.

Four local ignored Node tests passed (`server/test/draftAutoSave.test.mjs`): awaited sequencing
and new version, failed/stale course saves preventing reservation, and assignment failure with
retry using the saved version. Client production build passed (2,128 modules, existing chunk-size
warning). These tests use a controlled HTTP-client substitute; no live API/database or browser
journey was run for this change. Manual acceptance: add a new course, choose groups and Assign
without Save draft; repeat with a blocked course PUT, stale version, and failed session PUT.
Confirm choices remain, retries work, and rapid clicks create no duplicate reservation.

## Status of this document

The historical API results below were recorded on 2026-10-11. They are retained as evidence of that test pass, not as a current pass/fail report. No database or browser tests were run during the repository cleanup on 2026-11-03. The redesign checks of the same date are recorded separately below.

## Add courses picker in the draft editor (2026-11-27)

- **Browser (headless Chrome, separate demo, Nora Nabil's Winter 2029/2030 draft with 11 eligible courses in 2 groups):** 7 of 7 checks passed. Only "Semester 3 · this semester" was open, showing 4 rows; the other group opened on click; searching a code showed only that course; Add saved the draft ("Draft schedule saved") and moved the course to Chosen courses. "Show all" was not exercised because no group there had more than four courses.
- **Not tested:** a student with many semesters' courses, and the "Only what fits" filter in a browser.

## One action popup at a time (2026-11-27)

- **Browser (headless Chrome, sampled every frame):** 6 of 6 checks passed. A red result arriving 0.5s after a green one: at 40ms both were on screen, the old one sinking (64→72px), shrinking (0.95) and nearly faded (0.18), the new one coming down (0.70 opacity); by 120ms the old one was invisible, and by 350ms only the new one remained. The same result again only nudged the popup on screen.
- **Not tested:** reduced motion in a browser (the old one should only fade).

## Quieter action popups and a whole check mark (2026-11-27)

- **Found:** the success check never finished drawing. Lucide's check is about 11.3 units long but the animation revealed 9, so the end of its short stroke was missing. The popup now draws its own check and cross with `pathLength="1"`, short stroke first.
- **Browser (headless Chrome, 3x close-ups):** 4 of 4 checks passed. The cross was mid-draw at 120ms and complete later; the check was complete; a one-line popup is about 41px tall (was about 50). Light and dark close-ups were checked. The text colors and fills are unchanged, so the earlier contrast measurements (4.74:1 or better) still apply, but they were not re-measured at the smaller size.

## Tab underline and press feedback (2026-11-27)

- **Browser (headless Chrome, separate demo):** 7 of 7 checks passed. The underline sat exactly under the active tab with the tab's own border hidden; it was mid-way 70ms after choosing Sent and under Sent by the end; it also slid from Manage advisors to Assign to students, two pages that each draw their own tabs. Tabs and the student list's small controls carry the press transition.
- **Found and fixed while testing:** the resize observer's first report, and a scrollbar appearing as the next page loaded, snapped the line to its end; resizes now redirect it instead.
- **Not tested:** the feel of every press by hand, and reduced motion in a browser.

## Full-width mailbox and expanding search (2026-11-27)

- **Browser (same run setup, real email off):** 41 of 41 checks passed, including the earlier mailbox checks. Rows and an opened item were wider than 1,000px; the search started as a button, opened from its edge (mid-animation `inset(0 0 0 ~20%)`, then fully open) with focus in it, filtered the list, and Escape on an empty search closed it. Sent showed a preview line per item. Screenshots of the inbox list, an opened item, the search bar and Sent were checked.

## Mailbox and bell popup (2026-11-27)

- **Browser (headless Chrome, separate `npm run demo`, real email off):** 36 of 36 checks passed. The bell popup grew from the bell's corner (mid-animation scale 0.98, opacity 0.76; settled at 1), listed the new message with its sender, closed on Escape with focus back on the bell and on a click elsewhere. Clicking an item opened it in the inbox, kept line breaks, marked it read (count down by one) without a popup. Salma replied (green "Reply sent"); it appeared in her Sent as "Reply to Mina Coordinator" and unread in Mina's inbox; Mina answered it. Mark as unread, search and the Unread filter worked; `/notifications` and `/coordinator/messages` redirected.
- **Server rules:** someone who didn't receive a message can't reply (404), a student can't send a new message (403), another person's sent item or notification gives 404, an empty reply 400.
- **Looked at:** light and dark screenshots of the popup and the inbox. `npm run build` passed.
- **Not tested:** the minute-by-minute check for new mail and its bell ring, screen readers, and narrow windows.

## Staff could not see preferences for another term (2026-11-27)

- **Found:** Nora Nabil submitted preferences for Spring 2026/2027; her advisor's Preferences tab said none were submitted, because it only looked in the term of her latest schedule (Winter 2027/2028).
- **Checked after the fix** (API, separate `npm run demo`): the coordinator and her advisor (Ahmed) both see the Spring preferences and their term; asking for a specific term still returns only that term. The browser page itself was not re-checked.

## Development mail redirect (2026-11-27)

- Real SMTP (Gmail) was configured locally and a test email reached a GUC student inbox. Before the redirect existed, a password reset for a seeded account was sent to that account's real address.
- `MAIL_REDIRECT_TO` was checked with a non-sending transport: the recipient and subject were rewritten, and the setting was ignored with `NODE_ENV=production`. Delivery through the running app after a restart was not checked.

## Coordinator messages (2026-11-27)

- **Browser (headless Chrome, `npm run demo` on its own ports):** 33 of 33 checks passed. Empty send marks the three fields and focuses the first; the group count matched the in-system advisors (5); confirm named the count; the sent page listed all 5 as delivered, kept the line breaks and showed a green "Message sent". Specific people: search, add, remove, Enter not sending, and a two-person send. One advisor's group counted 15. The list showed newest first and searched by subject. The recipient advisor found both messages in their notifications.
- **Server rules:** an unknown or ineligible person 409, unknown audience 400, blank subject 400, a 2001-character message 400, a malformed ID 400; administrators and advisors get 403 on sending and listing.
- **Build:** `npm run build` in `client/` passed.
- **Not tested:** real inbox delivery (development mail goes to the mock inbox), dark mode, and sending to a very large group.
## Member 2: Mandatory courses, bachelor project & removal requests (Reqs 59, 60, 63, 64–68; 2026-11-25)

### Backend HTTP & service verification (executed against isolated throwaway Atlas databases, dropped after each run)
- **Reqs 64–68 (60 of 60 passed):** Verified via isolated Node HTTP suite against the real Express app:
  - Auth/RBAC (`401` unauthenticated; `403` for normal/advising students, coordinator, administrator, and out-of-system advisor on `POST /api/mandatory-removals`; `403` for non-coordinators on `GET /api/mandatory-removals`; `403` for students and out-of-system advisor on context).
  - Req 64 validation and academic bounds: malformed IDs (`400`), unknown case (`400`), blank/`>1000` char explanation (`400`), normal/missing student (`404`), deactivated student (`409`), closed advising deadline (`409`), non-mandatory/cleared/future-term course (`409`), `first_makeup` (`201`), `second_makeup` (`0` failed -> `409`, `1–2` failed -> `201`, `3` failed -> `409`), `deferral_over_157` (`157`h -> `409`, `158`h -> `201`), `deferral_restricted_pair` (`201`), concurrent `POST` race (one `201`, one `409`), re-submission after `rejected` (`201`), refusal after `approved` (`409`), post-save Coordinator in-app `Notification` creation, and `validateAdvisingSchedule` clearing `missing_mandatory` after an approved removal without marking the course passed for prerequisites.
  - Reqs 65–68 queue & detail: pending-first/newest-first ordering, pagination without overlap, search by student ID / course code (with or without space) / advisor name / advisor email / regex characters, filters by `advisor` ObjectId / `status` / `Africa/Cairo` date boundaries (`2026-11-06 00:00:00` to `23:59:59.999`), invalid/inverted date `400`s, detail reads for Coordinator/Advisor/Administrator, and `404` on malformed/missing IDs.
- **Reqs 59, 60, 63 (22 of 22 passed):** Verified via isolated Node HTTP suite against the real Express app:
  - Req 59: Advisor (`GET /api/advising-students/:id`), Coordinator (`GET /api/students/:id`), and Administrator (`GET /api/students/:id`) receive `advisingReasons` (all 5 reasons verified), `creditHourAllowance` (sem 1–2 unavailable, sem 3=34, sem 5 probation=23, sem 7=28, sem 8 probation=18, GPA `3.69` vs `3.70` boundary), `scheduleStatus`, and `bachelorProjectEligibility` (German excluded, `MNGT 601` + sem 1–6 core + all 4 English including `RPW 401` enforced, `<=2` failed allowed, `3` failed or any unattended/missing refused).
  - Req 60: `PUT` & `DELETE /api/advising-schedules/:id/bachelor-project` (`Winter`/`Spring` allowed, `Summer` `400`, Admin `403`, stale `409`, ineligible `409`), `POST /ready-for-review` allowed on valid bachelor-project-only draft, accompanying course save blocked without settled extra hours (`409`), bachelor-mode `GET /extra-hours/options` + `POST /preview` + `POST /requests` + Coordinator approval + settled (`paid`) draft save & `validateAdvisingSchedule` pass (2 core + 2 humanities, >2 core & electives rejected `400`), and non-bachelor extra-hours `+3` cap regression (`409`).
  - Req 63: `mandatoryCourses` returned in draft serializer, adding non-mandatory course while offered mandatory courses unselected refused (`409`), selecting mandatory courses succeeds (`200`), adding non-mandatory course when mandatory consumes all allowed hours refused (`409`) and allowed after settled extra hours (`200`), Req 72 optional removal (`200`) & mandatory protection (`409`) preserved, and approved mandatory removal clears course from `mandatoryCourses`.
- **Client production build & static UI check:** `npm run build` in `client/` succeeded cleanly (`2120` modules transformed, 0 errors); zero hex colors, inline visual styles, `window.alert`/`window.confirm`, or hardcoded font sizes in touched/new client files. Also resolved pre-existing merge conflict markers in `server/src/app.js` and `client/src/App.jsx`.
- **Req 69 & `seed-member2` additive test seed (15 of 15 passed; 2026-11-26):** Verified via isolated Node HTTP suite against the real Express app and a throwaway Atlas database (dropped after the run):
  - `npm run seed:member2` dry-run (zero mutations), `--yes` (8 scoped `m2.*` students, `Winter 2028/2029` offerings, draft schedules, 4 removal requests), idempotent re-run, and `--remove` (cleanly deletes all `m2.*` students/records and unused demo terms while preserving `seed:evaluation` accounts/catalogue).
  - Seeded scenarios verified via HTTP API for Reqs 59, 60, 63, 64, and 65–68 (probation 23h cap + 4 advising reasons, bachelor eligibility & boundaries, Req 60 Winter/Spring project + extra-hours options, Req 63 24h mandatory priority, `>157` credit-hour deferral, `second_makeup` 3-fail block, Cairo day-boundary filters `2026-11-06`/`2026-11-07`).
  - Req 69 `PUT /api/mandatory-removals/:id/decision`: auth/RBAC (`401` unauthenticated; `403` for advisor/admin/student), `404` on invalid/missing ID, `400` on invalid action / blank or `>1000`-char note / negative version, `409` on stale version / re-decision / concurrent `Promise.all` approve-vs-reject race (1x `200`, 1x `409`), approval removes course from mandatory list and unprocessed draft (`selectedCourses` and `entries`) and decrements reserved slot `assignedCount` atomically to `0`, processed schedules stay untouched on approval, rejection leaves course mandatory and in draft, resubmission succeeds after rejection, and submitting Advisors receive in-app notifications.
  - Client production build (`npm --prefix client run build`) succeeded cleanly (`2120` modules transformed, 0 errors) and static UI scan on `client/src/pages/mandatoryRemovals/*` reported 0 violations.
- **Not verified:** Live Chrome browser walkthrough (Chrome DevTools remote debugging `DevToolsActivePort` was not enabled in the user's browser) and `SMTP` real email delivery (`SMTP_HOST=127.0.0.1` stubbed in tests).

## Action popups on the whole site (2026-11-25)

On `feat/ui-motion`, against the real API on the temporary demo database; no shared database was used and no server code changed. `vite build` passes.

- **Coverage:** a script matched all 63 changing calls in `client/src` to a named popup; none fell back to the general message.
- **Browser (headless Chrome, 1440 light and 1280x720 dark): 28 of 28 checks passed.** Sandbox payments from the wallet and the gateway: successful, declined, cancelled, no connection, and one report only when returning from a gateway page. Also sign-in, wrong password, sign-out, a term save, a refused save, a CSV download, popups above a dialog, the limit of three, hovering and the 4-second close. Opening pages, reading data and cancelled requests showed none.
- **Look and motion (same day):** 29 of 29 checks passed in headless Chrome. Text was measured against the rendered glass: 4.74:1 or better on a white page in light, and 4.98:1 or better over a bright blue button in dark. Entrance settled in 281ms, the exit finished in 227ms, the other popups slid without overlapping, reduced motion only fades, and reduced transparency is solid.
- **Found, not fixed:** on the demo, the server sometimes took 3 to 12 seconds to answer a payment. The popup appears only with the answer. Later runs failed one to three checks for this reason, because the test waited 8 seconds; two full runs passed. The cause was not confirmed.
- **Not tested:** clicking through every one of the 63 actions, Stripe's own page, the Google Calendar return, a screen reader, and browsers other than Chrome.

## Req 119 moved onto Req 40's slot-change endpoints (2026-11-25)

Member 4, branch `fix/member-4-slot-change-notifications`.

**Defect found by source review, not by a test.** Req 119's advisor notification was written on
2026-11-17 against `POST /api/overrides` and `PATCH /api/overrides/:id/withdraw`. Req 40
(2026-11-24) then moved slot changes to `requestKind: "slot_change"` and
`/api/overrides/slot-changes`, which is what the student UI calls, so from 2026-11-24 until this
fix **submitting or withdrawing a slot change notified nobody** and Req 119 was unmet. The
2026-11-17 entry below, recorded before Req 40 existed, was accurate when written and is
superseded for the submit/withdraw half.

**Backend: 27 of 27 automated HTTP tests passed**, `node test/req119-124-126.test.mjs`
(gitignored), against the real Express app on a throwaway one-member replica set, started for
the run and torn down afterwards (process killed, data directory deleted, port confirmed closed,
the real MongoDB service and the running `npm run demo` instance both confirmed untouched).
Transactions are now genuinely required, because Req 40's endpoints use them.

- Submit and withdraw each create exactly one notification for the assigned advisor, with the
  student name and ID, course code, session type and preference note, stamped `senderRole:
  "student"` and tagged `relatedResource: "slot_change_request"`.
- A refused duplicate withdrawal (409) creates no second notification.
- A slot-change request with no assigned advisor is saved with no notification and no warning.
- The separate override-request path notifies under `override_request_submitted` and no longer
  describes itself as a slot change; its count and the slot-change count stay independent.
- Regression: the Req 118 suite (16/16) and Req 122 suite (32/32) still pass unchanged, and
  `npm run build` passes in `client/`.

**Not verified:** no browser click-through yet - this is the next thing to do, using the demo
accounts. Nothing here exercises the two UI messages that surface `notificationWarning`, the
notification bell, or the email body itself; `npm run demo` routes email to a local sink that
delivers nothing, so email must be checked outside the demo. Delivery-failure behaviour (the
warning string) is also untested: every test run delivered successfully.

## Req 36 implementation (2026-11-15)

Added `GET /api/swap-requests/eligible` for normal students and integrated eligible open
requests into **Swap requests → Requests you can complete**. The reader uses the shared
serializer, checks current processed schedules and published groups, and omits stale or expired
requests. **View schedule** shows the saved complete schedule without requester identity, and
the confirmation step calls the existing atomic completion route. **See other groups** remains
the flow for submitting a request.

**Not verified in this pass:** no API/Postman requests, automated tests, client build or
browser checks were run. In particular, identity isolation, role rejection, live schedule
eligibility, stale requests, deadline behavior, completion conflicts and the 1280/1920 browser
layout still need verification.

## Member 9 after the built-in sandbox was removed (2026-11-26)

- **Requirement check:** Req 91 asks for a sandbox gateway; Stripe Checkout in test mode meets it, so no built-in gateway is needed. Stripe is the only gateway on `main` at e838a93.
- **API suite (local, ignored):** 54 of 54 on e838a93 against a throwaway replica set. Every gateway check now runs through the Stripe code against a local stand-in for Stripe's API: paying, a declined card followed by cancel (reported as failed), cancelling, retrying, expired checkouts, a payment that finished on Stripe without the student returning, refunds when a payment can't be applied or doesn't match, parallel checks, a missing or live key (503, nothing charged), and the removed `/sandbox` endpoint (404). Old sandbox attempts: an open one is closed and retried on Stripe; a paid one still refunds to the wallet without contacting a gateway.
- **Removed:** the client's leftover popup entry for the `/sandbox` endpoint. `paymentAttempts.provider` still accepts `sandbox` so older saved records load.
- **Not rerun:** real Stripe calls and browser checks. A declined card on Stripe's own page is still untested by hand.

## Stripe test mode with a real sandbox account (2026-11-25)

- **Defect found and fixed:** Stripe's API removed `payment_method_types` in version 2026-09-30, so every Stripe checkout answered 502. The local stub could not show this. The request now uses `allowed_payment_method_types`, and the API version is pinned. Currency conversion at checkout is off, so the student pays the approved EGP amount.
- **Passed against Stripe:** opening an EGP checkout, its page showing the right amount, reading an unpaid and a cancelled checkout, cancelling twice, a test charge refunded once when asked twice, and wrong and live keys refused.
- **API suite:** 53 of 53 on `main` at cd3cebb plus this change, against a throwaway local database. The stub now refuses the removed parameter too.
- **Also found:** `main` at cd3cebb does not start. Merge 0d68690 imports `OverrideRequest` twice in `overrides.controller.js`; the suite ran with the duplicate line removed.
- **Paid by hand on Stripe's page:** a EGP 1,600 retry after a failed payment, on a temporary database. The request became paid, with one gateway record holding Stripe's `pi_` reference and the course active.
- **`npm run demo`:** run from a clean copy with no `.env`, `node_modules` or cached MongoDB. It seeded, six accounts logged in, and the failed request could be paid. Stopping it left no process behind. Tested on Windows only.
- **Not tested yet:** a card declined on Stripe's page.

## Member 9: payments, receipts and financial reports (2026-11-24)

Reqs 86, 88, 91, 93, 94, 98, 99, 101 and 127 on `feat/member-9-payments`, from `main` at fac6d8b. Everything ran against throwaway local MongoDB 7.0 replica-set databases (`member9_api`, `member9_ui`) with a local mail sink. The team database was not used.

- **API:** 53 of 53 checks in the local ignored `server/test/member9.test.mjs`: every requirement, wrong roles, other students' records, malformed and unknown IDs, stale versions, the states that can't be paid, eight simultaneous payments, approve against cancel, rollback inside the transaction, lost responses, expired checkouts, returned payments, refunds after a real payment, CSV escaping and older records. Seven deliberate code breaks were each caught.
- **Browser (Edge, 1280x720 and 1920x1080, light and dark):** 66 journey checks and 17 deferred and regression checks, including keyboard use, simulated network and gateway failures, downloads, wrong roles and opening every sidebar page for all five roles. No page errors.
- **Demo data (local ignored `seed-member9.local.js`):** 36 browser checks signed in as its 14 students and the coordinator. It is additive, repeatable, and `--remove` left the database identical to before. It was run only on the throwaway database.
- **Standalone MongoDB:** payment answers 503 and changes nothing.
- **Defects found and fixed:** a wallet payment refused by the eligibility recheck returned 400 without advice (now 409). Sessions assigned to a paid course had no request ownership, so Req 102 would have refused the refund; and a reversal removed assigned sessions without releasing their seats.
- **Simulated:** deferred records used the shared factories, because Req 92 isn't built. Stripe was tested against a local stub, never the real service.
- **Not tested:** a screen reader, browser zoom, real email delivery, Atlas, and payments while Req 81 is processing a schedule.
- **Limits:** `seed:evaluation` creates no offerings and its Winter 2026/2027 advising deadline has passed, so a fresh database needs an open term, published offerings and a draft before extra hours can be requested. Sending a schedule for student review while payment is due is not prevented; payment is then refused, with a reason, until the schedule is a draft again.

## Reqs 84 and 95 implementation (2026-11-15)

Req 84's Coordinator queue and request detail were already present; added a dedicated additive
website fixture for reviewing the student, Advisor, eligibility snapshot, itemized cost,
Coordinator decision, settlement state and submitted date. For Req 95, expanded the advising
student's request list and detail access to include all of that student's requests, including
pending and rejected, and relabeled the section **My requests**. Request detail already renders
the Coordinator decision and chronological status history.

**Not verified in this pass:** no client build, automated tests, API requests or browser checks
were run. The payment integration has no failed-payment flow, so the explicit **Failed** state
cannot yet be produced; see [extra-hours-contract.md](extra-hours-contract.md).

## Req 117 implementation (2026-11-15)

Added an in-app/email notification when a normal student opens a whole-schedule swap request;
the existing post-transaction completion notices still notify both participating students.
`notifyUser` now reports whether the in-app record was created as well as whether email was
sent, and extra-hours callers report either delivery failure. Existing schedule-review,
reopening, extra-hours decision and reversal events remain recipient-specific.

**Not verified in this pass:** no build, automated tests, seed execution or browser checks.
Open/completed swap and extra-hours approval flows have fixtures and website steps in the
[Member 5 guide](member-5-test-guide.md). At the time of this 2026-11-15 pass,
payment/deferred-confirmation success, slot-change decisions, schedule processing,
graduation-plan decisions and exit-exam decisions had no event-producing workflow. The
graduation/exit decision gap was subsequently closed and tested in the 2026-11-23 section.

## Req 120 implementation (2026-11-15)

Connected Coordinator notifications to the existing extra-hours submission event: active
Coordinators receive an in-app notification and email after an Advisor successfully creates a
request. A withdrawal is routed to the student and Advisor because it no longer requires
Coordinator action. The website scenario is documented in [the Member 5 guide](member-5-test-guide.md).

**Not verified in this pass:** no build, automated tests, seed execution or browser checks.
At the time of this 2026-11-15 pass, graduation-plan submissions, exit-exam requests,
mandatory-course removal requests and financial-reversal requests had no creation workflows.
Graduation-plan submission was subsequently implemented and tested on 2026-11-23; the other
listed creation dependencies remain. Financial reversal currently executes directly as a
staff action.

## Req 121 implementation (2026-11-16)

Added a startup and hourly scanner for active advising students whose schedules remain in Draft
or Ready for Student Review and whose advising deadline is within seven days. It notifies the
assigned active Advisor in the advising system and active Coordinators, with a separate
within-24-hours reminder. A sparse unique notification key prevents duplicate in-app reminders
and emails across scans and restarts. The existing Req 84/95 seed now also creates an open
Req 121 test schedule with a deadline five days ahead.

**Not verified in this pass:** no seed execution, server run, build, automated test or browser
check. The website test steps are in [the Member 5 guide](member-5-test-guide.md).

## Req 123 implementation (2026-11-16)

Added Coordinator/Administrator-only paginated readers for global and per-advising-student
schedule activity. Added the global **Schedule activity** page and the matching section in a
selected advising student's record. The existing reopening workflow already writes immutable
history inside its transaction; a dedicated fixture now supplies a processed schedule for a
real website reopening check.

**Not verified in this pass:** no seed execution, server/API run, build, automated test or
browser check. Req 81's processing workflow is absent, so processed-action rows cannot yet be
created through the website. Reqs 124-126 (filters, search and export) remain separate work.

## Reqs 117, 120, 123: completion and API test (2026-11-27)

The 2026-11-15/16 gaps above are closed, apart from one dependency. Req 81 (processing), Req 48
(slot-change decisions), Member 9's payments and Members 2/3's graduation-plan, exit-exam and
removal workflows now produce their events. `notifyExtraHoursChange` gained a specific
`deferred` title and message for Member 8's Req 92 to call. Financial-reversal requests were
ruled not applicable (team decision): a reversal is a direct Coordinator/Administrator action,
not a request that waits for a Coordinator. See architecture.md.

**Verified:** the ignored suite `server/test/req117-120-123.test.mjs` passed **35/35** through
real HTTP on a throwaway single-node replica set (port 27018, deleted afterwards). Every
notification check asserts the exact recipient set for that one action:

- **Req 117:**
  - `swap_open` went to the requester only; `swap_completed` went to both students, without
    names.
  - Schedule ready, processed and reopened notices went only to the student concerned.
  - `slot_change_approved` (naming the new group) and `slot_change_rejected` (with the note)
    went only to the student concerned.
  - Extra hours: `withdrawn`, `rejected`, `approved`, `settlement_choice`, `paid` (wallet),
    `refunded` and `cancelled` went to the student and the Advisor. `payment_failed` (a
    declined payment from a local Stripe stub) went to the student only.
  - `graduation_plan_rejected`/`_accepted` and `exit_exam_rejected`/`_approved` went to the
    student and the Advisor.
- **Req 120:** extra-hours, graduation-plan (both submissions), exit-exam and mandatory-removal
  submissions reached exactly the two active Coordinators. The inactive Coordinator received
  nothing.
- **Leak checks:**
  - Another Advisor, an unrelated advising student and an uninvolved normal student received
    nothing.
  - Normal students received only swap notices, and advising students never received one.
  - Coordinators received only submission notices for extra hours.
- **Req 123:**
  - Processing through `POST /api/advising-schedules/:id/process` wrote one `processed` entry.
    Its student, student ID, term, version 1, actor ID, name, email, role and time were all
    correct, and it had no reason.
  - Processing was refused while a slot change was pending, and a repeat processing was
    refused. Neither wrote an entry.
  - Reopening wrote a `reopened` entry with the reason and the version it reopened.
  - A second processing recorded version 2.
  - The per-student reader returned the three entries newest first, with every API field. The
    global reader returned them to an Administrator, filtered by action and searched by student
    ID. Another student's reader was empty.
  - Advisors, advising students and normal students got 403; a request without a token got 401.

**Limits:**
- `deferred` was exercised by writing the records Req 92 must write, then calling the notifier
  directly. No production writer exists until Req 92 is built.
- Email went to the Ethereal test inbox (no real SMTP).
- No browser check was run.

## Reqs 118, 119: probation warning email and advisor-assignment notification (2026-11-13)

Member 4's implementation, on branch `feat/member-4-advising-notifications`.

**Req 119** required no new code for its buildable half: `assignAdvisor`
(`students.controller.js`) already sent the advisor a `student_assigned` notification before
this slice. Confirmed by reading the existing code, not by a new test. Its other half (an
advisor notified when an assigned student submits or withdraws a slot-change request) is
blocked - slot-change requests (Members 7/8) don't exist anywhere in the codebase yet - and
is recorded as blocked in `architecture.md`, not claimed as done. **Superseded below**, once
Member 7's slot-change requests landed.

**Req 118**, new: `Student.consecutiveProbationSemesters` field, and
`PUT /api/students/:id/semester-standing` (`controllers/students.controller.js`,
`routes/students.routes.js`), coordinator/administrator only.

**Backend: 16 of 16 automated HTTP tests passed**, run with
`node test/req118-semester-standing.test.mjs` (gitignored, not committed) against the real
Express app and a throwaway database on an isolated one-member replica set started for the
run and torn down afterward (process killed, data directory deleted, port closed, the real
MongoDB service confirmed still running on its own port throughout). The development database
was not connected to by this suite.

- **Guards:** 401 unauthenticated; 403 for the student's own Advisor (deliberately excluded -
  see `architecture.md`); 404 for a nonexistent student; 409 for a normal student (not
  advising); 400 for a gpa outside 0.7-5.0 and for a non-numeric gpa; 409 for a student already
  at the semester-10 ceiling.
- **The 3.70 probation boundary**, both sides: exactly 3.70 is Probation, 3.69 is Good
  Academic Standing, matching the spec's "GPA 3.70 or above" exactly (also matches
  `extra-hours-contract.md`'s FR59 note and `architecture.md`'s existing probation-threshold
  documentation).
- **The consecutive-probation counter and the warning's exact firing point:** a 1st Probation
  semester advances the counter with no email; a 2nd consecutive one fires the warning exactly
  once, with the created `Notification` containing both required phrases ("two consecutive"
  and "termination"); a 3rd consecutive one keeps climbing without a second email; recovering
  to Good Academic Standing resets the counter to 0; a fresh pair of Probation semesters after
  that reset fires a second, separate warning. Confirmed via `Notification.find` counts at
  each step, not just the HTTP response.
- **GPA-change safety:** standing is derived by `Student`'s own save hook (never
  `updateOne`/`bulkWrite`), the same rule already documented for every other GPA change in
  this codebase.
- **`GET /students/:id` surfaces `consecutiveProbationSemesters`**, confirmed by a dedicated
  request after the counter reached 2 - this is the exact field the frontend overview page
  reads.

**Frontend:** `npm run build` passed. Browser-verified by the user against the real dev
database (not a throwaway one - this is a one-time coordinator/administrator action meant to
be used against real student records, so there was nothing to gain from a disposable
database), using already-seeded data (Karim Samir, gpa 3.71, no custom fixture needed). The
user recorded two consecutive Probation semesters through the UI and confirmed the warning
email's preview link appeared. I could not drive the click-through myself: no
browser-automation tool was available in this session. Mid-session, a stale
`VITE_API_URL=http://localhost:5096/api` environment variable left over in the frontend dev
server's shell (not from any `.env` file - there isn't one) caused `ERR_CONNECTION_REFUSED`;
fixed by killing and restarting the dev server in a clean shell.

**Not checked:** sending the same end-of-semester standing twice with an unchanged gpa (the
counter and semester still advance each call - repeatable calls were not tested as a
degenerate case). Real email delivery - as with every other `notifyUser` call in this
codebase, only the Ethereal test-inbox path was exercised.

### Req 118 fixes: double-submission and boolean gpa input (Findings D05, D06, 2026-11-27)

The gap above was a real defect: `recordSemesterStanding` took only `{ gpa }` and wrote with a
plain `student.save()`, so a repeat of the same submission - a double-click, a retried
request, or the dialog reopened without reloading - advanced `currentSemester` and
`consecutiveProbationSemesters` a second time. The audit reproduced this on Farah: semester
5 to 7 and 0 to 2 probation semesters from what should have been one real semester, which also
fired a false "two consecutive semesters" probation-warning email. A second, separate defect
(D06) in the same validation: `Number(req.body.gpa)` coerced `true` to `1`, which passed the
0.7-5 range check and silently recorded a GPA of 1.00 for a boolean.

**D05 fix**, following the `expectedUpdatedAt` idiom already used elsewhere in this codebase
(`advisingReview.controller.js`, `graduationPlans.controller.js`): `GET /students/:id` now
returns the Student document's own `updatedAt` (not the unrelated, schedule-derived
`lastUpdatedAt` already in that payload). `PUT /:id/semester-standing` requires
`expectedUpdatedAt` in the body - 400 if missing, after the existing studentType/gpa/semester
checks so their error codes are unchanged - and writes with an atomic
`Student.findOneAndUpdate({ _id, updatedAt: expectedUpdatedAt }, ...)` instead of `save()`.
A second submission's `updatedAt` no longer matches by the time it arrives, so it gets 409 and
makes no change, instead of silently reapplying. `RecordSemesterStandingDialog.jsx` now sends
`expectedUpdatedAt: student.updatedAt`.

**D06 fix:** the gpa is now required to already be a JS `number` (`typeof req.body?.gpa === "number"`)
before anything is coerced or range-checked; a boolean, string, `null`, array or object is
rejected with the same 400 as before, with no mutation. Numeric-string GPAs, which the
frontend never sends (the dialog's input is always a real number by the time it reaches
`axiosClient`), are also now rejected rather than silently accepted - this is a stricter,
not a looser, check.

**Verified: 25 of 25 automated HTTP tests passed**, on a throwaway replica set (port 27018,
started and torn down for the run; the real database was never touched):
- The existing `req118-semester-standing.test.mjs` suite (18/18, up from 16): all of its
  original guards and the full consecutive-probation/warning sequence still pass unchanged
  (the version check sits after them in the validation order, so none of their error codes
  moved), plus two new checks added in place - a double-click on the probation-boundary
  student, and a retry of the 1st consecutive-probation submission using the version it
  actually read - each confirmed refused with 409 and the semester/counter unmoved.
- A new, independent `req118-semester-standing-d05.test.mjs` (7/7) reproduces Farah's exact
  D05 scenario end to end: `GET /students/:id` exposes the version token; submitting without
  `expectedUpdatedAt` is 400; the real double-submission (same stale version sent twice) is
  refused on the second call with the semester and probation counter unmoved (not the false
  5->7, 0->2); a genuine next-semester submission with the fresh version still succeeds and
  the probation-warning fires exactly once; a stale version is refused the same way for a
  plain concurrent edit, not only a resubmission; and D06's boolean/array/object/null gpa
  values are each refused with 400 and leave the record unchanged.
- The pre-existing `req122-pending-work.test.mjs` (32/32), `req117-120-123.test.mjs` (35/35)
  and `swap-slice-a.test.mjs` (47/47) suites all still pass unchanged, confirming no
  collateral effect on other `students.controller.js` consumers or the wider app.
- `npm run build` in `client/` passed.

**Not checked:** a real browser click-through of either fix (no browser-automation tool
available in this session, same limitation as the original 2026-11-23 pass above).

## Reqs 124-126: schedule activity filter, search and export (2026-11-17)

Member 4's implementation, on branch `feat/member-4-slot-change-advisor-alerts` alongside the
Req 119 remainder below. See `architecture.md` for the contract.

**Not yet tested beyond the build - implementation only.** By explicit instruction, no automated
test and no browser click-through were run; both are deferred to the same consolidated pass as
Req 119's remainder. What was actually verified: `npm run build` in `client/` passed, and
`node --check` passed on the changed controller. No request was sent through the running app,
so none of the new query parameters, the date-boundary handling, the search `$or`, or the CSV
download have been exercised even once.

**Known data limit, not a defect in this slice:** every `ScheduleActivity` row in this checkout
has `action: "reopened"`, because Member 8's Req 81 (the `processed` writer) has not landed. The
`processed` filter option is therefore expected to return zero rows against current data, and an
export of it would be empty. This is the same caveat already recorded for Req 122's
`Ready to Process` filter. Testing the `processed` path needs either Req 81 or a deliberately
seeded entry.

## Req 119 remainder: advisor notification on slot-change submit/withdraw (2026-11-17)

Member 4's implementation, on branch `feat/member-4-slot-change-advisor-alerts`, built once
Member 7's slot-change requests (Reqs 41-48, PR #48) landed on `main`. See `architecture.md`
for the contract.

**Not yet tested - implementation only.** By explicit instruction, this was built without
running Phase 5 browser checks or any automated test, both deferred to a later consolidated
pass covering this change together with a regression check of Req 118 and Req 122 against
current `main`. Verified only by reading the resulting code and `node --check`ing the file
for syntax; no request was actually sent through the running app, no `Notification` document
was inspected, and no email preview was opened. Do not treat this entry as evidence the
feature works end-to-end.

## Req 122: coordinator pending-work dashboard (2026-11-13)

Member 4's implementation. `services/pendingWork.js`, `services/swapRequestWorkflowLookup.js`,
`controllers/pendingWork.controller.js` and `routes/pendingWork.routes.js` are new. The swap
branch in the shared `utils/workflowStatus.js` is new; `students.controller.js`,
`auth.controller.js` and `app.js` were touched to pass swap data through or mount the route.

**Backend: 32 of 32 automated HTTP tests passed**, run with `node test/req122-pending-work.test.mjs`
(gitignored, not committed) against the real Express app and a throwaway database on an
isolated one-member replica set started for the run and torn down afterward. The development
database (local or Atlas) was never connected to by this suite.

- **Guards:** 401 unauthenticated; 403 for administrator, advisor and normal student; 400 for
  an invalid `groupBy`; defaults to `studentType` when omitted.
- **The swap branch, every precedence case:** no schedule, no swaps, an open request, a
  completed request, a withdrawn request, an open request outranking an older final one, and
  a request in a different term being correctly ignored. Confirmed separately that moving a
  term's `swapDeadline` into the past flips the reported status to `Swap Expired` while the
  stored `SwapRequest.status` is still `open` — expiry is genuinely derived, not cached.
- **The advising path is unchanged:** `Draft`, `Ready for Student Review`, `Processed`,
  `Change Request Pending` and `Not Started` all verified unchanged after adding the swap
  branch, since this is a shared file other members also call.
- **A live bug is fixed and verified:** `GET /students?workflowStatus=Swap Request Open`
  (and the other three swap labels, already present in the Req 6 filter's option list)
  returned zero rows unconditionally before this change. Confirmed it now returns exactly
  the right rows, and that a single student's own record and own profile (`GET /auth/me`)
  report the same status.
- **Grouping:** `studentType`, `requestType` and `advisor` all verified, including that
  unassigned-advisor students sort first, that a `requestType` group's `filter` is `null`
  (the directory has no request-type filter to link to), and that students awaiting staff
  action sort before settled ones within every group.
- **Totals and scope:** `totals.students`/`awaitingAction` match the returned rows exactly;
  `openSwaps`/`completedSwaps` counted correctly; a deactivated student is excluded; no
  student or advisor email appears anywhere in the response (only names and student IDs).

**Frontend:** `npm run build` passed. Browser-verified by the user against a throwaway API
and an isolated replica-set database (torn down afterward; the real `.env`-configured
database was never touched), with a fixture built through the real offering/group/assignment/
swap-submission endpoints plus one real advisor assignment and one real override request —
not fabricated rows. I could not drive the click-through myself: no browser-automation tool
was available in this session.

**Not checked:** the 503 "transactions unavailable" path is not relevant here (Req 122 makes
no writes). `Ready to Process` and `Reopened` remain in the `WORKFLOW_STATUSES` filter list
but `Ready to Process` is still not derivable (Member 8's Req 81 not yet built), so that
option in the directory filter still returns zero rows; this is unchanged by this slice and
is not claimed as fixed.

## Draft editor course picker (2026-11-27, on user instruction)

- **Changed:** "Add courses" shows "9 of 34 hours used · 25 left"; each row says how the course fits ("fits · 11 of 34", or "2 h over"). Groups run from the student's semester down; earlier unpassed semesters share one folded group ("Earlier semesters, not yet passed (N)") with a small heading per semester, highest first. A course just added settles into Chosen courses with a short tint (a fade only under reduced motion). The "Why these courses?" note was removed earlier the same day.
- **Checked (headless Chrome, 1440, throwaway database):** header and row hints for a semester-3 student after adding their mandatory courses; adding CPS 402 marks its new row, the animation runs and clears, and the header updates to "11 of 34 hours used · 23 left"; no page overflow or script errors.
- **Not checked:** the earlier-semesters group with real data. In the demo data, earlier unpassed courses appear as mandatory courses rather than in this list, so no demo student showed it.

## D02: courses that need two sessions a week (2026-11-27)

- **Defect:** a schedule entry held one lecture, one tutorial and one lab, and validation only checked that each needed type existed, so a 4-lecture-hour course (MATH 103) passed with one lecture and the second could not be assigned.
- **Fixed, as the user chose:** a group (for example lecture group 1) can have several meetings sharing its group number; assigning the group gives every meeting, seats are counted once per group, and validation blocks a group that meets less often than the hours need. Odd hours round up with a biweekly meeting. Contract in architecture.md, "Session groups that meet more than once a week".
- **Changed:** `utils/schedule.js` (group helpers, `buildSessions` expands meetings), `sessionAssignment.js`, `draftValidation.js`, advising sessions and eligible-course counts, `scheduleGroups.controller.js`, slot-change alternatives and approval, offering create/update (`isBiweekly`, shared group capacity, a seated slot keeps its group). Client: draft session picker, schedule-group editor and detail, slot-change alternatives, the student's slot-change list, and an "Every other week" column in the offering editor. Seeds: `seed-demo-students.js` now creates separate meetings instead of double periods and adds the missing meetings to Member 9's term; `seed-overrides.js` copies every meeting when it adds groups 2 and 3.
- **Checked (throwaway in-memory database with every demo seed, API on 5187; 19 checks pass):** no seeded group of 682 meets less often than its hours need; a 4-lecture-hour course lists one option per group with two meetings; assigning by the second meeting's ID stores the representative and takes one seat; the draft calendar shows both lectures; choosing the same group by its other meeting changes nothing; removing a group's second meeting gives the blocking issue "DE 303 needs two lectures a week, but lecture group 1 has one lecture a week…" and marks the option short; mismatched group capacity, regrouping a seated slot and a non-boolean `isBiweekly` are refused; reordering slots keeps the representative; removing the group releases its seat; a schedule group stores the representative and finds a clash on the group's second meeting.
- **Checked (headless Chrome, 1440, light and dark):** the draft picker lists "Group 1 · Monday 12:00–13:30 and Wednesday 15:45–17:15"; assigning a group shows "Assigned: lecture group 2" once and both meetings on the calendar; the offering editor's new column and note fit with no page overflow; no script errors.
- **Not checked:** slot-change approval end to end in the browser (the API change is covered only by the alternatives logic), schedule-group assignment to students with multi-meeting groups, calendar sync and PDF exports beyond their shared use of `buildSessions`. Entries saved before this change that point at a non-representative meeting still read correctly, but their seat stays on that meeting.

## Button tiers (2026-11-27)

- **Changed, on user instruction:** filled main action, outlined second action, text-only third action, decided per section. On/off groups fill the chosen button. Pages fixed so a section has one filled button: graduation-plan and exit-exam decisions (Return/Reject outlined red), the graduation-plan header (Edit filled, Delete outlined red), and a student's Schedule tab (Edit draft outlined when Mark ready is offered). Text-only: Mark all as read, dashboard View all, toolbar Clear all, View advisor history and Cancel on the schedule-group editor. `SlotChangeDetailPage.css` no longer redefines `.btn-outline-danger`.
- **Checked (headless Chrome, 1440, light and dark, throwaway database):** inbox All/Unread swap fill and outline when clicked, with a color fade (filled, then mid-fade, then outlined); the advisor dashboard, a student Overview, the Change advisor dialog and the schedule-group editor have one filled button per section. No script errors.
- **Contrast:** light: outline text 5.84:1 on cards, 5.45 on grey, 5.04 on hover; red outline 5.84 (hover 4.96); filled 5.84 (hover 7.37). Dark: 6.40, 6.89, 5.18; red 6.40 (5.18); filled 7.35 (5.39).
- **Not checked:** every page one by one. Pages not listed keep the tier their buttons already had: main actions were already marked primary, and every other button is now outlined.

## Advisor card on a student's Overview (2026-11-27)

- **Changed:** the card shows only the current advisor, with when and by whom they were assigned. **View advisor history** at its bottom right opens the full history in a dialog; **Change advisor** stays on the left for coordinators.
- **Checked (headless Chrome, 1440, light and dark, throwaway database):** a student reassigned twice, as coordinator, administrator and advisor, and a normal student with no advisor. Escape closes the dialog and returns focus to the button. No script errors.
- **Unchanged:** advisors still get no history, because the advising-students API doesn't return it.

## Students list filters (2026-11-27)

On a throwaway local database, headless Chrome at 1440 (and 1280 dark), as the coordinator and as an advisor.

- **Changed:** three filters beside the search (coordinator and administrator: student type, advisor, workflow; advisor: schedule status, advising reason, major). The rest are behind **All filters**, which shows how many hidden filters are applied. Applied filters show as chips with **Clear all**.
- **Checked:** opening and closing All filters, three filters at once, removing one chip (focus stays in the chip list), Clear all, a link that arrives with filters, the advisor's My assigned students button, and that a list without chips is unchanged. No script errors or page overflow.
- **Not tested:** a screen reader.

## Schedule activity page layout (2026-11-26)

On a throwaway local database with 65 entries, in headless Chrome at 1280, 1440 and 1920, light and dark.

- **Changed:** the page and the student record's Schedule activity tab use `ListToolbar` and `useListQuery` like the other lists, at full width, with the same columns grouped. The page had no padding, its own controls and a Search button, and a table wider than its column.
- **Checked:** paging, action, dates, search (one request per pause), reload, no matches, clear, an empty history, and no sideways scrolling. Advisors and students still get 403.
- **Defect fixed:** in a student record, the student list's search and page filtered that student's history. The record now uses its own names in the address, and Clear all keeps the list's filters.
- **Shared changes:** `useListQuery` takes `searchKey`, its `clear` removes only its own filters, and being on page 2 no longer counts as a filter. `FilterDate` is new, and date filters in other toolbars now match the selects. The student, financials, graduation-plan and schedule-group lists were cleared once each and still work.
- **Not tested:** a screen reader, the CSV download, and a failed load.

## Demo students and course groups (2026-11-25)

`seed-demo-students.js`, on a throwaway local replica set, through the real API.

- **Curriculum:** all 58 rows of the team's sheet match the catalogue on hours, prerequisites, major and semester after the seed's corrections.
- **Offerings:** 45 in Winter 2027/2028, 41 in Spring 2026/2027 and the 15 in Winter 2029/2030 have at least three lecture groups and four tutorial and lab groups of every type they need. No room is booked twice.
- **Schedule groups:** 54 published, no clashes. All 36 normal students with a schedule see it, with two other groups to swap into; seats match the students assigned.
- **Advising:** for all 32 students a draft was created, filled, given sessions, validated with no blocking issue and marked ready, and the student could open it.
- **Limits:** one session of each type per course, so four hours of a type are one double session, and three hours are one single session. The weekly calendar shows a double session only in its first period. Advising students start at semester 3, because the allowance isn't defined below it. Past terms were added for transcripts, so term lists are longer.
- **Browser:** `npm run demo` on another port; the draft editor's groups (including a full one) and a normal student's schedule were viewed in headless Chrome at 1440. Nothing else was.
- **Defect found, not fixed:** no screen can add a mandatory course to a draft. The API accepts it, and the checks above used the API, but the draft editor leaves mandatory courses out of its list. So the probation, unattended and failed students can't be finished in the website unless a removal is approved.

## Three rows and View all on every dashboard (2026-11-25)

On `feat/ui-motion` from `main` at 1208577, on a throwaway local database with no `.env` loaded; swap requests used mocked responses.

- **Browser (headless Chrome, 1440; coordinator and student also at 1280 dark):** every list on the five dashboards shows at most three rows. Each in-place button opened to its full count and closed back to three. No script errors or page overflow.
- **Found and fixed:** keyboard focus was lost while extra hours loaded, and rejected override requests hid pending ones.
- **Not tested:** a screen reader, more than 100 extra-hours requests, and the swap lists with real records.

## Dashboards for every role (2026-11-25)

On `feat/ui-motion` from `main` at 3103e1d. Everything ran on a throwaway local MongoDB 7.0 replica set with a separate API and client, and no `.env` loaded.

- **Browser (headless Chrome; 1280, 1440 and 1920 wide; light, and dark at 1440):** advisor, coordinator, administrator, normal student, and advising students with no schedule, one ready for review and one processed. No script errors or page overflow.
- **Numbers:** all 30 linked numbers and bars open a list with exactly that count.
- **Permissions:** `/api/terms/current` answers 401 signed out and 200 for all five roles; `/api/terms` stays 403 for everyone but administrators.
- **Failures:** with one source blocked at a time, only that panel fails, with a retry.
- **Advisor:** rejecting updates the count and history and moves focus to the panel heading. An advisor outside the advising system (simulated profile response) sees an explanation and no refused requests.
- **Keyboard:** Tab reaches the numbers, then the rows, with a visible outline (checked on the administrator dashboard).
- **Contrast, calculated from the rendered tokens:** every text pairing on the new panels is 4.52:1 or better in both themes. Badges on hovered rows were 4.12:1 to 4.43:1 in the first draft; the row hover color was changed. Badges on hovered **table** rows still use `--bg-hover`, where the lowest pairing is 4.12:1; that is older and not fixed.
- **Defect found, not fixed:** Approve on an advisor's override request answers 400, because since 5e23735 the API needs a replacement session that the dashboard has never sent.
- **Defect found, not fixed:** `server.js` calls `reseedOverrides()` at every start, which deletes every override request in the connected database.
- **Not tested:** a screen reader, browser zoom, real Google Calendar setup, a normal student with a schedule group and open swaps, very long names, and large numbers of records. The "Now" label and the next-day classes list weren't seen; "Next" was.

## Visual refinements: type scale, cards, figures (2026-11-20)

- **Changed:** `h1` 24px and `h2` 18px globally; cards white with a border and no shadow; default button hover darkens instead of turning white; `--text-muted` now uses the secondary color; tabular figures in tables, `dd`, badges, the wallet balance, extra-hours totals and list counts; calendar and header-badge sizes moved onto `--text-*`; sign-in radii and weights matched to the app (control heights unchanged). Removed unused `--transition` and `--shadow-card` tokens.
- **Checked:** `npm run build` in `client/` passes. Contrast was not rechecked: the button hover is a new color, and card backgrounds and muted text changed.
- **Not verified:** no page has been viewed in a browser after these changes. Pages to check first: headings on pages whose `h2` had no override (now 18px instead of 20px), every card in dark mode, and the sign-in pages.

## Motion, sliding sidebar highlight and dark mode (2026-11-12)

- **Checked:** `npm run build` in `client/` passes. `motion.css` uses no `transition: all` and no `ease-in`, and its animations change only `transform` and `opacity` (the knob's press stretch changes `width` on a 16px element, and the existing desktop sidebar slide still changes `margin-left`). Every dialog, including confirmations, uses the shared `Dialog`, so all get the entrance.
- **Contrast, calculated (WCAG formula, not measured in a browser):** in light mode, grey text on a calendar session block is 4.70:1 and on its hover 4.57:1; white on the green button is 5.60:1. In dark mode, all text pairings are 4.72:1 or better (lowest: secondary text on a hovered session); blue and red badge text on their tints are 5.18:1; dark button text on the blue, green and red buttons is 7.35:1, 8.02:1 and 7.36:1. The switch's tracks and knob are 3:1 or better against their surroundings. Three first-draft pairings failed (4.39:1, 4.36:1 and 4.33:1), and the first switch track was 1.63:1; all were corrected before this entry.
- **Shared database observed:** on 2026-11-11 the team's Atlas database had users but no academic terms or courses, so schedule screens were empty there. Browser testing used a throwaway local database instead. Restoring the shared data is a team decision, because the seed scripts delete data.
- **Not verified:** the animations, the sliding highlight and dark mode haven't been watched in a browser and recorded; that, a walk through every page in dark mode, keyboard use of the switch, and Windows' "Animation effects" off are still to do.

## Interface review against the UI/UX workshop notes (2026-11-11)

**Method:** a browser script outside the repository, on Edge at 1280x720, with sample API responses because the local database holds only users. `npm run build` passes in `client/`.

- **Extra-hours request page, 11 of 11 checks** for a coordinator, an advising student and an advisor:
  - layout: one surface in the right section order, with the next-step notice above it;
  - actions: Reject quiet and before Approve, and Withdraw quiet, with the settlement button keeping its own width;
  - unchanged behavior: an empty note still blocks approval, and Reject still asks first.

  No request was approved, rejected, withdrawn or settled. The client ran on port 5175 with the browser's cross-origin check relaxed, because the API accepts only 5173.
- **Weekly calendar:** on a student's schedule with sample sessions, the blocks read "Lecture L1", "Tutorial T3" and "Lab LB2", and so do their screen-reader labels. Checked on Member 3's branch, and again on this branch.
- **Calendar sync card:** the new button order was reviewed in code only.
## Req 82: reopen a processed advising schedule (2026-11-11)

- **Setup:** as for Req 80 below: a throwaway in-memory replica set, `seed:evaluation`, real HTTP requests, mail pointed at an unreachable local port. Schedules were built through the Req 76 and Req 80 APIs, then set to `processed` with a direct write, because processing (Member 8's Req 81) isn't built.
- **Passed (31 of 31):** the student saw the processed schedule first. 401 without a token; 403 for an administrator and the student; 404 for malformed, unknown and standard-schedule IDs; 400 for a missing, blank, non-text or 1001-character reason and a missing `expectedUpdatedAt`; 409 for a stale one, each leaving it processed. Reopening gave 200 and saved draft status, the trimmed reason, `reopenedAt`/`reopenedBy`, and cleared `readyForReviewAt`/`readyForReviewBy`; sessions and seat counts were unchanged; exactly one `ScheduleActivity` entry held the student ID, `reopened`, version 2, the advisor's name, email and role, the reason and the time; the draft view showed `canEdit` and the reopening; the student got one notification without the reason. The student then got 404 on `GET /api/schedules/me`, and the workflow status read Reopened. Reopening a draft or a ready-for-review schedule gave 409. The reopened draft was editable, was marked ready again, became visible to the student again, and read Ready for Student Review. A second reopening by a coordinator added a second entry, recorded as version 1 when `processedVersion` was missing. **Two reopenings at once: one 200, one 409, one entry.** 409 with no entry after the advising deadline, and 409 for a deactivated student. Reqs 76 (36), 77 (17), 78 (15), 79 (11) and 80 (26) were rerun afterwards and passed.
- **Not tested:** the screens in a browser; `npm run build` passes. Processing itself (Req 81) and reading the history (Reqs 123–126), which aren't built.

## Req 80: mark ready for student review (2026-11-11)

- **Setup:** as for Req 76 below: a throwaway in-memory replica set, `seed:evaluation`, real HTTP requests, results read back from the database. Mail pointed at an unreachable local port, so no message left the machine; in-app notifications were still created and the API reported that the email couldn't be sent, as designed. Fixture offerings were written directly; sessions were assigned through the Req 76 API.
- **Passed (26 of 26):** the fixture draft had no blocking issues. 401 without a token; 403 for an administrator and a student; 404 for malformed and unknown IDs; 400 without `expectedUpdatedAt`; 409 for a stale one, an empty draft, missing sessions (the response listed the three blocking issues) and an unpublished offering, each leaving the schedule a draft. A valid draft gave 200 and saved the status, `readyForReviewAt`, `readyForReviewBy`, `updatedBy` and `__v` + 1; the draft view showed `canEdit: false` and who marked it; the student got one in-app notification. The student then saw the schedule through `GET /api/schedules/me` (4 sessions) and got 403 changing sessions or saving the draft. Staff got 409 changing sessions, saving, or marking again. The workflow status read "Ready for Student Review". **Two staff marking at once: one 200, one 409, one notification. A session removal and a mark sent at once from the same draft view: exactly one succeeded, and the schedule was never ready with a missing session.** 409 after the advising deadline and for a deactivated student. Reqs 76 (36), 77 (17), 78 (15) and 79 (11) were rerun afterwards and passed.
- **Not tested:** the screens in a browser; `npm run build` passes. Real email delivery. Slot-change requests, which aren't built (Members 7 and 8).

## Req 79 validation with real session assignment (2026-11-11)

Req 79 is Member 1's and was built and tested on 2026-11-06 (see "Draft validation checks, Req 79" below). That run simulated assigned sessions with direct writes and listed real session assignment as not tested. This closes that gap now that Reqs 76–78 exist. No validation code was changed.

- **Setup:** as for Req 76 below: a throwaway in-memory replica set, `seed:evaluation`, real HTTP requests. Sessions were assigned, changed and removed only through `PUT …/offerings/:offeringId/sessions`; offering changes an administrator would make (session times, capacity, publication, deletion) were written directly.
- **Passed (11 of 11):** with nothing assigned, every required session type is reported missing. After assigning only a lecture, only the tutorial is reported. With every offered session assigned, the course has no session, clash or capacity issue, and a second course whose offering lacks the tutorial and lab its hours need reports only those, saying an administrator must add them. After assignment, moving a session's time onto another reports `clash`; lowering capacity below the assigned seats reports `capacity` (4 of 3); an exactly full session the student holds reports nothing; unpublishing reports `unpublished`; deleting an assigned session reports `session_missing`. Removing the tutorial through Req 78 brings back the missing-tutorial issue. A coordinator can check, an administrator gets 403, and checking writes nothing.
- **Observed:** because Reqs 76 and 77 refuse overlaps and full sessions, `clash` and `capacity` can now only appear when an offering changes after assignment, or between sessions saved before these checks existed.
- **Not tested here:** mandatory courses, prerequisites and credit hours with real assignment (they don't depend on sessions and were covered on 2026-11-06), and the validation panel's refresh after an assignment in a browser.

## Req 78: remove an advising student's sessions (2026-11-11)

- **Setup:** as for Req 76 below: a throwaway in-memory replica set, `seed:evaluation`, the API on a test port, real HTTP requests, results read back from the database. Fixture offerings and drafts were written directly.
- **Passed (15 of 15):** 403 for an administrator. Removing only the lab released that seat, kept the lecture and tutorial, returned `changes` `[lab: group 1 → null]` and said "lab session was removed and its seat released". **Two staff removing the same session at once from the same draft view: one 200, one 409, and the seat was released exactly once.** The released final seat was taken by another student straight away. A removal racing another student's attempt to take that seat kept the count within capacity (in this run the take came first and got 409). Removing all sessions removed the entry and released the seats, after which saving the draft without the course succeeded. Removing with nothing assigned gave 400. A removal when the count had drifted to 0 left it at 0. 409 with the seat kept after the advising deadline and on a ready-for-review schedule. Final seat counts equalled the seeded counts plus the schedules holding each seat. Reqs 76 (36 of 36) and 77 (17 of 17) were rerun afterwards and passed.
- **Not tested:** the confirmation dialog and buttons in a browser; `npm run build` in `client/` passes. The race tests ran once, and which side of the removal-versus-take race wins isn't controlled.

## Req 77: change an advising student's sessions (2026-11-11)

- **Setup:** as for Req 76 below: a throwaway in-memory replica set, `seed:evaluation`, the API on a test port, real HTTP requests, results read back from the database. Fixture offerings and drafts were written directly.
- **Passed (17 of 17):** changing only the lecture released the old seat, took the new one and left tutorial and lab untouched, and the response listed the move ("lecture moved from group 1 to group 2"). Changing into a full session gave 409 and the student kept the old session and seat. Changing into a session overlapping another course gave 400 with nothing moved. A coordinator changed tutorial and lab together, taking a tutorial's final seat. A stale change gave 409. **Two staff changing two different students into the same final seat at once: one 200, one 409; the loser kept their old seat.** Three concurrent changes on different drafts all succeeded with exact counts. Changing a session an administrator had deleted took the new seat without a negative count. Removing only the lab kept the other sessions. A ready-for-review schedule refused changes (409). Final seat counts equalled the seeded counts plus the schedules holding each seat. The Req 76 suite was rerun after moving the logic into `services/sessionAssignment.js`: 36 of 36 passed.
- **Not tested:** the screens in a browser (the user is testing them by hand); `npm run build` in `client/` passes. The race tests ran once.

## Req 76: assign an advising student's sessions (2026-11-11)

- **Setup:** a throwaway in-memory MongoDB 7.0.14 single-node replica set (`mongodb-memory-server`), seeded with `seed:evaluation`, and the API started against it. No shared or `.env` database was used. A script outside the repository sent real HTTP requests and read results back from the database. Fixture offerings and sessions were written directly, because the seed has no offering in the open Winter term and no course was eligible for the seeded students there; the draft's `selectedCourses` was also set directly for the same reason.
- **Passed (36 of 36):** 401 without a token; 403 for an administrator and a student; 404 for malformed or unknown schedule IDs, a malformed offering ID and a normal student's schedule; 400 for malformed, non-string, unknown and wrong-type session IDs, a missing `expectedUpdatedAt`, and an empty choice; 400 for overlapping sessions of the same course and with another course's assigned session, with no seat taken. Assigning a lecture, tutorial and lab saved the slot IDs, added one seat to each, incremented `__v`, and Req 75 then showed the tutorial full. A stale `expectedUpdatedAt` gave 409 with no seat change; repeating the same choice gave 200 with `changed: false` and no seat change. A non-assigned advisor changed the lecture (old seat released, new one taken) and a coordinator assigned another course. A full session gave 409 with the count unchanged. **Two staff requests at once for the final seat: one 200, one 409, count equal to capacity. Five at once for three seats: exactly three succeeded, count 3.** All-null removed the entry and released the seat. Saving a draft without a course that has sessions still gives 409 (Member 1's rule), and Req 79 validation still answers. 409 for an unpublished offering, a ready-for-review schedule, a passed advising deadline and a deactivated student. Final seat counts equalled the seeded counts plus the schedules holding each seat.
- **Not run:** "course not in the draft's saved courses" (409) and "offering from another term" (404), because the fixture data had no second offering at that point; the code paths exist but were not exercised. A standalone MongoDB (expected 503) was not tested. The race tests ran once.
- **Not tested:** the screens in a browser. `npm run build` in `client/` passes. Reqs 77 and 78 behaviour beyond what is listed above.

## Reqs 38 and 39: view and withdraw my swap requests (2026-11-11)

Member 1's slice, on top of Member 4's Reqs 35 and 37. Everything ran against a test API on port 5056 and a test client on port 5181, using the throwaway database `swap38_test` seeded with `seed:evaluation`. The development database `university_scheduling` was not used by any test. The scripts are outside the repository. The seed has no groups or schedules, so a script inserted three published groups with the same two courses (3CS1-3CS3) into `swap38_test`, gave Nora Normal, Hassan Normal and an extra student, Omar Normal, processed standard schedules, and every request was then created and completed through the real Req 35 and 37 routes.

**API: 41 of 41 passed.**
- **Access:** 401 without a token and 403 for an advising student and a coordinator, on both routes.
- **`GET /mine`:** two empty lists, not 404, when there are no requests. An open request is listed with the effective status, label, term name and deadline, both group snapshots and the four stored sessions, and `canWithdraw: true`. No `requester`, `completedBy` or `requesterSchedule` field is sent, and another student's list does not include it. Newest first. A completed request shows the group moved into; the completing student sees it in `completedByMe` with the groups the right way round and no identities. A request closed by `completed_other_swap` shows that reason.
- **Withdraw:** a malformed id, an unknown id and another student's request all answer 404 with the same sentence, and the other student's request stays open. Success returns the agreed message; reading the document back showed `withdrawn`, `withdrawnAt` and `withdrawnReason: "student"` even though the body tried to set other values. No notification was created. Withdrawing again, a completed request and an auto-closed request each gave the shared 409 sentence. A new request could be submitted after withdrawing.
- **Expired:** with the term's swap deadline moved into the past, the request read as Expired with no Withdraw, withdrawing gave the expired 409, and the stored status stayed `open`; restoring the deadline made it Open again.
- **Race:** withdraw and complete sent together, 1 run in the suite plus 20 staggered runs: exactly one 200 and one 409 every time (3 withdrawals and 18 completions won), with the stored status and both schedules matching the winner.
- **Neighbours:** Req 34's swap options still answer 200, and `/api/swap-requests/eligible` (Req 36, not built) still answers 404 rather than being matched by the new routes.

**Frontend:** `npm run build` passed, with only Vite's existing chunk-size warning. Browser-tested in headless Microsoft Edge driven by puppeteer-core (Claude in Chrome was not connected), **13 of 13 journey checks passed** on the final run, and the screenshots were inspected:
- empty card with the next step; submitting through See other groups adds an Open row without a reload; reopening See other groups explains the open request and offers no submit;
- Details shows the saved weekly schedule, Escape closes it and focus returns to Details;
- Withdraw asks first with focus on Cancel; Escape cancels with nothing changed; confirming shows Withdrawn;
- an out-of-date page (request completed through the API) shows "This swap request was already completed." and reloads to Completed;
- the completing student sees "Swaps you completed" without the other student's name; an auto-closed request is explained; Expired offers no Withdraw;
- a simulated 500 on `/swap-requests/mine` only (request interception) shows the card's error with Try again while the schedule stays usable, and retrying recovers;
- no horizontal overflow at 1280x720 or 1920x1080; an advising student sees no card and makes no swap-request calls.

**Defects found and fixed during testing:** after a withdrawal, keyboard focus fell to the top of the page because the Withdraw button disappears; it now moves to the card heading, re-checked by keyboard. The list's Withdraw was a solid red button; it is now secondary, like Disconnect on the calendar card, with the danger style on the confirmation's "Withdraw request" only.

**Resolved from the Req 35/37 notes:** the See other groups dialog no longer relies on Req 35's 409 for a student with an open request.

**Not claimed:** no screen reader or browser zoom test. Double-clicking Withdraw was not tested separately; the button is disabled while saving and the confirmation stands in front of it. The deadline displays as 02:00 because the seed stores midnight UTC and the page shows Cairo time; Member 4's dialog formats it the same way. Req 36's screen, where another student completes a request, does not exist yet, so completion in these checks came through the API.

**Incident during testing:** drive C: ran out of space mid-run, and the local MongoDB service stopped itself (WiredTiger error 28). After the user freed space and restarted it, MongoDB recovered from its journal, and `validate` passed on every collection of `university_scheduling` and `swap38_test`. The browser checks above were all run after the restart.

## Google Calendar synchronization, Req 116 (2026-11-10)

Member 10's independent slice. The API adds encrypted Google OAuth connections and idempotent processed-schedule synchronization under `/api/calendar`; the existing My schedule page adds the connection/sync card. No graduation-plan or exit-exam code owned by Member 8 was added.

**Backend: 27 of 27 HTTP checks passed.** A throwaway in-memory MongoDB 7.0.14 database and deterministic Google OAuth/Calendar substitute were started only for this run and torn down afterward. Neither `server/.env` nor the development/Atlas database was connected to. The outside-repository harness covered:

- no token (`401`), advisor role (`403`), disconnected and connected status, responses containing no refresh-token material, and the saved credential being encrypted rather than plaintext;
- narrow `calendar.app.created` scope, offline access, one-time expiring state, successful callback redirect, state replay refusal and denied consent;
- unknown body fields and malformed term IDs (`400`), a student without a connection (`409`), and a schedule not yet processed (`409`);
- creation of two weekly/biweekly events with course code/name, slot type, Cairo timezone, room and instructor; retry updated the same two provider IDs without duplication;
- deletion of a stale event, provider failure (`502`) followed by a successful retry, and two concurrent syncs producing exactly one success and one lock conflict (`409`);
- recreation of a deleted app-owned calendar, revoked access persisting `needsReconnect`, local disconnect and repeated-disconnect refusal; disconnect left existing provider events intact as the UI promises.

**Frontend:** `npm run build` passed. Vite reported only its existing chunk-size warning. Browser-tested on the real React/Express application with long course, instructor, student, room and group names at 1280x720 and 1920x1080. The connected card, disconnected card, successful two-event synchronization, last-sync refresh and wrong-role page all displayed correctly with no horizontal clipping or console errors. A double-click emitted one sync request. Keyboard testing showed visible focus, the destructive confirmation focused Cancel, Escape closed it and focus returned to Disconnect.

**Not claimed:** no real Google account was connected because this checkout has no Google OAuth client ID/secret or registered callback. The provider substitute exercised the same HTTP contracts and failure statuses but is not evidence of Google's consent-screen configuration or real event delivery. The advising-student happy path still needs Member 8's Req 81 schedule-processing implementation; the same API/UI already accepts that role once its schedule is `processed`. A screen reader and browser zoom were not tested in this slice.

## Graduation planning and exit-exam decisions, Reqs 104-114 (2026-11-23)

Member 10's remaining slice. The implementation adds the shared graduation-plan and
exit-exam persistence, Advisor draft lifecycle, Coordinator lists/decisions, accepted-student
view, post-state-change notifications and accepted-plan evidence used by extra-hours. Member
8's Req 108 exit-exam request writer and Req 115 student request view were deliberately not
implemented or simulated.

**Backend: 38 of 38 real HTTP checks passed.** The outside-repository harness started the
real Express app with a throwaway in-memory MongoDB database and synthetic local accounts,
terms, courses, transcripts and requests, then stopped it. It did not load `server/.env`,
connect to the development/Atlas database or run a destructive seed. The suite covered:

- authentication, Advisor/Coordinator/student role guards, malformed IDs, unknown body
  fields, scoped plan visibility and private drafts hidden from other Advisors and
  Coordinators;
- authoritative remaining-course/term options, incomplete private draft save, one plan per
  student, edit/delete/version checks and submitted-plan immutability;
- season, prerequisite and per-term credit-limit enforcement; complete submission,
  Coordinator search/filter, rejection back to a private draft, resubmission, acceptance and
  final decisions;
- exit-exam Coordinator-only search/filter/detail, approval only for the single remaining
  failed course, and decision finality;
- accepted-plan visibility only to its owning advising student, term-specific recent
  graduation evidence, submission/decision notification rows, and a second draft's clean
  deletion path.

Two defects were found by the first full run and fixed before the passing run: the populated
student omitted GPA, which made the readiness calculation use incomplete data; and the
one-plan rule relied only on an index that might still be building in a newly started
database. Plan population now includes GPA, and creation checks for an existing student plan
before insert while retaining the unique index/race error handling.

**Frontend:** `npm run build` passed with Vite's existing chunk-size warning only. The real
React/Express UI was driven against a separate in-memory database. The Advisor list, private
draft detail/editor, save, submission-readiness explanation and unsaved-work dialog were
checked; the Coordinator plan and exit-exam tabs, student-ID search, private-draft exclusion,
plan acceptance and exit-exam approval were checked; an advising student read an accepted
plan and was refused at a Coordinator URL. Long names/course titles were used. The pages were
visually checked at 1280x720 and 1920x1080, Escape closed the unsaved-work dialog and returned
focus to its trigger, and the browser console contained no warnings or errors.

**Regression and limits:** Member 10's 27-check Google Calendar HTTP suite was rerun after the
graduation changes, and the client production build passed. Email transport was not delivered
to real GUC inboxes; notification rows and failure-safe state changes were checked locally.
No screen reader, browser zoom, load/penetration test or production database migration was
performed. Member 8 should reuse the shared draft foundation for its Req 103 ownership;
Reqs 108/115 remain unimplemented Member 8 dependencies.

## Member 8 graduation and exit-exam work, Reqs 103, 108, 115 (2026-11-25)

- Req 103 was audited against the shared Member 10 plan workflow. The existing Advisor student-record entry point, private draft editor, server-side season/prerequisite/term-hour validation, approved exit-exam replacement, and complete-plan submission gate cover its planning behavior; no duplicate plan implementation was added.
- Reqs 108 and 115 now use the existing `ExitExamRequest` model and Req 109 Coordinator decision flow. Advisors can retrieve the one remaining failed-course candidate and submit an explanation; the API verifies the active advising student and exactly one matching remaining failed course. Advising students can read their own request list and Coordinator response. Request submission notifies active Coordinators under Req 120.
- **Passed:** server `node --check` for changed modules, client production build (2,114 modules; existing over-500 kB chunk warning), and `git diff --check`.
- **Not tested:** live HTTP/API workflows, database persistence and duplicate-request races, browser journeys/visual layout, or notification delivery. No API was started because no disposable database was configured; no seed or live database change was made.

## Swap-request shared foundation, Reqs 35-39 (2026-11-07)

Member 4's unblocking change for Member 1: the `SwapRequest` model, the `utils/swapRequests.js`
helper and the mounted-but-empty router. **No requirement is implemented, so nothing here is
evidence that Reqs 35-39 work.** No database was seeded, written to, or connected to.

**What was actually checked**, with the API imported in process and served on spare port 5099:

- `node --check` passes on the three new files and on `app.js`.
- `app.js` imports cleanly with the new router mounted, and the `SwapRequest` model registers.
- The schema declares the four intended indexes, including the partial unique index on
  `{requester, academicTerm}` with `partialFilterExpression {status: "open"}`.
- `effectiveSwapStatus` returns `open` before the deadline, `expired` for an `open` request
  past it, and leaves `completed` and `withdrawn` unchanged regardless of the deadline. With
  no term passed it returns the stored status, as documented.
- `swapRequestConflictMessage` returns the three specified 409 sentences, and `null` while a
  request is still actionable.
- Over HTTP: `/api/swap-requests` returns 401 without a token and 401 for a malformed token,
  on both GET and POST, so the role guard runs before anything else. An unknown route still
  returns the standard 404, so mounting did not disturb existing routing.

**Not checked:** the partial unique index was read from the schema, not built on a server, so
it is not proven to reject a second open request in practice. No seeded data, no browser, and
no client build, because no client file changed. MongoDB creates the index when it first syncs
it, which has not happened yet.

## Reqs 35 and 37: submit and complete a whole-schedule swap (2026-11-07)

Member 4's implementation, on top of the shared foundation above. `controllers/swapRequests.controller.js` is new; `utils/swapRequests.js` gained `serializeSwapRequest`; both routes are mounted. The frontend change is in `StudentDashboard.jsx`'s existing "See other groups" dialog (Req 34's screen), which now lets a normal student select one or more groups and submit.

**Backend: 47 of 47 automated HTTP tests passed**, run with `node test/swap-slice-a.test.mjs` (gitignored, not committed) against the real Express app and a throwaway database on an isolated one-member replica set started on port 27018 for the run and torn down afterward. The development database (local or Atlas) was never connected to by this suite.

- **Req 35 (submit):** auth/role guards (401, 403); every body-shape refusal (missing/empty/non-array/malformed/duplicate group ids, bad `academicTermId`); no processed schedule (404); own group, unpublished group, wrong-course-set group, two unavailable groups together (409, naming the groups); unknown group id (409, generic wording); deadline passed (409); happy path with every response field checked, including that the snapshot session carries no `offeringId`/`slotId` and the response never exposes `requester`/`completedBy`; a second open request refused (409, and confirmed only one document exists).
- **Req 37 (complete):** auth/role guards; malformed and unknown ids both 404 with identical wording; completing your own request (400); every revalidation rule firing on live data, not the snapshot (group not desired, no processed schedule, deadline, the Req 30 staleness check, requester schedule not processed, course sets diverged, a group unpublished, an extra-hours-owned entry refused rather than silently reassigned); confirmed every refusal left both schedules and the request byte-for-byte unchanged. Happy path: both schedules exchanged whole (verified entry-for-entry), neither student's course set changed, every slot's `assignedCount` identical before and after, the stored request's `completedBy`/`completedAt`/`completedIntoGroup` correct, both students notified with neither one's name, email or student ID appearing in either message. Completing twice, and a different eligible student completing an already-completed request, both gave the same 409. A completed request's requester could submit a fresh one afterward from their new group.
- **The agreed edge cases:** the completer's own open request auto-closed as `withdrawn`/`completed_other_swap` in the same transaction. Two simultaneous completions of the same request: exactly one 200 and one 409, the loser's schedule untouched, capacity unchanged. The "first valid completion wins" rule holds under real concurrency, not just in sequence.
- **Not exercised by the automated suite:** the 503 "transactions unavailable" path (it needs a deployment without a replica set; asserting it would require spinning up a second, non-replicated MongoDB instance, which wasn't done this round). SMTP delivery itself is mocked by the existing Ethereal-based `notifyUser` in development, as it is for every other feature that calls it.

**Frontend:** `npm run build` passed. Browser-tested by the user directly against a throwaway API and an isolated replica-set database (ports 5098/5180/27018, torn down afterward; the real `.env`-configured database was never touched): logged in as a seeded normal student with one real eligible group (built through the actual Req 22/27/28/29/30 endpoints, not fabricated), opened "See other groups" on My schedule, selected a group, submitted, and saw the green confirmation message. I could not drive this click-through myself: no browser-automation tool was available in this session, so this step was done by the user, not by me.

**Not checked:** Req 38 (view my requests) and Req 39 (withdraw) do not exist yet, so the dialog cannot yet disable itself for a student who already has an open request; it currently relies on the 409 from Req 35 for that case, as documented in architecture.md. Req 37 has no UI in this slice by agreement; it is Member 5's Req 36 screen that will call it. The 1280/1920-width and keyboard-only sweep from the UI/UX checklist was not separately repeated for this one dialog.

## Offering copy checks, Req 24 (2026-11-06)

Everything ran against test APIs on ports 5055 and 5056 and a test client on port 5181, using the throwaway database `offering_copy_test` seeded with `seed:evaluation`. The development database was not touched. The scripts are outside the repository.

**API: 43 of 43 passed** (on a re-seeded database; see the first-run note below).
- **Access:** 401 without a token; 403 for a coordinator.
- **Validation:** empty body, missing target, malformed or non-string ID, the same term twice, and a source that starts after the target give 400 with readable messages. Unknown terms give 404, and malformed JSON gives 400.
- **Copying:** only published offerings were copied. Skipped with reasons: an inactive course, a course already in the target, eligible groups that no longer fit the course's major, and Winter-only courses into a Spring term.
- **Flags:** a room clash and a shared-instructor clash were listed. A deactivated instructor was left off and named.
- **Read back:** each copy is unpublished in the target term, created by the administrator, with new slot IDs, `assignedCount` 0 (the source had 12) and remaining capacity equal to maximum capacity. Slot fields and eligible groups match. The source and the existing target offering were unchanged.
- **Repeats and timing:** a repeat run copied nothing. Two runs at once left 3 offerings and no duplicates, but the result can't show whether the second run actually overlapped.
- **Existing endpoints:** create still blocks a clash with its old message; editing a clashing copy is blocked until the clash is fixed; a copy can be published; the list works.
- **First run, 42 of 43:** the test picked advisors by database order and mislabelled one; the code had named the right person. The test now looks advisors up by email.

**Browser: 17 of 18 passed** (headless Edge through puppeteer-core, at 1280×720 and 1920×1080). Screenshots were looked at.
- **Journey:** the header button; defaults (the shown term, and the latest earlier term); copy; a result with one item to check, two clean copies and two skipped; the list behind refreshed at once; "View copied offerings" filtered to the term and Unpublished; a repeat run says nothing was copied and offers no View button.
- **Blocks and errors:** the earliest term explains there's nothing earlier and has no Copy button; an empty source shows an inline message without sending a request; a simulated 500 shows the API message and keeps both selections; a double-click sends one request.
- **Keyboard:** opening with Enter focuses "Copy into", Escape closes it, and Close returns focus to the button.
- **Wrong role:** a coordinator sees "You don't have access to this page" and no copy button.
- **The one failure:** the console logged `favicon.ico` 404s from the Vite dev server, which this feature doesn't cause.
- **Three expectations were wrong on the first browser runs,** not the app: the seed has a term earlier than Winter 2026/2027; the simulated 500 lacked a CORS header, so the dialog correctly showed "We could not reach the server."; and an aborted run had already copied into the target. Each run now uses its own new target term.

`npm run build` passes.

**Not tested:** axe or a screen reader, browser zoom, the offering detail and editor screens in a browser (their API paths were tested), and a deleted course in the source, which the API's delete guard prevents.

## Draft validation checks, Req 79 (2026-11-06)

Everything ran against a test API on port 5001 and a test client on port 5174. The throwaway database `member1_draft_test` was dropped and re-seeded before each run, and mail was off. The development database was not touched. The scripts are outside the repository.

**API: 37 of 37 passed.** The test courses had exact hours and were created, unpublished and deleted through the admin API.
- **Access:** 401 without a token; 403 for students, administrators and advisors outside the advising system; 404 for malformed and unknown IDs.
- **Each check:**
  - unpublished and deleted offerings;
  - mandatory courses: offered but missing is blocking, not offered this term is information, and one already in the draft isn't reported;
  - a prerequisite on a mandatory course;
  - credit hours: 32 over 30 with the numbers; 3 settled extra hours make it fit; an approved but unpaid request doesn't count; semester 2 has no allowance;
  - sessions: missing tutorial; an offering with none; 0 tutorial hours need none; a course missing both; an assigned session that no longer exists; a deleted course not double-reported;
  - exactly one real clash, with both times named;
  - a lab over capacity (3 of 2).
- **The whole result:** the blocking count, blocking issues first, no database IDs, and the database is unchanged.
- **Other cases:** a complete draft has no issues; an empty draft reports only real mandatory courses; a ready-for-review schedule can be checked; a coordinator can check.
- **The first run passed 37 of 37,** so every check was reread. Two were weaker than their names: one would pass with no issues, and one checked half its name. Both were tightened and rerun.
- **Simulated with direct writes:** assigned sessions (Member 3's Reqs 76 and 77 aren't built), failed transcripts, a settled extra-hours request, a semester-2 student, and a ready-for-review status.

**Browser: 26 of 26 passed** (Edge, axe-core).
- **Schedule tab:** the summary counts; groups appear in fixing order; Blocking and Information are written as text; issues name courses and sessions.
- **Editor:** the validation card; no stale note before a change and the stale note after one; beside the courses at 1920. Saving rechecks: 19 issues dropped to 15 after removing a course, and the save message confirms the deleted course was dropped too.
- **States, simulated:** a failed check offers Try again and leaves the tab usable; retry recovers; a slow check shows "Checking the draft...".
- **Other screens:** a complete draft shows "No issues found"; a coordinator sees validation; an administrator sees neither the section nor an error.
- **Accessibility and layout:** axe clean on both screens; one `<h1>`; no sideways scroll at 1280 and 1920. Screenshots were looked at.
- **One expectation was wrong,** not the app: a save also drops a deleted offering, so 4 issues went, not 3. The check now reads the save message.

**Defect found and fixed:** a saved course removed in the editor was offered back with semester "—" and prerequisites "None", because the draft view didn't send them. It now sends `recommendedSemester` and `prerequisites`, and the browser checks confirm semester 5.

**Regression:** draft API 152 of 152, plus 3 of 3; draft browser 68 of 68; extra-hours API 134 of 134; neighbouring screens 12 of 12. One outdated layout check (preferences level with the courses) was updated, because validation now sits above preferences. `npm run build` passes.

**Not tested:** a screen reader, browser zoom, and real session assignment.

## Extra-hours takeover checks (2026-11-06)

Member 1 took over Member 6's Reqs 72, 83, 85, 87, 90, 96, 97, 100 and 102 on `feat/member-6-extra-hours`. These are the current evidence for them. Everything ran against a test API on port 5001 and a test client on port 5174, using the throwaway database `member1_draft_test`. That database was dropped and re-seeded before each run, and mail went only to an Ethereal test inbox. The development database was not touched. The scripts are outside the repository.

**Extra-hours API: 134 of 134 passed.** The test courses had exact hours and were created through the admin API.
- Access on all 11 routes for every role, including advisors outside the advising system.
- **Req 83:**
  - Options and preview: the allowance and the draft's 28 hours, with courses with no sessions counted. Courses already in the draft and unmet prerequisites are refused with their reasons. A repeated course is priced at EGP 1,000 and a new one at 800.
  - Refusals: hours that don't match the overflow; more than 3 extra hours without a verified graduation; probation (explained before typing); a deactivated student; malformed IDs, which get plain messages.
  - Submission: by a non-assigned advisor, read back from the database. A second unresolved request is refused. A draft edited after the preview, even with the same hours, gives exactly 409.
- **Req 85:** partial student-ID search; "no match"; `sort=waiting`; an advisor's own list against a student's record list.
- **Req 87:** a note is required; the action must be valid; an advisor can't decide; rejecting stores the note; a second decision gives 409; approval moves to Awaiting payment choice and leaves the draft unchanged. A draft edited after submission blocks approval.
- **Req 96:** only the submitter withdraws; withdrawing twice, or a rejected request, gives 409.
- **Req 90:** a bad choice; another student's request (404); Pay Now; retrying the same choice returns the same result; switching gives 409; next installment.
- **Reqs 97, 100 and 102:**
  - The student's own history.
  - Staff filters by status, option, Cairo date range, an impossible date, start after end, and student ID, for both coordinator and administrator.
  - A refund credits the wallet exactly once, with one refund transaction, and a repeat is replayed with no second credit.
  - Cancelling a deferred charge credits nothing and cancels its installment charge.
  - The refunded or cancelled course leaves the draft, and the history is kept.
- **Notifications:** none of the extra-hours notifications contains a database ID.
- **Simulated:** settlement used Member 6's `buildExtraHoursFinancialRecord` and `buildExtraHoursInstallmentCharge`, as Reqs 91 and 92 will. Activation added the course to the draft. A failed transcript was inserted directly.

**Extra-hours browser journey: 68 of 68 passed** (Edge, axe-core).
- **Advisor:** a non-assigned advisor starts a request from the Schedule tab. The student is shown read-only, the term label reads Draft, and the hours are filled in. Focus moves to the review after Preview. Double-click submits once.
- **Coordinator:** the dashboard shows the pending count, with no refresh button. The requests page lists waiting requests first and searches by student ID through the address. Approving without a note shows a field error and moves focus. Rejecting asks first, and Escape closes it.
- **Student:** the dashboard notice, a disabled confirm until an option is chosen, then Pay Now. The financial history's empty state, then the record dialog.
- **Financial records:** a refund needs a reason, credits the wallet by EGP 1,600, and the row then reads Refunded.
- **Failures, simulated:** the form, the financial list and the dashboard each fail, then retry and recover.
- **Wrong roles:** refused on the screens.
- **Accessibility and layout:** axe clean on every screen checked; one `<h1>`; no sideways scroll; app date format; buttons as wide as their labels; the shared back-link style. Screenshots at 1280 and 1920 were looked at.
- **Earlier runs failed** because of four mistakes in the test scripts: checking before the page had updated, a filter left set, a date's special space character, and a check that accepted either of two answers. They were fixed and the suite rerun.

**Problems found and fixed during these checks:**
- faint text in the course table (axe);
- full-width buttons and a plain back link (seen in screenshots);
- keyboard focus lost after Preview;
- `seed:evaluation` never cleared extra-hours requests, financial records or installment charges, so a "fresh" database kept old ones, half pointing at deleted students. `seed-courses.js` now clears them: 4, 2 and 1 records became 0, 0 and 0.

**Regression for Member 1's drafts:** draft API 152 of 152, plus 3 of 3 (including the new mandatory refusal and version checks). Draft browser journey 68 of 68. Neighbouring screens 12 of 12 for advisor, coordinator and administrator. `npm run build` passes.

**Not tested in this historical pass:** a screen reader, browser zoom, real payments (Reqs 91 and 92 aren't built), and more than 3 extra hours. Member 10's accepted-plan assessment was added and tested later in the 2026-11-23 section.

**Still open:** secondary text on a hovered table row is below 4.5:1 contrast. That colour is in the shared `base.css`. Notifications and wallet transactions also survive `seed:evaluation`, which predates Member 6.

## Advising draft browser checks (2026-11-05)

Scripted checks in the installed Edge (headless, through Playwright), plus axe-core, all installed outside the repository. They ran against a test client on port 5174 and the test API on port 5001, on the throwaway database `member1_draft_test`, freshly filled by `seed:evaluation`. Offerings were created and published through the admin API, and preferences submitted through the student API. Screenshots were looked at, at 1280, 1440 and 1920 wide.

**Result: 68 of 68 journey checks, and 12 of 12 neighbouring-screen checks, passed.** The first runs had failures, all of them in the test script and none in the app:
- checks that ran before the page finished updating;
- the wrong course chosen after re-seeding changed the list order;
- a "no open term" check run while Spring was still open.

Each was fixed and the whole run repeated on a fresh database.

- **Journey:** a non-assigned advisor creates the draft from the Schedule tab. The dialog offers only open terms with no schedule, refuses an empty choice, and creates only once on double-click. The editor shows preferences in priority order with the note. Two courses are added (one by keyboard). Sessions show remaining seats (33 of 120), a Full label, a biweekly lab and the instructor. Leaving with unsaved changes asks first. Saving only once on double-click returns to "Draft saved.", and the tab lists the courses and who saved them. Editing again, a course is removed and saved. The assigned advisor and a coordinator then see the same draft and can edit it.
- **Two editors:** the second, stale save is refused, and **Reload draft** shows the other person's courses.
- **States, simulated:** a failed save keeps the choices. A failed editor load and a failed sessions load each retry and recover. A slow load shows the loading message.
- **Empty states, real:** no eligible courses (a Spring draft with no Spring offerings), no preferences, and an unknown draft or one opened under another student's record ("Draft schedule not found.", no retry).
- **Locked, simulated:** a deadline in the past gives "View draft" with the reason, and a read-only editor in which sessions can still be viewed. With every term closed, the tab explains who acts next and offers no Create button.
- **Roles:** an administrator reads the schedule with no Edit or Create, sees "No sessions assigned yet" instead of a week of Free, and gets "You don't have access" at the editor address. So does a student. The student's own page doesn't show the draft. Signing in as another advisor in the same browser lands on that advisor's home.
- **Keyboard and accessibility:** the dialog focuses the term, Escape closes it and returns focus, Show sessions sets `aria-expanded`, and Remove moves focus to the Chosen courses heading. axe found no WCAG A or AA issue on the Schedule tab (empty and with a draft), the dialog, and the editor (empty, sessions open, locked).
- **Layout:** one `<h1>`, the tab title names the student, Students stays active in the sidebar, and there is no sideways scroll at 1280, 1440 and 1920 or with a 52-character name. Preferences sit beside the courses at 1440 and above.
- **Neighbouring screens:** Overview, Academic history, Preferences and the student list still work for advisor, coordinator and administrator. Normal students' Schedule tab is unchanged. `npm run build` passes.
- **Existing defects found, not changed:**
  - creating an offering through the admin API ignores `isBiweekly`, so the test set it directly;
  - a refused preference submission says "preferences[1] requires…", which shows a field path to users.
- **Not tested:** a screen reader, browser zoom, and real session assignment (Member 3).

## Req 71: eligible electives in advising drafts (2026-11-24)

- Removed the elective-only rejection from the shared server eligibility rule. The existing published-term, major, season, transcript, prerequisite, semester, mandatory-candidate and already-selected checks still apply. The draft editor now explains that eligible electives are included.
- **Passed:** a direct eligibility smoke check confirmed that an otherwise eligible elective is returned by `eligibleOtherOfferings`, while an unmet prerequisite and a major mismatch are still rejected. `node --check` and `git diff --check` passed. `npm run build` in `client/` passed (2,114 modules; Vite emitted its existing over-500 kB chunk warning).
- **Not tested:** live API add/save requests, Req 83 extra-hours requests with an elective, browser behavior, and role access. The API was not started because its ordinary startup reseeds override requests and no disposable database was established for this change.

## Req 73: live credit-hour summary in the draft editor (2026-11-24)

- The draft editor now displays selected, allowed, extra and remaining hours. Selected and remaining respond immediately to unsaved add/remove choices; allowed and extra remain sourced from the API. An unavailable standard allowance is shown as "Unavailable".
- **Passed:** `npm run build` in `client/` (2,114 modules; Vite emitted its existing over-500 kB chunk warning), and `git diff --check`.
- **Not tested:** browser rendering, narrow layouts, and the live totals after a real API save/refresh. The existing Req 73 backend summary and the Req 71 eligibility smoke check are described above; no API or database was started for this change.

## Advising draft API tests (2026-11-05)

Member 1's Reqs 62, 70, 74 and 75, and the Req 31 fix, tested with real HTTP requests against a test API on port 5001 using a throwaway database, `member1_draft_test`, filled by `seed:evaluation`. The development database was not touched. Test data went in through the admin and student APIs where they allow it. The test scripts are outside the repository.

**Result: 151 of 151 passed** (148 in the main run, and 3 in a follow-up).

- **Access, on all six routes:** no token gives 401. Advising students, normal students, administrators and advisors outside the advising system get 403. An advisor who isn't the student's assigned advisor can create, open and save drafts.
- **Req 62:** the terms list shows which terms are open and which already have a schedule. Creating a draft rejects missing, malformed and unknown terms; unknown, malformed and normal students (404 for advisors, 400 for coordinators); deactivated students; a term past its deadline; and a second schedule in a term, whose 409 includes the existing `scheduleId`. Two creates sent at once give one 201 and one 409, and only one schedule is stored. The response carries preferences in priority order. A student with none gets `null` and isn't blocked. The stored record was read back. Workflow status goes from Not Started to Draft, and the student's own `/schedules/me` still hides the draft.
- **Req 70:** two eligible courses are listed. These are left out: an unmet prerequisite, a semester 5 course, a passed course, a DMET-only course, a mandatory candidate, an unpublished offering, another term's offering, a Spring-season course and an elective. The last two were inserted directly, because the admin API already refuses them.
  - The first mandatory-candidate check was weak, because that course also had unmet prerequisites. The follow-up used a course whose only problem was an unattended latest attempt. It was listed, then left out once that attempt was recorded, and it could still be saved.
- **Req 75:** remaining capacity is calculated (100 − 37 = 63). A full session is shown with 0 remaining and `isFull`. Sessions are sorted, and labs are included. A mandatory course's sessions are viewable. An unpublished offering gives 409, and another term's, malformed and unknown offerings give 404. Seat counts were unchanged afterwards.
- **Req 74:** invalid bodies give 400 (missing, not a list, malformed, non-string, duplicate, unknown, missing or bad `expectedUpdatedAt`). Each eligibility rule is refused with its reason, and refused saves stored nothing.
  - Saves work across sessions and people: adding, removing, saving an empty draft, and saving by an assigned advisor, another advisor and a coordinator. The stored list was read back, and no seats changed.
  - A stale timestamp gives 409. Two saves at once give one 200 and one 409.
  - A course unpublished after it was saved is kept. A deleted offering shows `available: false`, and the next save drops it and says so.
- **Simulated with direct database changes, because the features that cause them don't exist yet:**
  - assigned sessions, which block removing their course (409) and appear in `sessions`;
  - a ready-for-review status, which can't be edited (409);
  - the advising deadline passing, which blocks create and save (409) and then was restored;
  - an advisor outside the advising system;
  - a full session;
  - a standard schedule for a normal student.
- **Req 31 fix:** a non-assigned advisor in the advising system can now view an advising student's schedule. The assigned advisor, coordinator and administrator still can. An advisor outside the advising system and an advisor viewing a normal student get 403. A normal student still sees their own processed schedule.
- **Existing behaviour unaffected:** unpublishing an offering that a draft has selected is still allowed, and academic history still loads.
- **Not tested here:** the screens (see the browser checks above), and Member 3's real session assignment.
- **Still open:** offering and session deletion (Req 26) checks only `assignedCount`, so it doesn't protect drafts, which hold no seats. Drafts tolerate this, as tested above.

## Sign-in redirect fix (2026-11-04)

**Found by hand in the browser:** signing out as an administrator on `/admin/courses`, then signing in as a student, opened `/admin/courses`. The page refused access and showed no administrator data, so nothing was exposed. It affected any role.

**Cause:** signing out cleared the session while navigation to `/login` was still deferred, so the route guard saw "signed out on a protected page" and saved that address for whoever signed in next.

**Fix:** signing out on purpose saves no address. After signing in, a saved address is used only if that person may open it, and otherwise they go to their home page.

**Result:** the same browser test failed 8 checks before the fix, reproducing the report, and passes 43 of 43 after it. It covers all 25 pairs of the five account types, links opened while signed out, an expired session, Back and refresh after signing out, and a typed wrong-role address.

**Limits:** an expired session followed by a different person with the same role still returns to the saved address. The API still limits what that person can see. Access checks on the routes and API weren't changed.

## Full audit (2026-11-04)

Automated browser checks in Edge, plus axe-core, installed outside the repository. The matrix is in [workflow-audit.md](../design/workflow-audit.md).

| Check | Result |
|---|---|
| axe (WCAG A, AA, best practice) on 39 role pages and 3 public pages | 3 rule types at first, all fixed. Clean on the final sweep |
| Tab through every page | Focus visible at every stop. The search box is flagged by the check, but its wrapper shows the ring |
| Internal links | 152 checked, none dead |
| Slow, then blocked API on 26 screens | All show loading, explain the failure, offer retry and recover. No crashes |
| Keyboard-only journeys | Coordinator finds a student and moves their group, for real. Advisor opens and cancels a rejection. Student opens a session. 29 of 29 |
| Zoom at 125%, 150% and 200% of 1280 | 150% and 200% clean. 125% found 38px of overflow on the offering editor, fixed and rechecked on the offering pages |
| Very long names, emails and titles on 10 lists and pages | Wrap without breaking. The advisor's student list scrolls inside its card |
| Fresh `seed:evaluation` on a throwaway database | Admin publishes offerings, coordinator builds a group and assigns a student, the student sees it, an advising student gets an advisor. 13 of 13. Database dropped afterwards |
| Shared status styles compared directly | All badges share one shape, each tone differs |

**Defects found and fixed:**
- A browser `alert()` remained in the print feature. A blocked print window now shows a message on the page.
- Pages didn't scroll to the top on navigation, and focus was left behind.
- Back lost the place in a long list, because rows reload after the browser restores scrolling.
- There was no skip link, and browser tabs didn't name the record.
- Signing in after being redirected lost the address's filters.
- Clashes on the week relied on color and border, so they now also say "Clash".
- Contrast of the active account in the sidebar, links in sentences, and empty table headings.
- The offerings Term filter said "Loading..." forever after a failed load.

**Introduced during this audit, caught and fixed before commit:**
- Removing the unused `.badge-danger-soft` style broke every red badge. It was caught by eye on a screenshot, and no layout or axe check noticed, so a direct comparison of badge styles was added.
- The first focus code jumped into the page on load in development, because React runs effects twice there.
- The new `.sr-only` helper widened the page at 125% zoom.

**Limits:**
- The keyboard journeys, long-value and fresh-database runs came before the last CSS fixes (the red badge, table headings and one filter label). Those fixes were rechecked directly, and the build passes, but those runs weren't repeated.
- Zoom was simulated with narrower windows of the same proportion, not the browser's own zoom control.
- Screen readers weren't tested. Automated rules and keyboard checks don't replace one.
- Print's own window, a completed real password reset, and real wallet transactions remain untested.
- The Profile's failed-refresh warning wasn't forced.

**Data changed:** Nora Normal moved to group 2 and back, so that schedule's update time changed, and slot counts returned to where they were.

## Remaining pages browser checks (2026-11-04)

Automated browser checks in Edge against the local development database.

**Result: 66 of 66 passed.** Covered:
- Login: fits 1280x720, non-GUC email, a real wrong password, show password, a real sign-in.
- Forgot password: a real code request, digits-only code, live password rules, mismatch, Change email.
- Preferences: opening term, reorder with focus, unsaved warning, term change warning, field errors, a real save and restore, closed term.
- Academic history: year change keeping focus, PDF, failed change keeping the page, the staff view.
- Wallet, My advisor, Notifications (filter in the address, stale response, real mark read and mark all), Profile for three roles, and the status page.
- **Sweep of every page for every role at 1280 and 1920 wide:** one heading, no sideways scrolling, no leftover old styling, no broken text, no unnamed controls. All five account types, 42 pages at two widths, 84 page loads.

After that run, Edge's duplicate password icon was hidden and transcript columns were aligned. The build passes, and academic history and forgot password were rechecked.

**Limits:**
- A real password reset wasn't completed, because the code is only in the test inbox, so its success and refusal were simulated.
- The wallet has no real transactions, so its list and paging were simulated.
- Print wasn't opened. Browser zoom and a full keyboard-only pass weren't tested.

**Data changed:** Salma Advisor's notifications are now read. Hassan Normal has an unused reset code, which expires by itself, and the sign-in test updated last sign-in times. Nora Nabil's preferences were reordered and restored, so their update time changed.

## Requests and dashboards browser checks (2026-11-04)

Automated browser checks in Edge against the local development database.

**Result: 54 of 54 passed.** Covered:
- Normal student: week, course details by click and keyboard, other groups, PDF and CSV downloads, failed action, failed load and retry.
- No schedule: normal student, advising student with no advisor, and with an advisor. No empty week, and no actions that can't work.
- Requests: empty reason, failed send keeping text, two real requests saved, listed and sent to the advisor.
- Advisor: waiting requests first, cancelling and confirming a rejection, one-click approval, double-click sending once, decisions surviving refresh, a decided request refused with 409, another advisor refused with 403.
- Wrong-role access, and 1280, 1440 and 1920 wide.

**Defects found and fixed:** a decided request could be reversed through the API; "+ Request" could never succeed for a normal student; a student with no schedule saw a "Free" week and a swap button that failed.

**Limits:**
- No advising student has a schedule until the Sprint 2 builder exists, so that student's schedule was simulated in the browser while the requests themselves were real.
- Conflicts, the stale-decision message and the advisor's empty states were simulated.
- Print was only confirmed to be offered; its window wasn't opened.
- Not tested: browser zoom, or a full keyboard-only pass.

**Data added:** two override requests from Nora Nabil for CPS 402, "UI test: to be rejected" and "UI test: to be approved", now decided. The earlier pending CSEN 301 request wasn't touched. Overrides have no delete.

## Advisor screens browser checks (2026-11-04)

Automated browser checks in Edge against the local development database, as coordinator, plus access checks for the other roles.

**Result: 51 of 52 passed.** The failure was a weak check: it used CSEN 301, which the older prerequisite rule refuses first. A separate test with a temporary course and offering confirmed the new rule: deletion is refused with an offering, and allowed once it is gone. Covered:
- Manage advisors: list, search timing, Enter, no-match state, student-count link, adding and removing from the row and by email (required flow), cancelling, a blocked removal.
- Assign to students: filters, address state, row dialog, history, stated consequence, failed save, cancelling, a real reassignment. Email preview links appeared.
- The same dialog from a student's Overview, with history kept.
- Dashboard count to the filtered list, wrong-role access, the student's My advisor page, and 1280, 1440 and 1920 wide.

After that run, a lone toolbar filter was limited in width. The build passes, and the three sizes were rechecked for both advisor lists and the students list.

**Limits:** assigning a student who has no advisor was tested only as far as a simulated failed save, because an assignment can't be undone in the app. Reassignment uses the same request and was tested for real. Not tested: browser zoom, or a full keyboard-only pass.

**Data changed:** Yassin Adel moved to Omar Advisor and back to Salma Advisor, so their history has 2 more entries. Salma Advisor was removed and re-added twice, so the added date changed. Test emails went to a throwaway test inbox, and notifications were created.

## Move to local MongoDB (2026-11-04)

One developer's machine moved from Atlas to a local MongoDB 6.0.27 service, with a one-member replica set `rs0`. Teammates' setups are unchanged until they follow the README.

| Measured the same way | Atlas | Local |
|---|---|---|
| Read one document | about 300ms | about 2ms |
| Load all 75 courses | 745ms | 7ms |

**Checked:**
- All 124 records in 12 collections were copied, compared field by field, with their indexes. Atlas was only read and still holds its data.
- `npm run db:init` works and is safe to run twice.
- A direct transaction committed one write and rolled back another.
- `npm run seed:evaluation` ran cleanly on a throwaway local database, which was then dropped. The copied data was unaffected.
- Browser suites on local: administrator screens 108 of 108, including a CSV import that uses a transaction. Schedule groups: 27 of 27.

**Limits:** Atlas runs MongoDB 8.0 and local runs 6.0, so a feature needing 8.0 would behave differently; none is used today. The two older local databases `todolist` and `university_schedule` were left alone.

## Administrator screens browser checks (2026-11-04)

Automated browser checks in Edge against the development database, using a temporary copy of the current API on port 5001, stopped afterwards. **Restart the API to get the new behavior, including deleting a draft schedule group.**

**Final run: 107 of 108 passed.** The one failure was an outdated check: it expected the "not published" alert straight after creating an offering, where that alert is now deliberately replaced by the creation message. A separate check confirmed the alert shows on a normal visit. Covered:
- Terms: list, required errors and focus, refused date order, duplicate, a real save with the same dates, missing term.
- Catalogue: search timing, Enter, filters, address state, Back, no-match state, required errors, duplicate code, unknown prerequisite, double-click, a real create, edit and delete.
- Offerings: opening on the running term, choices limited to what the term can add, session and group errors, clash message, real create, edit, publish, unpublish, session delete and offering delete. For an offering with students: no Delete, blocked unpublish with no raw IDs, no removing sessions, and a failed save keeping values.
- Import: a file built from the downloaded template's header imports. An invalid row lists its field and imports nothing.
- Schedule groups: deleting a draft keeps list filters, and published groups can't be deleted.
- Advisor and coordinator access to administrator pages; 10 screens at each of 1280x720, 1440x900 and 1920x1080.

**Defects found and fixed:** the downloadable CSV template couldn't be imported; term date-order mistakes returned 500; "All majors" on an offering's group really meant "no major"; API messages exposed `slots[1]` and database IDs; a taller neighbor stretched inputs in the same form row.

**Limits:**
- Creating a term was simulated, because terms can't be deleted. The refused cases and a real update used the real API.
- Not tested: browser zoom, a full keyboard-only pass, large catalogues, or a real API clash with another offering's room.
- Test courses and offerings were deleted afterwards. Course and term counts match the start (75 and 4), and Winter 2026/2027 still has 4 offerings.
- Spring 2026/2027 was saved with its existing dates, so only its update time changed.

**Data note:** the drafts `CS · Semester 3 · Group 3` and `No major · Semester 1 · Group 1` from the previous step remain, and can now be deleted from their pages.

## Schedule-group browser checks (2026-11-04)

Automated browser checks in Edge, as the coordinator, against the development database. The running API on port 5000 did not reload the changed controller, so a temporary copy of the current code on port 5001 served the tests and was then stopped. **Restart the API to get the new fields: without them the group page fails to load.**

**First full run: 89 passed, 1 failed, then stopped by a selector mistake in the test.** It covered:
- API: new counts, messages naming the course, 409 while students are assigned, 403 for other roles.
- List: filters, search timing, Enter, address state, Back, bad address, slow and failed responses, empty state.
- Group page: week, locked state, publish and draft, not found, withdrawn courses and full sessions (simulated).
- Editor: prefill, required errors and focus, duplicate number, Add all, changing major, Enter, double-click save, failed save (simulated), unsaved-changes warning, No major draft.

**Final run after the fixes: 27 of 27 passed.** It covered:
- Focus after removing a course, including while courses are still loading.
- Dashboard count to the filtered list.
- Moving a real student between groups and back, with groups locking and unlocking.
- A real save, the clash warning's position, and advisor and administrator access.
- 1280x720, 1440x900 and 1920x1080: no sideways scrolling, and save controls in view.

**Defects found and fixed:** the Spring/Winter filter race, "No major" that could never be saved, the status badge updating after its success message, lost focus when removing a course during loading, a clipped remove column causing sideways scrolling, session details cut off in dropdowns, and the clash warning hidden behind the save bar.

**Limits:**
- The first run's checks were not all repeated after the last small fixes (session summaries, code ordering, clash position). The build passes and the final run covers those fixes.
- Clashes were simulated in the browser, because the data has no overlapping sessions. The API's clash check was not changed or run.
- Not tested: browser zoom, a full keyboard-only pass, or a real offering being unpublished.

**Data added:** drafts `CS · Semester 3 · Group 3` (4 courses) and `No major · Semester 1 · Group 1` (no courses), Winter 2026/2027. They could not be removed at the time; the delete added afterwards now allows it. Group 2 was edited and restored with the same sessions and status. Nora Normal is back in group 1.

## Student workspace browser checks (2026-11-03)

Same method and database as the checks below. All at 1440x900 unless stated.

- **Workspace and search: 80 of 80 passed** in the final run, after the fixes below.
  - Search: one request per typing pause, input focus kept, Enter without a duplicate request, immediate filters, a filter during the pause sending one combined request, Clear all, quick filter changes, an artificially slow older response not replacing newer results, rows kept while updating, zero matches, failed refresh with retry, first-load failure with retry.
  - Navigation: four sections for advising students and two for normal, refresh staying on a section, Back to students and browser Back restoring filters, all ten old-address redirect cases checked, and a separate run of every old address for coordinator, advisor and administrator.
  - Roles: advisor filters kept and all 10 advising students listed; no account or group card for advisors; students blocked from staff addresses; advisor blocked from the coordinator's address; coordinators see account status but can't change it.
  - Real actions: moved Nora Normal from group 1 to group 2 and back; deactivated and reactivated Hassan Normal; downloaded a transcript and confirmed a real PDF.
  - Dashboard: three counts compared with the API and with the filtered list each row opens. The draft-group row was seen showing 0; its count was not separately compared.
  - Sizes: nothing cut off at 1280, 1440 and 1920, with very long names and emails simulated; all list columns fit at each size.
- **Simulated:** slow and failed responses and long names used intercepted network responses.
- **Data added:** published schedule group 2 for CS semester 3, using the same offerings as group 1. There is no API to delete a group, so it stays. Nora Normal is back in group 1, and Hassan Normal is active again.
- **Removed pages:** StudentDirectoryPage, StudentDetailsPage, AdvisingStudentsPage, AdvisingStudentDetailPage, StaffPreferencesPage, StaffStudentSchedulePage and StaffAcademicHistoryPage, with their stylesheets. Their source is in Git history.
- **Test tooling note:** Playwright reported a "target closed" error when a context closed after a download. A follow-up confirmed the browser keeps working and the PDF is valid, so this is treated as a tooling issue and excluded from the results.
- **Real data checks: 19 of 19 passed** for advisor and coordinator: ranked preferences, a pending request, the transcript section, and the dashboard row for students waiting on a decision.
- **Defect found and fixed during these checks:** the advising API omits `studentType`, so advisors saw only two sections and every student was labelled "Normal student". The earlier 80 checks had not caught this. `StudentWorkspace` now sets the type for advisors.
- **Full page sweep: 79 of 79 passed** across all five roles at 1280, 1440 and 1920. That run started before the advisor fix; the 80 workspace checks were rerun after it and passed.
- **More data added:** Nora Nabil has submitted preferences for Winter 2026/27 and has one pending prerequisite override for CSEN 301, reviewed by Ahmed Advisor. Her workflow now reads "Change Request Pending".
- **Orphaned data found, not changed:** two `schedulingpreferences` records belong to users that no longer exist, left from before the last seed. They are invisible in the application.
- **Not verified:** browser zoom; keyboard-only completion of the group move; a student with a real advisor and a real schedule through the whole flow, since no seeded advising student has a schedule.

## Redesign browser checks (2026-11-03)

Run in Microsoft Edge through Playwright, from scripts outside the repository, against the development Atlas database used by the developer running them. No seed was run. There is no automated client test suite; Vitest was considered and deferred by the team, so these checks must be repeated by hand or by an agent when the behavior changes.

- **App frame and page sweep: 82 of 82 passed** for all five roles at 1280x720, 1440x900 and 1920x1080. It covered login and home routing, agreed sidebars, one active item and one `<h1>` per page, nothing cut off at the window edge, no page errors, no-access and not-found pages, old-route redirects, moved capabilities, bell label against the API, keyboard order, focus outlines, sidebar collapse, and equal widths across six staff pages at 1440.
- **Shared components: 43 of 43 passed.** Confirmation dialog focus, Tab containment, Escape, Cancel, Close and backdrop behavior; real slot and offering deletion on a temporary record that was then removed; cancelled account deactivation, advisor reassignment and group change; session details by keyboard with focus returned; a failed override keeping typed text and showing the backend's reason; one request sent on double submit; Escape blocked while saving; advisor approval, both failed and successful; coordinator form errors; sign-in field sizes.
- **Simulated in those tests:** the slow, successful override submission and the failed course-details and approval responses used intercepted network responses. The real override and real approval were made through the API and the advisor page respectively.
- **Data left in the database for further testing:** 4 published Winter 2026/27 offerings (CPS 402, CSEN 301, DE 303, ELCT 301) for CS semester 3 under room names such as H16, schedule group 1, Nora Normal assigned to it, and one approved override from Nora Nabil to Ahmed Advisor.
- **Fixed defect:** override cards read `student.name`, but the API returns `fullName`, so every card said "Unknown Student".
- **Not verified:** confirming the "Remove advisor" dialog (the button is disabled because every seeded advisor has students); confirming reassignment or deactivation for real; a bell with unread notifications; browser zoom; printing and PDF or CSV downloads after these changes; submitting an override through the student page against the real API with success (the only seeded students with an advisor have no schedule to choose a course from).
- **Limits:** representative desktop checks only, not a requirement-by-requirement Sprint 1 pass. Contrast values were calculated from token colors, not measured on rendered pages.

## Source review during cleanup (2026-11-03)

- Cross-offering room/instructor conflict checks now exist in `server/src/controllers/offerings.controller.js`; the historical Req 25 failure needs a new regression test before being considered verified fixed.
- Schedule export code now exists in `client/src/utils/scheduleExport.js` and `server/src/services/schedulePdf.js`; the historical Req 49 gap is not a current absence-of-code claim.
- Advisor list/detail pages now exist in `client/src/pages/AdvisingStudentsPage.jsx` and `AdvisingStudentDetailPage.jsx`; browser verification remains separate from file existence.
- Valid course CSV imports depend on MongoDB transaction support. Check the actual deployment; the historical standalone-database limitation does not establish the current environment.
- Recheck Req 54 history fields and Req 58 integration into drafting against current requirements before declaring them complete.
- Real GUC email delivery is not established by JSON/Ethereal development transports.
- UI/UX grading is assigned to Sprint 3 in the workbook, while the team reports it matters in the upcoming evaluation. Follow the instructor's current direction without rewriting the source requirements.

## Historical test report: 2026-10-11

The following report is preserved from the previous CLAUDE.md. Its references to numbered sections refer to that historical document, available in Git history.

This was a mutation-backed API test pass against the connected development database. Temporary, uniquely named records were created only for tests; neither `npm run seed` nor `npm run seed:courses` was run. All test users, courses, terms, offerings, groups, schedules, transcript/preference/wallet/override/OTP records and test notifications were removed afterward. Targeted cleanup checks found no test-prefixed users/courses/terms or test offerings/groups/schedules; two older notifications for Adam Fady and Mariam Advisor remain and were inspected as pre-existing records, not removed. Post-cleanup totals are 12 students (10 advising, 2 normal), 5 advisors (all in-system), 1 coordinator, 1 administrator, 75 courses (55 core, 10 huma, 10 elective), 4 terms, 2 offerings, 2 groups, 3 schedules and those 2 notifications. Normal API login side effects may have updated `lastLoginAt` for baseline accounts. No application code was changed by this test pass.

- **Reqs 1-4:** exercised all five role logins, profile access, role data and student schedule status; tested invalid-domain/credentials behavior, reset OTP attempts/success/single-use, and logout/reset token revocation. Reset used a known synthetic OTP record; real mailbox delivery was not verified.
- **Req 5:** created temporary notifications and tested list/unread behavior, individual and bulk read mutations, and recipient isolation through the API. Browser testing of a populated inbox remains outstanding.
- **Reqs 6-9:** tested coordinator/admin student list and details, both student types, search by student ID/name/email and combined filters. API evidence is good; complete browser interaction and exhaustive filter permutations remain unverified.
- **Req 10:** deactivated/reactivated a temporary account, confirmed a stale token stayed invalid and its schedule remained. The temporary account was deleted during cleanup.
- **Reqs 11-15:** tested advisor lookup/add/remove, assignment/reassignment, populated history, and the 409 guard when removal was attempted with assigned students. Schedule, pending request, preference and assignment history remained through reassignment/removal. No graduation-plan model exists to verify plan preservation. Development mail reported Ethereal/test delivery; actual GUC inbox delivery is unverified.
- **Reqs 16-23, 26-28:** tested term and course create/read/update/delete, derived course credits, prerequisite integrity, offering create/list/detail/update/publish/unpublish, slot/capacity/deletion guards, group creation/publication and rejection of unpublished offerings. Unpublishing an offering referenced by an active/processed temporary schedule returned 400 as required.
- **Req 25 — FAIL:** internal slot-clash and capacity checks passed, but an overlapping slot in a different offering using an already-booked room/instructor was accepted. Cross-offering timetable-conflict validation is missing.
- **Req 29:** created a temporary draft group, updated its group number through the coordinator API (201 then 200), and removed the group during cleanup; browser flow remains untested.
- **Reqs 30-34:** tested normal-student group assignment/reassignment, capacity and group-mismatch validation, schedule visibility, registered-course/credit totals, course-slot details, and swap options constrained to exact matching course-code sets. The weekly calendar's full browser presentation was not exhaustively retested.
- **Req 49 — GAP:** no schedule print/download route or client action exists. Transcript PDF support does not satisfy schedule export.
- **Reqs 50-53:** advisor API list/search/combined filters/details were exercised, including cross-advisor visibility. A dedicated advisor list/details UI remains absent.
- **Req 54 — PARTIAL:** completed/current/remaining derivation was exercised with temporary transcript/schedule records. Required advisor, GPA and completed-hours summary fields are missing; remaining-course entries omit prerequisites and offering season.
- **Reqs 55-56 and 61:** academic-year filtering and invalid-year rejection were tested; transcript PDF returned `application/pdf` with a `%PDF` signature; latest failed/unattended mandatory candidates were checked.
- **Req 57:** exercised all six preference types, ranking/note persistence, invalid-field rejection and advising-deadline lock. Temporary preference data was removed.
- **Req 58 — PARTIAL:** staff detail APIs expose saved preferences and a no-preference state, but no schedule-drafting API/editor exists to use preferences while creating/updating drafts.
- **Req 89:** checked wallet balance/transaction response with temporary test data; temporary transaction and user were removed.
- **Req 128 — BLOCKED:** invalid CSV returned row-level 422 errors and wrote no rows. Valid import returned 503 because the connected MongoDB is a standalone server without transaction support; successful create/update/idempotency behavior could not be tested here.
- **Build/runtime:** existing client production build and backend syntax checks had passed before this mutation pass; live API and database were responsive. This session did not rerun the client build because application code was unchanged.

Treat older "pending verification" statements in sections 3, 8.3 and 10 as superseded only where this snapshot explicitly records API test evidence. The confirmed gaps and partials above remain open; do not report Sprint 1 as fully passed.

## Historical assumptions requiring review

These are previous team questions, not newly confirmed defects. In particular, older seed descriptions can be superseded by current seed code.

1. Student ID format: `^\d{2}-\d{4,5}$` assumed (sheet says "XX-XXXX" but example `64-12345`).
2. GPA scale 0.7 to 5.0: min/max range is an assumption (the 3.70 probation threshold IS in the spec).
3. Probation rounding (req 59): "25% less hours ... rounded up": is the allowance rounded or the reduction?
4. Req 118 "consecutive semesters": do Summer terms count?
5. "Study group" in the Evaluation DB assumed = `currentSemester` (supported by the spec wording, unconfirmed).
6. Advisor removal blocked while advisor has assigned students (team default).
7. "Enrollment status" assumed = `isActive` (single flag).
8. Whether Evaluation-DB advising students must all have a `major` (seed has some null at semesters 3 and 4).
9. Is `creditHours` = the curriculum's Total Hours (lecture + tutorial + lab)? Assumed yes; it is the only per-course hours figure on the sheet.
10. English/German courses give one figure and no semester: stored as `lectureHours`; which `recommendedSemester` should each get?
11. `DMET 502` is semester 5 for DMET and 7 for CS. Is a default semester plus `majorSemesterOverrides` acceptable to the evaluator, or is a single `recommendedSemester` per course expected?
12. Should `CHEMp`/`CHEMt` and `PHYSp`/`PHYSt` stay as four separate catalogue courses (current sheet reading) or be merged into `CHEM 102` and `PHYS 301` now that hours are modelled?
13. **Resolved 2026-10-11.** Req 25's "must not create a timetable conflict" is enforced across every offering in a term, not just within one offering's own slots — see 3c.3. A conflict is same day + overlapping time + (same room OR a shared instructor between the two offerings).

14. Reqs 50-53: should inactive advising students appear in the advisor's list? Currently yes (returned with `isActive: false`), because the spec says "all advising students".
15. Req 52 advising reasons "more than two failed courses in a season" and "unattended courses" are derived from `transcripts` (`reason=failed_season` and `reason=unattended`). They only match students who have those transcript outcomes.
16. Req 6/50 workflow statuses beyond Not Started, Draft, Ready for Student Review, Change Request Pending and Processed (Pending Approval, Awaiting Payment Choice, Deferred to Next Installment, Ready to Process, Reopened) depend on Sprint 2 models; `deriveWorkflowStatus` must be extended then.

Other spec quirks: req 13's "Depends on" cell is a corrupted date; reqs 35-37 (swaps) are Sprint 2, only the read-only view (req 34) is Sprint 1.

---

## 2026-11-05 - main redesign integrated on Member 6 feature branch

> **Historical, from Member 6's branch.** The tests reported in this section and the three after it lived in `server/test/`, which that branch excluded from Git, so they can't be rerun from the repository. Current extra-hours evidence is under "Extra-hours takeover checks (2026-11-06)" near the top of this document.

Scope: merge origin/main at f41dc3a into Feature/Extra-requests-and-financial-management and migrate FRs 72,83,85,87,90,96,97,100,102 to its shared UI. No backend contract/state changes were needed for the redesign. Main's base.css and tokens.css are retained; optional dark overrides preserve the user's prior instruction.

Current checks:
- Production Vite build passed.
- 65 reported backend tests passed for draft removal, eligibility, request/settlement workflows and financial queries/standalone refusal.
- 16 isolated replica-set financial tests passed: real wallet refund, unpaid cancellation, later-paid installment refund, idempotency/concurrency, ownership/state guards and transaction rollback.
- Expanded 26-test browser suite passed on installed headless Chrome. The UI scenario used the built client and real API redirected to a unique test database with mocked email. It covers advisor preview/submission, coordinator automatic ID search and direct approval with response note, student action reminder/choice/history, financial filters/confirmation, advisor withdrawal and course removal through the legacy redirect into the new workspace.
- Desktop request records at widths 1280,1440,1920 had one h1 and no document overflow, including a deliberately long student name. Initial editor checked at 1280x720; record checks used 900px height. Screenshots of records, financial confirmation and dark profile were visually inspected.
- Simulated a failed preview: error displayed and reason/course selection retained; retry recovered. Simulated financial-list refresh failure: existing row stayed visible and Try again recovered. Wrong-role financial address showed no-access without changing the address. Escape closed the shared record dialog.
- A new rapid double-click check initially FAILED (two POSTs). Fixed with synchronous in-flight guards; rerun verified exactly one submission and the full scenario passed. Earlier build/backend runs were not treated as proof of this behavior.
- Tests remain ignored under server/test; browser screenshots/profiles are local. No application seed ran, no application/evaluation data was changed, no real email sent, and the application MongoDB service was not reconfigured.
- User's pre-existing deletion of docs/ui-ux-rulebook-source.md is preserved outside the merge commit.

Limits: this is not a new full Sprint 1 audit, an axe/screen-reader certification, fresh seed:evaluation run or a real payment/provider test. Financial mutations still need a transaction-capable application deployment and Members 8/9's real settlement writers. Larger graduation exceptions require Member 10's recent accepted-plan assessment for the same student and term. Historic verification elsewhere in this document is not a claim that every page was retested today.


### 2026-11-05: advisor student-workspace integration

Client build passed. The ignored Chrome runner passed all 26 reported tests after adding the student-tab journey: empty scoped list, no separate advisor request sidebar link, creation/preview/submission, one POST on rapid double-click, return to student request history, and preservation of advisor=me. One h1 and no horizontal document overflow were checked at 1280 and 1920; screenshots were saved locally. Existing coordinator decisions, settlement choice, financial history/reversal dialog, legacy advisor detail redirect/withdrawal, schedule removal and wrong-role checks also passed. Initial expanded test attempts failed due to a malformed test selector and a button-only helper used on links; the harness was corrected. This is targeted workflow evidence, not a complete design-agreement audit. Tests remain ignored.


### 2026-11-05: staff dashboard updates and charcoal theme

Production client build passed. The local ignored browser/API runner passed all 26 reported tests. Added checks cover the coordinator dashboard pending count (two fixture requests), coordinator approval appearing on the advisor dashboard with zero pending requests for that advisor, manual refresh, updatedAt ordering of an older request, and 400 responses for invalid/array sort values. Coordinator dark screenshots were captured at 1280 and 1920 with overflow checks; advisor and student dark dashboards and the existing administrator dark profile were captured. Coordinator, advisor and student screenshots were visually inspected. An initial test expected one pending request despite two fixtures; corrected the expectation. Screenshot review found missing dashboard-card padding and stretched header controls; fixed and reran the build and browser checks. Existing multi-role submission/decision/settlement/reversal-dialog, failure/retry and wrong-role flows still passed. This does not establish complete WCAG/screen-reader compliance or test real financial providers. Automatic focus/visibility/30-second refresh is implemented; the timed refresh interval was not separately exercised end-to-end. No application database seed or production data migration was run.


### 2026-11-05: compact Your work correction

Replaced the standalone extra-hours card with a collapsed native disclosure inside coordinator Your work and a matching advisor Your work section. Client production build passed; local ignored browser/API runner passed all 26 reported tests. Added assertions verify collapsed defaults, coordinator containment within the existing work list, pending counts, keyboard expansion using Space, advisor expansion showing the latest approved status, and manual refresh. Collapsed coordinator screenshots at 1280/1920 and advisor collapsed/expanded screenshots were captured; the 1280 coordinator and advisor collapsed screenshots were visually inspected. Initial synthetic Enter activation failed to expand in the browser harness; the subsequent Space activation passed. Existing multi-role flows still pass. No backend behavior changed in this correction.


### 2026-11-05: admin/student audit and ignored Member 6 demo seed

Client build and all 26 reported browser/API tests passed after the reversal-context and student-history navigation changes. The administrator reversal screenshot was visually inspected. The local seed creates schema-validated accounts/courses/drafts and uses existing preview/submission/decision/choice services; paid/deferred rows are explicitly simulated settlement fixtures. A separate temporary local replica set was started, leaving the existing standalone service untouched. Real HTTP smoke checks verified login, FR72 optional removal/mandatory refusal, FR83 repeated pricing/probation/assignment checks, FR85 search, FR87 approval, FR96 approved-withdrawal refusal, FR90 choice, FR97 history, FR100 filters, FR102 refund/cancel/replay, wallet balances, owned-entry removal and processed-schedule refusal. Two initial smoke assertions expected the wrong existing error statuses (mandatory removal is 400, other-advisor options is 403); expectations were corrected and the full run passed. A fresh untouched demo was created afterward. The seed, replica helper, smoke script and generated account manifest are confirmed ignored. No real payment or graduation integration is claimed. That separate demo was subsequently replaced; see the correction below.


### 2026-11-05: evaluation seed correction

Replaced the separate demo with one ignored seed-member6.local.js, running the unchanged evaluation seed scripts before additions. Removed the new demo launcher, smoke helper, manifest/output and standalone testing guide; README now holds instructions. Stopped only the isolated member6Demo MongoDB. The original evaluation files and package scripts were untouched. An isolated database run passed; readback verified 19 original users, 75 original courses, Password123!, repeated pricing EGP2000 and pending/awaiting-choice/paid/deferred states. The configured application database was not reseeded. No new accounts or generated files are introduced by the replacement.


### 2026-11-06: staff review, admin dashboard and human student IDs

Client build passed. Expanded browser/API runner passed all 26 reported tests, including coordinator student extra-hours tab, absence of staff request-creation controls, administrator compact dashboard, administrator student detail with no approval action, and existing financial workflows. The administrator dashboard, coordinator student tab and administrator request detail screenshots were visually inspected. Workflow and financial integration suites passed all 30 reported tests; new assertions require the advisor notification to contain the human student ID and no 24-character ObjectId. Standalone financial refusal remains protected. Application database configuration was not changed and old stored notifications were not migrated.

2026-11-06: Centered constrained page roots through shared Layout CSS and moved the coordinator/admin reading-width constraint to the dashboard root so its heading and work card align. Client production build passed; workflow integration run passed (26 reported tests), including legacy notification student-ID presentation, unchanged stored text and recipient isolation. Browser runner passed (27 reported tests). No database migration or reseed performed.

2026-11-06 merge resolution: resolved nine conflicted paths while retaining the incoming pages/extraHours folder move, draft editor integration and expanded notification context. Preserved administrator dashboard/student review, human-ID legacy notification presentation, centered layouts, optional dark mode and ignored local seed/tests. Client production build passed (2081 modules; bundle-size warning). Eligibility/workflow/financial integration command failed: legacy assertions include assigned-advisor-only access and previous validation wording, whereas incoming code explicitly permits any in-system advisor. This merge is not recorded as a fully passing backend regression run. No seed or application-data migration ran.

2026-11-06 dashboard consolidation: client build passed (existing bundle-size warning); diff whitespace check passed. Browser harness reached and captured the advisor dashboard, showing pending decisions/history inside the single Your work card. Full harness does not pass: existing post-merge advisor-permission assertions and its obsolete Refresh updates selector fail. No claim of a complete browser regression pass. Admin duplicate navigation rows removed; sidebar destinations retained.

2026-11-06: Removed advisor dashboard Recent notifications card, unused notification state/fetch/icon and dedicated styles. Shared header bell and notification page remain. Production build passed with the existing bundle-size warning; no fresh browser run for this removal.

2026-11-06 Member 6 stress seed: expanded the existing ignored seed-member6.local.js only, retaining seed:evaluation baseline accounts/catalogue. Updated README with the full ordered manual scenario. Verified full reset/additions in isolated local member6_seed_verify_20261106 (not application DB): 19 users, 75 courses, 40 requests, 8 financial records, 10 overrides, repeated quote EGP2000 and Cairo 6-Nov date filter exactly two records. Current draft controller refused mandatory removal and persisted optional removal. Temporary isolated replica fixture verification passed three intentional refusal cases and simultaneous refund/cancel retries: exactly one wallet credit (+1600 Yassin, +0 Adam), and owned course additions revoked. Standalone mode refused reversal without changing the record. Final added boundary offerings verified: PHYS101 +3 hours costs EGP2400; ordinary +4 refused. Temporary replica process stopped after checks. No frontend code changed or new full browser audit claimed. Seed remains ignored; no application reseed, commit or push.

2026-11-06 pending-first/term-selection correction: production build passed with existing bundle-size warning. Read-only HTTP checks on the isolated seed verification DB confirmed the two pending requests precede 26 newer rejected records and selecting Winter 2028/2029 returns that schedule instead of the latest term. No new browser audit claimed. Allowance explanation traced to FR59, docs/sprint-2-requirements.md and advisingAllowance.js; installment warning reflects the existing unimplemented confirmation integration, not failed settlement.

2026-11-06 schedule term spacing: moved selector helper copy into shared FormField.description, removing student-card-note's negative margin that caused overlap. Added token-based separation before selected-term content and consistent padding for no-schedule cards. Client build passed; no fresh browser audit.

### Member 6 regression exam — 2026-11-06

Scope: FR72/83/85/87/90/96/97/100/102, the advisor override dashboard, staff/student navigation, theme, term selection and helper-text spacing. All API tests used explicitly named isolated databases; financial transaction tests started/stopped their own temporary replica set. Application data was not reseeded. Local tests, run logs and screenshots remain ignored.

- Initial baseline: 66 reported tests, 43 pass / 23 fail (including parent tests). Obsolete tests targeted the removed DELETE-course endpoint, assigned-only advisor access, old error wording and the removed dashboard refresh button. Updated them to current documented behavior without weakening mandatory-course, ownership, role, status or concurrency assertions.
- Found a real defect: saving an existing draft did not reject a deactivated student. Added active/advising-student checks to editBlockedReason, shared by the displayed canEdit state and save refusal. Added regressions for inactive and normal students.
- Final backend run: 64 reported tests, 64 passed, 0 failed. Covers optional/mandatory removal, assigned-session protection, deadlines, role and token checks, stale/concurrent saves, GPA/allowance/pricing/graduation evidence, malformed inputs, quote invalidation, duplicate submissions, approval/withdrawal races, settlement choice idempotency, history privacy, financial filters and standalone transaction refusal.
- Financial replica run: 16 reported tests passed. Covers gateway refund, unpaid installment cancellation, later-paid installment refund, simultaneous refund replay, processed/review-ready refusal, missing ownership/ledger, mismatched settlement, stale versions, late-failure rollback of wallet/ledger/schedule, remaining-hour limits and postcommit notification failure.
- Final Chrome runner: 27 reported tests passed (includes workflow tests again, not 27 independent browser scenarios). End-to-end browser scenario covers preview failure/retry and retained form values; double-click submission; coordinator decision; advisor updates; populated override approval/cancel/rejection with counts moving from 3/2 to 1/4; student settlement; history dialogs; admin review/financial filtering/error retry; withdrawal; theme; wrong-role UI; term-first advisor/coordinator schedule pages; term selection and helper geometry at 1280/1920; request pages at 1280/1440/1920; no captured JavaScript runtime exceptions. Visually inspected advisor-work-collapsed.png and schedule-term-first-1280.png in client/.temp/ui-review/.
- Production build and git diff whitespace check passed. Vite still warns about the main JavaScript chunk exceeding 500 kB.

Evidence logs: server/test/exam-results.local.txt, exam-replica.local.txt and exam-browser.local.txt (ignored). Counts overlap across runs and include parent tests; do not add them as unique requirements or distinct user scenarios. This supersedes earlier post-merge failure notes for these updated tests. No real payment-provider/installment-confirmation integration, real email delivery, full screen-reader audit or load/penetration certification is claimed. Member 10's later accepted-plan graduation resolver has its own 2026-11-23 evidence above.

2026-11-06 light-only and documentation cleanup: removed ThemeProvider/ThemeToggle, Theme.css, startup theme preference script and header theme wrapper; stale localStorage preferences no longer affect rendering. Consolidated extra-hours-contract.md into the current lifecycle/API/model/permission and per-member integration agreement, removing obsolete phase proposals and CLAUDE section references. Consolidated Member 6 component/workflow notes; updated CLAUDE, architecture, team handoff, UI agreement and README. No new Markdown files created. Prior member6-testing.md and ui-ux-rulebook-source.md were already absent; shared team guides and swap contract retained. Production build passed (existing >500kB chunk warning); updated light-only Chrome/workflow runner passed 27 reported tests with no failures; git diff whitespace check passed. Earlier dark-mode evidence is historical, not current UI behavior.

### Member 8: credit-hour summary and slot-change request submission (2026-11-23)

On `feat/member-8-credit-hour-summary`, added server-calculated credit-hour summary fields to advising draft responses and implemented Req 40 submission plus its shared request-kind contract with the existing Member 7 slot-change screens. Backend `node --check`, direct credit-summary smoke check, and Mongoose validation for both new slot-change and legacy override documents passed. Client production build passed (2095 modules; existing >500 kB chunk warning), and `git diff --check` passed. Endpoint/API and browser journeys were not run: the API was unavailable and no local MongoDB service was listening. The ordinary server startup calls `reseedOverrides()` and deletes override requests, so it was not started against the configured database. No seed was run, no live data changed, and no visual browser verification is claimed. Req 81 processing integration and Member 4's submission/withdrawal notifications remain outside this slice.
# 2026-11-26 — Stripe-only gateway follow-up

- Removed the local gateway implementation, model, checkout controls and outcome API. Stripe is the only provider for new attempts even when no key is configured; missing credentials produce an error. Legacy pending attempts close and can be retried on Stripe; settled history is preserved.
- Replaced gateway seed execution with explicit historical FIXTURE records, so seeding never creates external payments. Both demo launchers were restarted; their disposable data reset.
- Verified authenticated retry through both running APIs (5000 and 5002): provider Stripe, real `cs_test_` session, checkout.stripe.com URL, removed local outcome endpoint returns 404, and cancellation succeeds through Stripe.
- Eight focused tests, 37 Sprint 2 HTTP checks and fixture assertions passed. Client production build passed with the existing chunk-size warning. Completed card entry/settlement is still not claimed by these checks.

# 2026-11-26 — Stripe default for manual demos (superseded by Stripe-only follow-up)

- `demo` and `demo:sprint2` now require a Stripe test key and select Stripe for new gateway attempts. Missing/live keys fail startup; `--sandbox` is the explicit offline option. `check:sprint2` and fixture construction remain local and deterministic. Existing seeded attempts retain their original provider.
- Eight focused launcher/autosave tests passed. Sprint 2 fixture assertions and all 37 HTTP smoke checks passed. Client production build passed (existing bundle-size warning).
- Broader local eligibility, draft removal, workflow and financial regression run against a fresh temporary replica set: 75 reported tests passed. Three historical workflow assertions were updated to current contracts (own pending requests are visible; payment step is available); cross-student access remains denied.
- Using the configured ignored test key, the real Stripe API passed hosted checkout creation for EGP 3,200, idempotent creation, pending readback, amount/currency verification, cancellation and repeated cancellation. Test sessions were expired afterward. No secret was printed or committed.
- Browser limitation: fresh headless Chrome loaded the Stripe-hosted EGP 3,200 checkout summary, but the automation could not access the card fields inside Stripe's secure embedded form. Successful/declined card submission, return to the app and final receipt are **not verified** by this run. Follow the Stripe card steps in `sprint-2-manual-tests.md` for that acceptance check. These results are not an all-requirements acceptance pass.

### 2026-11-26 ? Member 10 calendar configuration

Manual Sprint 2 demos now retain Google OAuth configuration; `demo:member10` reuses the existing graduation/exit-exam and processed-schedule fixtures. Regression mode still blanks OAuth credentials. Local ignored `.env` has a callback for port 5002 and a generated 32-byte encryption key. Google client ID and secret were absent, so real OAuth consent and synchronization remain blocked on configuration. No successful Google connection is claimed. Launcher syntax, encryption round-trip/user binding and ignored-secret status were checked; the running demo must restart after credentials are supplied.

### 2026-11-26 ? User-reported Member 10 acceptance

User reports all Member 10 requirements except Req 116 passed: 104, 105, 106, 107, 109, 110, 111, 112, 113 and 114. These are user-reported manual results, not a new automated acceptance run. Google OAuth client credentials were saved to ignored local configuration; configuration and encryption checks pass with the port-5002 callback. Provider consent/sync remain unverified and the running server needs configuration reload.

### 2026-11-26 ? Calendar panel and exit-exam follow-up

User reports rejected exit-exam details visible only in notifications. Recorded in fixes.md as open, qualifying the prior Member 10 acceptance statement. Running port-5002 API reported calendar configured=false despite saved local credentials. Removed the silent CalendarSyncCard suppression so missing configuration displays the existing setup warning. Local client API points to 5002; Sprint 2 demo restarted to load OAuth configuration (disposable data resets).

### 2026-11-26 ? Rejected exit-exam history

Applied the rejected exit-exam visibility item from fixes.md. Isolated Sprint 2 checks cover Mina rejection ? Ahmed readback, retry while retaining history, refusal of student access to advisor options, and absence of rejected requests from approved plan options. Client build passed with existing size warning. Live demo was not restarted to avoid discarding the user?s test progress; browser acceptance remains pending.

### 2026-11-27 - Req 92 installment confirmation (Member 8)

Implemented `POST /api/extra-hours/requests/:id/deferred-confirmation`, the `Installment` model, `services/extraHoursDeferred.js` and the student confirmation panel on the request detail page (see extra-hours-contract.md, "Installment confirmation").

- **Run:** `node --check` on every changed server file; importing the routes, service and model (the new route is registered); `npm run build` in `client/` passed.
- **Not run:** no server, database, seed or browser was started, so the transaction, replay, 409/503 paths and the UI were **not exercised**. Req 92 is not verified. the shared `seed-sprint2.js` (also run by the demo and evaluation chains) now adds `s2.instready` (three installments, the first paid) and `s2.instnone` (none), each submitted, approved and given the installment choice through the real services and left unconfirmed for browser checks; it was syntax-checked only, not executed. `seed-member9.js` is unchanged, so its deferred/dropped students still use synthetic installment IDs.
- **Open:** no process creates installments outside the seed; the team has not agreed the installment source; Member 9 has not reviewed the `activateCourses`/`checkStillApplies` exports; the Req 92 -> 89 dependency in the workbook is still unconfirmed; `sprint-2-manual-tests.md` E08/F09 still describe Req 92 as missing. `checkStillApplies` messages end "before paying", which reads oddly for an installment.

## Button tiers in every section (2026-11-27)

- **Browser (headless Chrome, `npm run demo`, coordinator, advisor, administrator, advising and normal student; about 45 pages plus the first record each list links to; light and dark):** no section drew more than one filled button, and every on/off group drew the chosen button filled and the others outlined. The mailbox toolbar showed All filled, Unread outlined and Mark all as read as text only.
- **Fixed:** the coordinator dashboard's task filter drew its own grey pills; it now uses the shared buttons (chosen filled, others outlined) and keeps its existing 160ms colour fade.
- **Not covered by the run:** dialogs and confirmations (checked in code instead: one filled button each), and pages reached only through forms or deeper links.

## Advisor handover assistant (Member 5, 2026-12-07)

- **API (`server/test/handoverAssistant.local.mjs`, ignored; temporary replica set, stand-in for the model provider): 13 passed (rerun 2026-12-08 after the switch to OpenRouter, with the browser check).** Tool list and arguments; the named submitting advisor; another advisor's private plan hidden from tools and prompt; refusal of other advisors, students, coordinators, out-of-system advisors and signed-out callers; access revoked after a second reassignment; invented citations dropped; model failures return 503 without the key.
- **Browser (`server/test/handoverBrowser.local.mjs`, ignored; headless Chrome, evaluation seeds on a temporary database, stand-in model):** reassigned the seeded student "Pending Payer" from Ahmed to Omar; dashboard row, handover, answer naming Ahmed, source link, row cleared, unavailable-model message, dark mode. The only console error was the missing `favicon.ico`. `npm run build` passed.
- **Real OpenRouter calls (`server/test/handoverLive.local.mjs`, ignored; 2026-12-08, fictitious seed data, through `askHandover`):** `nemotron-3.5-super-vl` answered 5 of 5 correctly (withdrawer, priority, deadline, cost, and declining a GPA question) in 2-21 s; `nemotron-3-ultra` 3 of 3 in 5-13 s. `gemma-4-31b-it` and `particle-1` returned 429 on every call (busy upstream), so neither is used. A request listing a busy model first was answered by the second. One day's sample; free models vary.
- **Not verified:** real model answers from the screen itself, and behaviour at the daily limit; an external MCP client other than the SDK's; the Maya walkthrough on the compact evaluation database.
- **Found and fixed:** `seed-courses.js` set the Winter 2026/2027 swap deadline before the advising deadline (commit `b04588d`), so every seeded run failed. The swap deadline is now 2026-11-30.
- **Handover button (2026-12-08, headless Chrome, compact evaluation database):** the current advisor sees it on Maya's record, reaches the question box and has a back link to the record; the previous advisor doesn't see it. `npm run build` passed.
- **After merging Member 6's PR #85 (2026-12-08):** API checks 14 passed, including another advisor's submitted plan listed and cited without a link; `npm run build` passed. Not rechecked in a browser.

## Carpool timetable matching and student screens (Member 8, 2026-12-10)

Adds `services/carpoolMatching.js`, `controllers/carpoolMatching.controller.js`, `GET /api/carpool/matches`, the `client/src/pages/carpools/` screens, the `carpool` navigation workspace, a Find-a-ride dashboard link and `carpool_*` notification destinations. Built on Member 2's carpool backend, which is unchanged except one route line and one import.

- **Matching logic (standalone Node check of the pure functions, 2026-12-10):** against the demo numbers — first class 08:30, last class 14:00/18:00 — a morning ride leaving Al Rehab at 07:45 fits (arrives ~08:05), one leaving 08:20 does not (arrives ~08:40); a 14:30 return fits a 14:00 finish and not an 18:00 finish; a day with no class returns `fits: null`. Travel estimate for Al Rehab is 20 min. Matches the contract's rules.
- **`npm run build` (client) passed**, emitting the `CarpoolsPage`, `MyJourneysPage` and `DrivePage` chunks. Server files pass `node --check` and the controller/route import chain resolves.
- **End-to-end matching against a real database (2026-12-10, disposable `mongodb-memory-server` replica set).** Ran `seed.js` + `seed-courses.js` + the new `seed-member8.js`, then called `loadScheduleContext` + `fitForRide` on the seeded rides. With both students starting 08:30, Early (finishes 14:00) fit the 07:45 morning ride **and** the 14:30 return; Late (finishes 18:00) fit the morning ride **but not** the 14:30 return; both contexts resolved to `ready` with `firstClassStart: 08:30`. A Friday resolved to `no_class`. This exercises the term lookup, the `entries.offering.course` populate feeding `buildSessions`, and the first/last-class computation. (Harness note: the test must register all models before populate, as `app.js` does.)
- **Carpool demo seed added:** `server/src/seed/seed-member8.js` (`npm run seed:member8`, and now part of `npm run demo`). Additive, local-DB-only; builds a dedicated term with teaching dates spanning today, three accounts (`carpool.early`/`carpool.late`/`carpool.driver@student.guc.edu.eg`, password `Password123!`) and the two pre-made rides, printing the chosen ride date.
- **Not verified:** the browser walkthrough of the screens (request a seat, approve the final seat, invitations, emails appearing on approval, the last-seat 409 reload) and the live HTTP `GET /api/carpool/matches` with no `date` / bad `direction` / a staff token (expect 400/400/403). The `no_schedule`/`outside_term` context branches are covered by the pure-function check but not yet against seeded data.
