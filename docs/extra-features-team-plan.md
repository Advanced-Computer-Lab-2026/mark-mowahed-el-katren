# Five extra features — ten-member delivery plan

Use five pairs, each responsible for a working demonstration. Paths are relative to the repository root. “Add” identifies proposed files. “Edit” and “reuse” identify existing files. Assignments draw on the team's Sprint 2 responsibilities.

## Messaging baseline

| Capability | Implemented on the current checkout | Work remaining |
|---|---|---|
| Mailbox | Inbox and Sent tabs, compose page, sent detail and recipient delivery records | Add a Conversations tab within the existing mailbox |
| Finding people | Authenticated recipient search and people picker. Students can select active students and their own advisor. Advisors and coordinators can select active students, advisors and coordinators. | Allow every active role, including administrators, to initiate a private conversation with any other active user by GUC email. Keep existing broadcast permissions. |
| Replies | A recipient can reply privately to the original sender. Each reply points to its parent message. | Give both parties one stable conversation with chronological history and participant-only access. Keep broadcast replies private. |
| Unread state | Inbox notifications and their read state already exist. | Add per-participant conversation unread counts that persist after refresh. |
| Moderation | No block/report workflow was found in the inspected message routes and model. | Enforce blocking on direct sends and replies. Allow reporting a specific message and reviewing it through an authorized staff queue. |

## 1. Advisor handover assistant — Members 6 and 5

**Member 6 — reassignment and case data.** Edit the successful reassignment path in `server/src/controllers/students.controller.js` (assignAdvisor). Add `server/src/services/advisorHandover.js` and `server/src/routes/advisorHandovers.routes.js`. Assemble outstanding requests, upcoming deadlines and permitted next actions. Include source links and distinguish assigned advisor from submitting advisor. Scope reads to the current assignment, including after a second reassignment. Exclude another advisor's private drafts.

**Member 5 — MCP tools and advisor interface.** Add `server/src/mcp/handoverTools.js` and `client/src/pages/advisors/AdvisorHandover.jsx`. Edit `client/src/pages/AdvisorDashboard.jsx` to surface new handovers. Implement the MCP server/transport and register narrow read tools for the authorized case list and individual records. Bind tool calls to the signed-in advisor. Show the handover summary, allow questions and link each answer to its evidence. Use Member 10's shared LLM adapter. Keep the data summary accessible if the model is unavailable.

**Demo:** Reassign Maya while Ahmed owns her pending extra-hours request. The incoming advisor opens the handover and asks who can withdraw. The assistant names Ahmed and links the request. A different advisor cannot retrieve the handover through the API or MCP.

## 2. Personalized swap availability alerts — Members 4 and 7

**Member 4 — watch persistence and matching.** Add `server/src/models/SwapWatch.js` and `server/src/services/swapWatchMatching.js`. Edit `server/src/controllers/swapRequests.controller.js` to evaluate watches after a successful opening. Reuse `server/src/utils/swapRequests.js` and `server/src/services/swapRequestWorkflowLookup.js`. Match the term, exact subjects, desired groups in both directions, processed schedules and open deadline. Deduplicate deliveries for a watch and request, including overlap with existing swap alerts.

**Member 7 — watch controls and notification destination.** Edit `server/src/routes/swapRequests.routes.js`, `client/src/pages/swapRequests/SwapRequestsCard.jsx` and `client/src/pages/notificationDestinations.js`. Implement create/list/edit/cancel watch controls even when there are zero matches. Open an eligible request directly from the alert. Preserve requester anonymity and show when an alerted request has already closed.

**Demo:** s2.normalone watches group 5CS2 before any match exists. As s2.normaltwo, open a 5CS2-to-5CS1 request. The first student gets one actionable alert. Check a wrong subject set and a cancelled watch.

## 3. Timetable-based carpooling — Members 2 and 8

**Member 2 — offers, bookings and seats.** Add `server/src/models/CarpoolOffer.js`, `server/src/models/CarpoolBooking.js`, `server/src/routes/carpools.routes.js` and `server/src/services/carpoolBookings.js`. Support pickup point, weekday, direction, time, seats, rider requests and driver approval. Track seat usage per journey date. Two approvals for the last seat must produce exactly one confirmed booking. Cancellation releases the appropriate seat.

**Member 8 — timetable matching and student screens.** Add `server/src/services/carpoolMatching.js` and `client/src/pages/carpools/CarpoolsPage.jsx`. Edit `client/src/pages/StudentDashboard.jsx` to add Find a ride. Use processed timetable meetings, term teaching dates and Cairo time. Compare inbound arrival with the first class and outbound departure with the last. Show why a ride fits, the driver's requests and the rider's confirmed journeys.

**Demo:** Two students from one pickup area start at 08:30 and finish at 14:00 and 18:00. Both match the morning journey. Only the first can take a 14:30 return. Let the evaluator approve the final seat.

## 4. Direct messaging across all roles — Members 9 and 3

