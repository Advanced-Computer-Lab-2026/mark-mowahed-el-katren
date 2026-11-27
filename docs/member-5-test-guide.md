# Member 5 website test guide

This is the shared, website-only checklist for Member 5's requirements. Add each requirement's fixture data and browser steps here as it is implemented.

## Requirement 36: find and complete an eligible whole-schedule swap

### Prepare the fixture

From the `server` directory, run:

```powershell
npm run seed:req36
```

The seed creates or reuses dedicated normal-student accounts, a future test term, two published groups, and processed schedules. It does not clear collections. On each run it removes only an open Req 36 fixture request for the dedicated requester, so the test starts ready for a new request. It leaves other students' records and completed fixture history untouched.

Both accounts use the local-development password `Password123!`:

| Role in test | Email | Starting schedule |
|---|---|---|
| Requester (submits the request) | `req36.requester@student.guc.edu.eg` | `REQ36-B`, Wednesday 11:00–13:00 |
| Viewer (finds and completes it) | `req36.viewer@student.guc.edu.eg` | `REQ36-A`, Monday 09:00–11:00 |

The shared course is `TST 936`, and the test term is Winter 2098/2099. The term's swap deadline is in the future so the browser permits the request and completion.

### Test the full flow on the website

1. Start the server and client. Run the seed command above once before starting the test.
2. Sign in as the **requester**. On **My schedule**, confirm the `TST 936` schedule is visible.
3. Click **See other groups**, select **REQ36-A**, then click **Request a swap**. Confirm the request appears in the Swap requests section.
4. Log out, then sign in as the **viewer**. On **My schedule**, find the incoming request in the **Swap requests** section under **Requests you can complete**.
5. Confirm it shows current group **REQ36-B** and requested group **REQ36-A**. Click **View schedule** to review the requester's schedule; their identity should remain hidden.
6. Click **Complete this swap**, then **Confirm swap**.
7. Reload both accounts in turn. The viewer should now be in **REQ36-B**, the requester in **REQ36-A**, and the request should show as completed in the Swap requests section.

Use separate browser profiles if keeping both accounts signed in at once; the app shares login state across tabs in one profile. If you want to restart the scenario, rerun `npm run seed:req36`; it resets only the dedicated requester's open fixture request and restores the two test schedules.

## Requirements 84 and 95: extra-hours request details and history

### Prepare the fixture

From the `server` directory, run:

```powershell
npm run seed:req84-95
```

This additive seed creates or refreshes a Coordinator, Advisor, two Advising Students, their Spring 2098/2099 drafts and pending extra-hours requests. It does not clear collections. If an unresolved request already exists, the seed reuses it so you can continue the student-history check. It resets the dedicated fixture accounts to active with the listed password and restores the test students' Advisor assignment. All fixture accounts use `Password123!`:

| Role | Email | Student ID |
|---|---|---|
| Coordinator | `req8495.coordinator@guc.edu.eg` | - |
| Advisor | `req8495.advisor@guc.edu.eg` | - |
| Advising Student | `req8495.student@student.guc.edu.eg` | `99-84951` |