**Member 9 — extend the existing API.** Edit `server/src/routes/advisingMessages.routes.js`, `server/src/controllers/advisingMessages.controller.js` and `server/src/models/AdvisingMessage.js`. Add `Conversation.js`, `MessageBlock.js` and `MessageReport.js` under `server/src/models/`. Reuse message storage, authentication and existing delivery helpers. Add a unique participant pair, conversation history, per-user read position, active-user email lookup, blocking and reporting endpoints. Check membership on every thread read/write. Register named routes before /:id. Scope the widened recipient rules to direct conversations.

**Member 3 — extend the existing mailbox.** Edit `client/src/pages/messages/MailboxLayout.jsx`, `messagesShared.js`, `MessageComposePage.jsx` and `Messages.css` in that directory. Add `ConversationsPage.jsx` and `ConversationThread.jsx`. Reuse the people picker and compose controls. Deliver the third tab, chronological replies, unread indicators, block/report controls and restricted staff report view. Selecting the same person again opens the existing thread. (2026-12-12: built. Conversations tab, conversation page, unread counts on the tab and in the bell, block/report, a staff-only Reports tab, and Messages for administrators. `MessageComposePage.jsx` needed no change: direct conversations use their own dialog because their search covers every active person. Member 9's API had four small changes, each recorded in [verification.md](verification.md) and [architecture.md](architecture.md#direct-conversations-across-roles-sprint-3-member-9-api-member-3-ui): Sent leaves out direct messages, `peerActive`, reading a conversation also reads its notifications, and report people carry `studentType`. The demo journey passed in the browser on 2026-12-12.)

**Demo:** A student initiates a conversation with Nadia. Nadia replies and starts a conversation with an unrelated advisor. Verify unread counts after refresh, deny a third user's thread request, block a reply and report one message. Regression-check coordinator broadcast, private reply, Inbox and Sent.

## 5. Advisor AI schedule examples — Members 1 and 10

**Member 1 — generate and validate candidate timetables.** Add `server/src/services/scheduleSuggestions.js`. Reuse `server/src/services/courseEligibility.js`, `advisingAllowance.js`, `mandatoryCourses.js`, `schedulingPreferenceLookup.js` and `draftValidation.js`. Use semester, major, standing, transcript, mandatory courses, approved hours, published session groups, capacities and preferences. Validate preview candidates without reserving seats. Return distinct feasible examples and preference tradeoffs, or an explanation when no candidate fits. (2026-12-10: built. The route is `POST /api/advising-schedules/:scheduleId/suggestions` on the existing draft router, so `app.js` needed no new mount; Member 10 can call `suggestSchedules()` directly or this route. Contract in [architecture.md](architecture.md#advisor-schedule-examples-sprint-3-member-1-backend-language-model-and-screens-by-member-10-2026-12-10).)

**Member 10 — embedded LLM and draft-editor experience.** Add `server/src/services/advisorLanguageModel.js`, `server/src/routes/scheduleSuggestions.routes.js` and `client/src/pages/advisingDrafts/ScheduleSuggestions.jsx`. Edit `client/src/pages/advisingDrafts/DraftEditorPage.jsx`. Own provider configuration and adapter, shared with Member 5. (2026-12-07: Member 5 wrote `advisorLanguageModel.js` using OpenRouter; reuse it, see [advisor-handover.md](advisor-handover.md).) Let advisors request examples and refine preferences in natural language. Pass verified candidate data to the model and display the underlying timetable and hours alongside its explanation. Previewing an example must leave the current draft intact.

**Demo:** Prepare two valid schedules for one student. Ask for fewer campus days, then for a particular day off. Show how the preferred example changes and why. Fill the final feasible group and confirm the assistant explains the constraint instead of inventing a slot.

## Coordination and delivery

1. **Agree on interfaces first.** Each pair supplies a success example, a blocked case, required permissions and fixture accounts. Members 5 and 10 agree on the server-side LLM interface, provider settings, timeout behavior and minimum permitted student data. Member 6 owns factual handover data. Member 1 owns timetable validity.
2. **Build one complete journey per pair.** Each pair owns its seed scenario and API checks. Keep presentation fixtures reproducible on a disposable database. Prepare real-course offerings with valid session counts for schedule suggestions and two processed timetables with different end times for carpooling.
3. **Coordinate shared edits.** Member 1 integrates backend route mounts in `server/src/app.js`. Member 3 integrates client routes in `client/src/App.jsx` and navigation in `client/src/components/navigation.js`. Each feature pair supplies its route and role rules. Members 4/7 and 9/3 agree on distinct notification types and destination URLs.
4. **Rehearse together.** Each pair demonstrates the successful flow and one changed condition or refusal. Repeat existing advisor reassignment, manual draft editing, swap completion, processed timetable display and mailbox broadcast/reply after integration. Each pair records the actor, starting data, expected result and one screenshot for its presenter.