The request is for course `TST 991` (that is the **course**, not the student's name): 2 new-course extra hours, itemized at EGP 800/hour for EGP 1,600 total. The student is **Req84-95 Test Student**, ID `99-84951`. The fixture draft has 28 selected hours and the semester 6 standard allowance is 30 hours, so the displayed calculation projects 32 hours. The request starts with a Coordinator decision pending.

### Test Req 84 as Coordinator

1. Sign in as the **Coordinator** and open **Extra-hours requests** from the dashboard.
2. Find student ID `99-84951` and open **Review request**.
3. Check that the detail shows the student and Advisor, requested course and hours, eligibility calculation, per-hour rate and subtotal, total charge, pending decision, and submission date.
4. Enter a response note and approve the request. The page should show **Awaiting payment choice**; approval alone does not activate hours or collect money.

### Test Req 95 as the Advising Student

1. Sign in as `req8495.student@student.guc.edu.eg` and open **Extra hours → My requests**.
2. Open the request. Confirm its current status, Coordinator's decision and note, the Coordinator's name and decision date, and the request history.
3. Confirm the decision and status remain visible after refreshing the page.

To check the Advisor view, sign in as `req8495.advisor@guc.edu.eg`, open **Students**, find `99-84951`, choose **Extra hours**, and open the request. The Advisor should see its status and decision history without Coordinator decision controls.

The current payment/installment integration has no failed-payment flow. The UI can show the implemented request and settlement states, but a real **Failed** payment status cannot be generated until that integration is added.

## Requirement 117: student event notifications

Notifications appear under the bell in the header. Use **Unread** to find new items. The current fixtures exercise these website flows:

1. **Open and completed swap:** run `npm run seed:req36`, sign in as the Req 36 requester, submit a request, then open the bell. Expect **Your schedule swap request is open**. Sign in as the viewer, complete the swap, then check the bell for each student: both should receive a completion notification.
2. **Extra-hours decision:** run `npm run seed:req84-95` with a pending fixture request. As the test Coordinator, approve it with a note. As the Advising Student, open the bell and confirm an extra-hours approval notification appears. The Advisor may also see the update for their own student's request.
3. **Review and reopening:** when an advising schedule is ready for student review, its student should receive a notification. Reopening a processed schedule should notify that same student. These flows require a real schedule in the corresponding state; the Req 84/95 fixture's draft is intentionally not ready to publish.

The current code also sends notifications for extra-hours rejection, settlement choice, payment (success to the student and Advisor, failure to the student only), refund and cancellation. Graduation-plan and exit-exam decisions notify the student and creating Advisor. Schedule processing (Req 81) and slot-change decisions (Req 48) notify the student. Every event is covered by the ignored API suite `server/test/req117-120-123.test.mjs` (35/35 on 2026-11-27; see verification.md). Only deferred-charge confirmation has no writer: Member 8's Req 92 must call `notifyExtraHoursChange(request, actor, "deferred")`, whose message already exists. Don't seed fake notification rows as evidence for it.

## Requirement 120: Coordinator action notifications

Implemented triggers include submission of an extra-hours request, a graduation plan and an exit-exam request. Active Coordinator accounts receive an in-app notification and email; each request stays in its Coordinator queue until decided.

### Test the extra-hours notification on the website

1. Run `npm run seed:req84-95` from the `server` directory. Start the server and client if they are not already running. The command prints a separate Req 120 student and request ID; the student is `req120.student@student.guc.edu.eg`, ID `99-12001`.
2. Sign in as `req8495.coordinator@guc.edu.eg` with `Password123!`, refresh the page, and open **Extra-hours requests**. Find the pending request for student ID `99-12001`.
3. Reject that request with a response note. This makes the Req 120 fixture term available for another request; rejection also sends the existing student/Advisor decision notifications.
4. Sign in as `req8495.advisor@guc.edu.eg` with `Password123!`. Open **Students**, find student ID `99-12001`, and go to **Extra hours**.
5. Create a new request for the student's `TST 991` course (2 extra hours), enter a reason, preview the quote, and submit it.
6. Sign back in as the Coordinator and check the bell. Expect a new **Extra-hours request submitted** notification naming the student, term and course. Open **Extra-hours requests** and confirm the request appears as pending.

The Req 84/95 and Req 120 students have separate schedules and requests, so an already-approved Req 84/95 request won't hide the Req 120 pending row. The seed inserts this starting Req 120 request directly, so it does not create a notification. Reject it, then submit through the Advisor website flow to create a real notification event. If the seed output doesn't show the Req 120 request with `pending` status, or it is missing from the Coordinator page after refresh, confirm that you ran the command from `server`, signed into the dedicated Coordinator account, and that seed and server use the same database configuration. If a delivery warning appears, the newly submitted request is still saved; check the notification bell and configured email transport.

Graduation-plan, exit-exam and mandatory-course-removal submissions also notify active Coordinators. All four types are asserted in `server/test/req117-120-123.test.mjs`. Financial-reversal requests are not applicable (team decision, 2026-11-27): a reversal is a direct Coordinator/Administrator action, not an incoming request, and its result notifies the student and Advisor under Req 117.

## Requirement 121: advising deadline reminders

The Req 84/95 seed also prepares an open advising draft for `req120.student@student.guc.edu.eg` (student ID `99-12001`) in a test term whose advising deadline is set five days from when the seed runs. The schedule remains in `draft` status. The server's reminder scan runs on startup and hourly after that.

1. Run `npm run seed:req84-95` from the `server` directory and note the printed Req 121 deadline.
2. Restart the server after seeding so the startup scan checks the newly created schedule immediately.
3. Sign in as `req8495.advisor@guc.edu.eg` with `Password123!`. Open the notification bell. Expect **Advising deadline is approaching** for student `99-12001` and the `Winter 2100/2101` schedule.
4. Sign in as `req8495.coordinator@guc.edu.eg` with `Password123!` and confirm the same open-schedule reminder appears.
5. Restart the server once more and refresh both notification pages. The same schedule/window reminder should not be duplicated.

Schedules in `processed` status, inactive students, and students without an active Advisor are excluded from Advisor reminders; active Coordinators receive reminders for active advising students' open schedules. The seed's five-day deadline exercises the seven-day reminder window. The separate 24-hour window requires a schedule with a deadline within one day; both use the same deduplication behavior.

## Requirement 123: schedule processing and reopening history

The `seed:req84-95` fixture also creates `req123.student@student.guc.edu.eg` (student ID `99-12301`) with a processed advising schedule in Spring 2098/2099. Use the Coordinator account `req8495.coordinator@guc.edu.eg` / `Password123!` to create a real reopening history entry:

1. Run `npm run seed:req84-95` from `server` if the fixture is not present.
2. In the Coordinator site, open **Students**, find student ID `99-12301`, and open the **Schedule** section. Select Spring 2098/2099 if it isn't already selected.
3. Choose **Reopen schedule**, enter a reason, and confirm.
4. Open the student's **Schedule activity** section. Confirm the row shows the student ID, **Schedule reopened**, version 1, Coordinator name/email/role, date and time, and the reason you entered.
5. Open the global **Schedule activity** item in the sidebar and confirm the same row appears there. Restarting or refreshing should not add another row; each successful reopening adds exactly one audit entry.

The Schedule activity section and global page are restricted to Coordinators and Administrators. Processing a schedule that is ready for student review (Req 81, **Process schedule** in the staff Schedule section) adds a **Schedule processed** row with the new version; processing it again after a reopening records version 2.
