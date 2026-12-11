# Workflow audit

A concise record of friction found per role, what changed, and what is still open. Dated test evidence is in [verification.md](../docs/verification.md).

## Findings by role (browser and source review, 2026-11-03)

| Role | Main tasks | Friction found | Status |
|---|---|---|---|
| All | Move around, recover from wrong addresses | Three product names; duplicate titles; silent redirects to profile or home | Fixed |
| Normal student | See schedule, request override | Side panel cut off; cyan "Free" week looks like a real timetable; popups for errors; dead pages `/student/courses` and `/student/overrides` | Fixed |
| Advising student | Schedule, preferences, history, wallet, advisor | Same schedule page issues | As above |
| Advisor | Review overrides, review students | Search repeated across 4 pages; back links lose the student; override cards showed "Unknown Student"; generic error text | Fixed |
| Coordinator | Advisors, groups, students | Search repeated across 4 pages; home page labelled "(Dev)" and "(Req 30)" and held only one form; two sidebar items for one area | Fixed |
| Administrator | Catalogue, terms, offerings, students | Search repeated; import listed separately from the catalogue; side-panel editors | Fixed |

## Navigation changes

| Before | After | Capability kept through |
|---|---|---|
| Coordinator: Manage advisors, Assign advisors, each a list beside a side panel | Advisors, with two tabs. Each is a searchable list with row actions and a dialog | Same routes. Also from the student's Overview |
| Admin: Import courses | Removed from the sidebar | "Import CSV" in the catalogue |
| Staff: Student preferences, schedules, academic history pages | Sections of one student page | Old addresses redirect to the right section, or to the student list |
| Advisor and staff: two separate student lists and detail pages | One list and workspace, with role-specific filters and API | Same URLs: `/advisor/students`, `/staff/students` |
| Coordinator home: assign-to-group form | Dashboard of real work counts; assignment is on the normal student's Overview | Same API; the form now offers only groups matching the student |
| Schedule groups: one page holding the list, an always-open form and the details | List, read-only group page and editor page, each with its own address | Same API. The old address is now the list |
| Administrator: one page per area, holding a narrow list and an always-open form | List, read-only record and editor page for courses and offerings; list and editor for terms | Same API. The old addresses are now the lists |
| Notifications in the sidebar | Bell in the top bar with unread count | Same route |
| My profile in the sidebar | Account link at the bottom of the sidebar | Same route |
| `/student/courses`, `/student/overrides` (text only) | Redirect to `/student` | Overrides are requested from the schedule page |
| Coordinator/Administrator: schedule processing history | Global **Schedule activity** page plus a **Schedule activity** section on each advising student's record | Read-only history API; entries are recorded by processing/reopening actions. Both views share one component, so both filter by action and date, search by student ID or staff name/email, and export the filtered history as CSV; the filters live in the address, so a filtered history can be shared |

No address was removed. Old ones redirect.

## Student workspace (Reqs 6-9, 10, 14-15 links, 30-31, 50-58)

**Before:** finding a student's schedule, history and preferences meant up to four separate searches, and back links lost the student.

**After:** search once, open the student, and switch sections. Back to students restores the search and filters.

**Kept:** every filter for both roles, the transcript PDF, account activation (administrators only), assignment history, and advisor scope through the advising API.

## Advising drafts (Reqs 62, 70, 74, 75), 2026-11-05

**Journey:** an advisor in the advising system, or a coordinator, opens an advising student's record. From the **Schedule** tab they choose **Create draft schedule** and pick the term in a dialog. Only terms still open for advising, and with no schedule yet for that student, are offered. The draft editor then opens on its own page. It shows the student's preferences, the chosen courses (each with its sessions and remaining seats on request), and **Add courses**: the eligible courses grouped by recommended semester, the student's current semester open and the rest folded, four rows per group until **Show all**, with search, Core/Electives and "Only what fits" filters, and a hint of how each course fits the hours left (changed 2026-11-27, on user instruction, so it is never one long list; the server still decides). **Add** saves the course at once and opens its lecture, tutorial and lab choices under it; the choices appear in the **Weekly schedule** at the bottom as they are picked, dashed until assigned (changed 2026-11-27, on user instruction, so staff no longer save before seeing the week). Removing a course also saves at once; one with assigned sessions asks first and releases its seats. **Done** returns to the Schedule tab, where the chosen courses and **Edit draft** wait for next time.

**Decisions:**
- Any advisor in the advising system can work on any advising student's draft (Reqs 50, 53, 62). Administrators read only, and are refused at the editor address.
- The reason a draft is locked is shown before anyone starts: the advising deadline, or the schedule no longer being a draft. The same goes for why no draft can be started: every term is closed, every open term already has a schedule, or the account is deactivated.
- A draft without assigned sessions says "No sessions assigned yet" instead of showing a week of "Free".
- When two people edit at once, the second save is refused and offers **Reload draft**.
- Other terms' schedules are linked from the Schedule tab, so a second draft is never out of reach.

**Validation (Req 79, 2026-11-06):** the Schedule tab and the editor's side column list every issue in the saved draft. Issues are grouped in the order a person would fix them (offerings, mandatory courses, prerequisites, credit hours, sessions, clashes, capacity, then information), and each is labelled Blocking or Information in text. With unsaved changes, the editor says the list is for the saved draft. A draft with no issues says so. A failed check has its own Try again and doesn't block the page. Administrators, who read schedules only, don't see validation.

**Session assignment (Req 76, 2026-11-11):** each saved course's row says what it has assigned ("Assigned: lecture group 1, tutorial group 3" or "No sessions assigned"). **Show sessions** turns the lecture, tutorial and lab lists into choices, each with a "No …" option. Full sessions stay listed but can't be chosen, unless the student already holds that seat. A clash with the course's own or other assigned sessions is named before submitting and disables **Assign sessions**. Assigning reserves seats immediately, shows the server's message under the lists, and refreshes the seats, the week and validation. Courses are saved as soon as they are added, so every chosen course's lists can be used straight away. An unassigned choice shows dashed in the week and counts as unsaved work when leaving.

**Changing sessions (Req 77, 2026-11-11):** in the same panel, once a course has sessions, choosing different ones lists **Changes to save** ("Lecture: group 1 → group 2", "Lab: group 1 → none"), the button reads **Save session changes**, and **Undo changes** puts the choice back. Saving moves each seat in one step and the message names every move. A full session or an overlap refuses the change and the student keeps the old session. Changing reuses the assignment panel rather than adding a second control, so there is one place to read and change a course's sessions.

**Removing sessions (Req 78, 2026-11-11):** each assigned session has **Remove** beside it, and a course with more than one assigned session has **Remove all sessions**. Choosing "No …" and saving removes too. Every removal asks first, naming the session and saying the student's seat is released straight away, so another student can take it, and that the course stays in the draft. Cancel has focus. Remove buttons are hidden while a choice is unsaved, so a removal never sends a half-made change. Removing sessions is how a course with sessions is then removed from the draft, as the save message says.

**Ready for student review (Req 80, 2026-11-11):** on the student's Schedule tab, beside **Edit draft**, **Mark ready for student review** is offered while the draft can be edited. When it can't succeed it is disabled and the reason sits under it: no courses yet, still checking, or "Fix the N blocking issues under Validation first", with the issues listed just below. Confirming says the student will see the schedule read-only, is notified, and that it can't be edited while under review. Afterwards the tab says when and by whom it was marked, and **Edit draft** becomes **View draft**, where the editor explains the lock. The student's My schedule shows the schedule with a note that it is for review, read-only, and to contact their advisor if a session doesn't work. The action lives on the Schedule tab, not in the editor, because it is a decision about the saved draft made next to its validation.

**Reopening (Req 82, 2026-11-11):** a processed advising schedule shows **Reopen schedule** on the Schedule tab. It is disabled with the reason under it after the advising deadline or for a deactivated account. It opens a short dialog that states the consequence (draft again, hidden from the student until ready again, the student is notified, sessions and seats kept) and asks for a required reason, which is recorded in the processing history and isn't shown to the student; the dialog's wording replaces a second confirmation. A failed reopen keeps the typed reason. Afterwards the tab says when, by whom and why it was reopened, the workflow status reads Reopened, and the journey continues as for a draft: edit, validate, mark ready. The student's My schedule shows no schedule meanwhile, and the notification says it was reopened. The history itself is listed by Member 5's Req 123, not here.

**Graduation planning and exit-exam requests (Reqs 103, 108, 115; 2026-11-25):** the Advisor starts or opens a graduation plan from the student's **Graduation plan** record section. The existing editor assigns remaining courses and the server enforces completeness, term season, prerequisite order and credit limits at submission; this is the shared foundation for Req 103. From the same student record, the Advisor can request an exit exam for the one remaining failed course and explain why no valid upcoming term placement exists. The Coordinator's existing Req 109 queue decides it. The advising student's **My graduation plan** page now lists their own exit-exam requests, statuses and Coordinator response notes, including before a plan is accepted.

**Requesting a slot change (Req 40, 2026-11-23):** on an advising student's **My schedule**, while its schedule is Ready for Student Review and before the advising deadline, each assigned session has a **Request change** action. The dialog identifies the course and session and accepts an optional preference note. Sending creates a pending request without changing the schedule. A pending request for the same course component removes its duplicate action; students can follow requests and decisions under **My slot-change requests**. If no advisor is assigned, the student is told a coordinator can review it. Requests are separated from legacy overrides through `requestKind`, and the API records the current assigned slot itself.

**Advising overview, bachelor project & mandatory-course selection (Reqs 59, 60, 63; 2026-11-25):** an advising student's **Overview** now includes a **Credit-hour allowance & bachelor project** card for Advisors, Coordinators, and Administrators showing calculated credit-hour limits, extra-hours eligibility, and bachelor-project eligibility reasons. In the draft editor (`DraftEditorPage`), a **Bachelor project** section lets staff add/update/remove a Winter or Spring project for eligible students, tracks the 2-core / 2-humanities (max 4) limits, switches course allowance to extra-hours mode, and surfaces a **Mandatory courses** card above **Other eligible courses** with individual/bulk Add controls and upfront blocks when mandatory courses are unselected or consume all available hours. `ExtraHoursRequestForm` supports bachelor-project extra-hours quotes.

**Mandatory-course removal requests (Reqs 64–69; 2026-11-26):** advising students' records gain a **Mandatory courses** tab (`/advisor/students/:studentId/mandatory-courses` and `/staff/students/:studentId/mandatory-courses`) where staff select an academic term to inspect unresolved mandatory courses and Advisors submit Req 64 removal requests via a focused `Dialog` with live case-eligibility feedback. Coordinators get a **Removal requests** sidebar destination (`/coordinator/removal-requests`) with pending-first ordering, **Review request** / **View details** actions, `useListQuery`/`ListToolbar` search and filtering (Advisor, status, Cairo submission date range), and a `Sheet`-based detail page (`/coordinator/removal-requests/:requestId`) that preserves filters in its Back link and provides the Req 69 **Coordinator decision** section (required response note, quiet `btn-outline-danger` **Reject request** with `useConfirm`, primary **Approve request** that transactionally removes the course from the mandatory list and any unprocessed draft schedule while releasing seats).

**Limits:** the week view doesn't mark a clash between already-assigned sessions; validation names it.

## Schedule groups (Reqs 28-30)

**Before:** the create form filled the page even when reading, and a group's details appeared below it, off screen. There was no week view. Clashes, locked groups and duplicates appeared only as errors after saving. "Templates" and "groups" named the same thing.

**Bugs found and fixed:**
- The term filter showed Spring while listing Winter groups, because an older response overwrote a newer one.
- "No major" could never be saved, so groups for early semesters couldn't be created.
- API messages said `entries[1]` instead of naming the course.

**After:** filter or search the list, open a group to see its week, courses, seats and students, then edit on a separate page. Choosing a course fills in its session, "Add all" adds every course open to the group, and clashes show immediately. A group with students explains why it is locked and lists who to move. Moving a student is still done from their record, and the group page links to the matching students.

## Administrator screens (Reqs 19-27)

**Before:** each page split a narrow list and an open form side by side. Nothing had its own address, so a course or offering couldn't be linked to. The offerings page opened on whichever term sorted first, even with none of its data. Refresh buttons stood in for up-to-date data, and search applied differently on each page. API errors showed `slots[1]`, database IDs and field names.

**Bugs found and fixed:**
- The downloadable CSV template could not be imported: its headers weren't ones the server accepts.
- Date-order mistakes on a term returned a 500 error instead of a 400.
- "All majors" on an offering's group actually meant "no major", because the API compares it exactly. It now says "No major".

**After:** terms list every date in one table. Courses and offerings can be searched, filtered and linked to. Offerings open on the running term, and the form offers only courses that term can still add. New sessions start from the previous one. Actions a record can't take are hidden, with the reason shown.

**Copying offerings (Req 24, 2026-11-06):** "Copy from another term" sits beside "Add offering" once there are two terms. A Dialog asks for the term to copy into (the one the list shows) and the term to copy from (the latest that starts earlier). A term with nothing earlier says so instead of offering a Copy button. The result stays in the dialog: what to check before publishing (clashes, instructors left off), what copied cleanly, and what wasn't copied with each reason. The list behind it refreshes at once, and "View copied offerings" switches it to the target term's unpublished offerings, where the administrator reviews and publishes each one as before.

## Advisors (Reqs 11-15)

**Before:** both tabs split a list and a side panel. Removing an advisor meant filling in their email first, even from the list. Nothing showed how many students an advisor had until they were selected. Assigning meant leaving the student's record for a separate page, which then lost the student.

**After:** Manage advisors lists everyone with status and student count, and adds or removes from the row. The required email flow stays in its own dialog, showing the name once the email is valid. An advisor's student count opens exactly those students. Assign to students filters by advisor, major and semester, and assigns in a dialog that shows history and the consequence. The same dialog is on the student's Overview. The dashboard's "without an advisor" count opens this list, ready to assign.

**Backend:** a course can no longer be deleted while an offering uses it.

## Requests and dashboards (Req 31-34, overrides)

**Before:** a student with no schedule saw a full week of "Free" and a swap button that could only fail. "+ Request" was always offered, and failed only after typing for anyone without an advisor, which is every normal student. The advisor's page opened with notifications above the requests, and stat cards and Refresh buttons repeated what the page already showed. Approve and reject were one click with no way back, and the API let a decided request be flipped.

**After:** students see their week, courses and requests, or an explanation of who acts next. Requests are only offered when they can succeed. The advisor sees waiting requests first, with everything needed to decide. Rejecting asks first, approving does not, and decisions are final. Other groups now show their whole week.

## Whole-schedule swap requests (Reqs 35, 37, 38, 39; 2026-11-11)

**Journey:** a normal student opens **My schedule**, chooses **See other groups**, selects one or more groups and submits (Req 35). The new **Swap requests** card on the same page lists every request they sent, newest first, with the term, the groups asked for, the date and a status of Open, Completed, Withdrawn or Expired, plus one sentence saying what happened. **Details** shows the weekly schedule saved when the request was sent. An open request offers **Withdraw**, which asks first. Swaps the student completed for someone else are listed under "Swaps you completed", never naming the other student.

**Boundaries:** while a request is open, See other groups explains that it must be withdrawn first instead of offering a submit that can only be refused. A request closed because the student completed someone else's swap says so, so it does not read as something they did. Expired and final requests offer no Withdraw. A Withdraw from an out-of-date page shows the server's reason and reloads the list. After withdrawing, keyboard focus moves to the card heading because the button is gone. Advising students do not see the card. No sidebar item was added, as agreed in the contract.

**Eligible requests (Req 36, 2026-11-15; placement updated 2026-11-15):** incoming open
requests that match the normal student's current processed schedule appear in **Swap requests**
under **Requests you can complete**. Each row hides the other student's identity and shows
their current group and requested groups; **View schedule** opens the complete saved schedule.
**Complete this swap** asks for confirmation, then calls Req 37, which revalidates and
atomically exchanges both schedules. **See other groups** remains the entry point for starting
a request. Runtime browser verification remains pending.

## Google Calendar synchronization (Req 116, 2026-11-10)

**Journey:** a normal or advising student opens **My schedule**. The Google Calendar card shows connection status in that existing destination. Connecting transfers the browser to Google's OAuth consent page; on return, the student sees a success message and remains on My schedule. A processed schedule can then be synchronized. The card names the separate GUC Schedule calendar, the last synchronized term and time. Repeating the action updates the same events rather than duplicating them.

**Boundaries:** a schedule that is not processed explains who must act next and does not offer synchronization. Expired Google access offers reconnection. Disconnecting confirms that the stored credential will be removed and that existing Google events will remain. Staff cannot open the student page or call the calendar API. No sidebar item was added because synchronization is an action on My schedule, not a separate destination.

**External limit:** the complete UI/API journey was tested against a deterministic Google API substitute. A real Google consent and calendar test still needs the team's OAuth client ID, client secret and registered callback URL.

## Graduation planning and exit-exam decisions (Reqs 104-114, 2026-11-23)

**Advisor journey:** an Advisor opens an advising student's record and chooses **Graduation
plan**. Starting or editing a plan has one row per authoritative remaining course and a term
choice limited to the next Winter, Spring and Summer. Saving keeps an incomplete plan private.
The record page groups saved courses by term, totals each term's hours and names every
submission issue. Only a fully valid draft offers **Submit for Coordinator review**. The main
**Graduation plans** page puts private drafts first so work can be resumed, followed by
submitted and accepted history.

**Coordinator journey:** **Graduation plans** contains **Plans** and **Exit exams** tabs.
Pending decisions appear before history; both lists search student IDs, names/emails and the
creating Advisor, and filter by status, Advisor and submission dates. A plan decision shows
the complete term grouping and requires a response note. Accepting makes the immutable plan
visible to the student; returning it for changes makes it private to its creating Advisor
again. An exit-exam decision shows the failed course and the Advisor's reason, requires a
response note, and rechecks that it is still the student's single remaining failed course.

**Student journey:** an advising student's sidebar has **Graduation plan**. It shows only that
student's accepted plan, grouped by term with course hours and decision history. Before
acceptance, the page explains that no accepted plan is available; it never exposes an
Advisor's private draft or a submitted plan.

**Safeguards and boundaries:** course/term/credit/prerequisite/exit-exam rules are revalidated
by the server on submission, not trusted from the editor. Stale edits and decisions are
refused. Submitted/accepted plans cannot be edited or deleted. Advisor drafts are hidden from
other Advisors and Coordinators, and wrong-role routes show the standard access page. Member
8's later Req 108 request writer and Req 115 student request view reuse the `ExitExamRequest`
model and coordinator decisions described above.

**Browser result:** the Advisor editor and unsaved-work dialog, Coordinator plan/exit-exam
queues and decisions, accepted-student view and wrong-role page were exercised with synthetic
local data. Long names wrapped, dialog focus returned to the trigger, layouts were visually
checked at 1280x720 and 1920x1080, and the browser console was clean.

## Remaining pages

**Before:** each page had its own heading, messages and colors, and several had real problems. Changing the year on academic history replaced the page and lost keyboard focus. Moving a preference lost keyboard focus too. Switching notification filters quickly could show the wrong list. The profile straight after sign-in left out schedule details until Refresh was pressed. Forgot password had an emoji developer banner and a link to `#`, and `/health` used developer wording. The profile claimed "Verified by GUC", which nothing backed.

**After:** all use the shared components and one layout. Preferences open on the term still open, warn before losing changes, and hide what a closed term can't use. Profile reads fresh details on opening, so its Refresh button is gone. The notification filter is in the address.

## Audit matrix (2026-11-04)

What each screen was seen doing in a browser. Slow and failed loads were forced by slowing and then blocking the API on every screen. "Real" means a real action on real data, and "Sim" means the failure was simulated. Full evidence is in [verification.md](../docs/verification.md).

| Screen | Roles | Slow load | Failed load, then retry | Empty | Save or action | Back | Wrong role |
|---|---|---|---|---|---|---|---|
| Student list and record | Advisor, coordinator, administrator | Shows | Recovers | Real | Real, failure sim | Keeps filters | Refused |
| Advising draft editor and Schedule tab (2026-11-05) | Advisor, coordinator; administrator reads | Shows | Recovers | Real | Real, failure sim | Back to schedule | Refused |
| Draft validation in the editor and on the Schedule tab (2026-11-06) | Advisor, coordinator; hidden for administrator | Shows | Recovers (sim) | Real (no issues) | Read only | Not applicable | Refused (API) |
| Extra-hours request form, record, lists and financial records (2026-11-06) | Advisor, coordinator, administrator, advising student | Shows | Recovers (sim) | Real | Real; payments sim | Back to requests | Refused |
| My schedule | Students | Shows | Recovers | Real | Real, failure sim | Sidebar | Refused |
| Preferences | Advising student | Shows | Recovers | Real | Real | Sidebar | Refused |
| Academic history | Advising student, staff | Shows | Recovers | Real | Download real | Sidebar or record | Refused |
| Wallet | Advising student | Shows | Recovers | Real | List sim | Sidebar | Refused |
| Notifications | All signed in | Shows | Recovers | Real | Real | Sidebar | Not applicable |
| Profile | All signed in | Not checked | Warning only, not forced | Not applicable | Not applicable | Sidebar | Not applicable |
| Advisor dashboard | Advisor | Shows | Recovers | Sim | Real, failure sim | Sidebar | Refused |
| Coordinator dashboard | Coordinator | Shows | Recovers | Not applicable | Not applicable | Sidebar | Refused |
| Manage and assign advisors | Coordinator | Shows | Recovers | Filtered only | Real, failure sim | Keeps filters | Refused |
| Schedule groups | Coordinator | Shows | Recovers | Real | Real, failure sim | Keeps filters | Refused |
| Terms | Administrator | Shows | Recovers | Not seen | Create sim, update real | Sidebar | Refused |
| Catalogue | Administrator | Shows | Recovers | Filtered only | Real | Keeps filters | Refused |
| Offerings | Administrator | Shows | Recovers | Real | Real, failure sim | Keeps filters | Refused |
| CSV import | Administrator | Not applicable | Not applicable | Not applicable | Real | Back link | Refused |

| Across every screen | Result |
|---|---|
| One heading, no sideways scrolling, no old styling, no broken text | Yes: 42 pages at 1280 and 1920 |
| Accessibility rules (axe, WCAG A and AA) | No violations on the final sweep. Screen readers not tested |
| Internal links | All 152 open a real page |
| Keyboard | Skip link, visible focus, dialogs keep and return focus. Real journeys completed for coordinator, advisor and student |
| Browser zoom (simulated) | No sideways scrolling at 125%, 150% and 200% of 1280, after one fix |
| Very long names, emails and titles | Wrap without breaking the page. One advisor list scrolls inside its card |
| Fresh `seed:evaluation` database | Empty states explain the next step, and the full journey works across roles |

## Advisor extra-hours list (2026-11-27, on user request)

Advisors create extra-hours requests, so their list is now the **Extra hours** tab of the Requests workspace (`/advisor/extra-hours`, which used to redirect to the student list), beside Slot changes. It has a **Requested by: Me** filter, because advisors in the advising system can see every advising student's requests. **New request** picks the student in a dialog (`ChooseStudentDialog`, shared with Start a plan) and opens that student's request form. The overview's "Extra-hours requests you sent" now really lists only the advisor's own requests (it listed all of them before) and links to the filtered list. The overview queue's description names only what is in it ("3 schedules to prepare."), and its rows show ID, major and semester instead of repeating the action the button already states.

## Course exceptions (2026-11-27, on user request: "make it better")

The legacy "Override requests" card on an advising student's My schedule is now **Course exceptions**. It says what it is for and how it differs from a slot change, shows each request's reason, the advisor's response and what happens next, and lets a pending request be withdrawn. The form explains each exception type in words ("The course or section is full", "I'm missing a prerequisite", "It clashes with another course"). On the server, approving a plain exception used to fail every time; it now records the decision. The workbook has no functional requirement for this flow, so it was kept and made honest rather than extended.

## Navigation by workspace (2026-11-27, on user request)

| Role | Before | After |
|---|---|---|
| Coordinator | 10 sidebar items under four headings, plus Dark mode and Log out rows | 6 workspaces: Overview, Students, Requests, Graduation plans, Records, Administration; related pages are tabs |
| Administrator | 7 items | 4: Overview, Students, Records, Academic setup |
| Advisor | 4 items | 4, renamed Overview and Requests for consistency |
| Advising student | 7 items under three headings | 3: My schedule, Payments, Academic record; Preferences and Slot-change requests are tabs of My schedule |
| All | Profile, Dark mode and Log out as permanent rows | One account menu |
| Lists | A ~200px filter card; three ways to clear | One toolbar row; More filters for the rest; one Clear filters |
| Nested pages | "← Back to …" link | Breadcrumb trail of parents |

Every former page keeps its address. The coordinator's extra-hours queue, which only the dashboard linked to until earlier today, is the Requests workspace's first tab.

## Dashboards rebuilt as one desk (2026-11-27, on user request)

| Role | Before | After |
|---|---|---|
| Coordinator | Four tiles (two showing 0), then seven equal panels: decisions, Req 122 pending work, extra-hours updates, advising-progress bars, per-advisor bars, recent activity. "Waiting for your decision 6" appeared as a tile, a panel title, a badge and a footer breakdown | **Waiting for your decision** (one queue, filters by kind, waiting time, "Decide"), **Setup gaps** (only non-zero, with the fix), **Student progress** (Req 122, which also covers the removed progress and per-advisor charts) |
| Advisor | Four tiles, decisions panel, "students who need you next", progress bars, extra-hours panel, plans to finish | **Waiting for you**: decisions, then schedules to prepare, then plans to finish, in one queue; override requests are still approved or rejected in place. **Your students** as one line of linked figures. The extra-hours panel stays last |
| Administrator | Four tiles, setup checklist, extra-hours list, key dates, status bars, recent activity | **Term setup** checklist first (to-do first), the term's **dates** in order with the next one marked, **At a glance** figures including financial records by status |

Removed from dashboards because their own pages hold them: recent schedule activity (Schedule activity page) and the coordinator's extra-hours updates (Extra-hours requests and financials).

## UI/UX rubric pass (2026-11-27)

The full route matrix, rubric mapping, measured palette and remaining defects are in [uiux-rubric-pass-progress.md](../docs/uiux-rubric-pass-progress.md). Journey changes:

| Before | After |
|---|---|
| Coordinator sidebar: ten flat items; the extra-hours decision queue reachable only from the dashboard | Grouped under Work, Decisions, Records and Setup; **Extra-hours requests** is its own item |
| Advising student sidebar: seven flat items, two pairs sharing an icon | Grouped under Schedule, Payments and Progress, each item with its own icon |
| Graduation plans list: "Choose a student" opened the whole student list | **Start a plan** picks the student in a dialog and opens the editor; Back returns to the plans list |
| Plan and exit-exam records titled "Graduation plan" / "Exit-exam request" | Headings name the student, with **Open student record** |
| Notifications: text only; the list stopped at 100 | Each one has an **Open …** link for the reader's role; **Show older notifications** reaches the whole history |
| Draft validation: issues listed as text | Each course issue opens that course's sessions at its row |
| Missing student: heading "Student" | "Student not found", with how to find the student |


The team decided on 2026-11-04 not to extend override requests, restrict tutorial sessions by tutorial hours, or add deleting academic terms. See the [final report](final-report.md).

- The unsaved-work warning covers links, refresh and closing the tab, but not the browser's Back button or Log out.
- Prerequisites are typed as course codes. A picker would prevent typos, which the API already rejects.
- The back link on a student's page goes to the student list, even when they were opened from a schedule group.
- The group list on a student's Overview shows group numbers only, so groups from different terms with the same number would look alike. The API returns only the term's ID there.
- ~~Secondary text on a hovered table row falls below 4.5:1 contrast.~~ Resolved 2026-11-27 by the new hover tint: 6.7:1 in light, 6.0:1 in dark; a warning badge on a hovered row measures 4.7:1.
- The student list always loads every student. Fine at today's size; large lists would need server pagination.

## Interface review against the UI/UX workshop notes (2026-11-11)

**Extra-hours request page:** one request was split across up to five cards, and a solid red Reject sat after Approve. It is now one surface, with what happens next shown above it, Reject quiet and first, and Withdraw quiet. Every action, confirmation and check is unchanged.

**Calendar sync card:** Disconnect now comes before the main action.

**Weekly calendar:** each session shows its group with its type, as "Lecture L1", "Tutorial T3" or "Lab LB2", instead of a bare number on its own line. Students' own schedules now receive the group number, so they show it too.

## Extra hours and staff dashboards (current, 2026-11-06)

Implemented interfaces and integration owners are in [extra-hours-contract.md](../docs/extra-hours-contract.md); test evidence is in [verification.md](../docs/verification.md).

- Changed 2026-11-25, on user instruction: the collapsed Your work rows became open panels under four key numbers.
- Advisor: override and slot-change decisions, students who need the advisor next, schedule progress, extra hours, and graduation plans to finish. Decision history stays collapsed. Staff use the header bell for notifications.
- Coordinator: one queue for extra hours, slot changes, graduation plans and exit exams, longest wait first; pending work (Req 122, always open, groups collapsed); extra-hours updates; advising progress; students per advisor; recent schedule activity.
- Administrator: term setup checklist, extra hours, key dates, extra-hours records by status, recent schedule activity.
- Students: credit hours, classes today, wallet balance or open swaps, and the next deadline sit above the calendar. Advising students also see which step their schedule is at and who acts next. Their advisor's name and email are in the My advisor card; the separate page and sidebar item were removed on 2026-11-25 and the old address opens My schedule. The Google Calendar card is hidden until an administrator has set it up, because the student can't act on it.
- Known problem, not caused by this change: Approve on an advisor's override request is refused. Since 5e23735 the API needs a replacement session, which this screen doesn't send.
- Requests are embedded in advising-student workspaces for advisor/coordinator/admin. Only coordinator decides; only advisor creates; authorization remains server-side.
- Schedule starts with term selection for advisors/coordinators. Explicit academicTermId links open that term. No automatic latest-term data dump. FormField descriptions and token spacing prevent helper overlap.
- Dashboard rows use pending-first sorting; counts and five visible rows have distinct meanings. No polling/manual refresh; failed loads have retry.
- Shared controls preserve failed-form values, confirmation behavior and single-page headings. Financial reversals are short dialogs; request creation is a dedicated contextual page.
- Light is the default; dark mode returned on 2026-11-12 as an opt-in sidebar switch (see the motion and sidebar section below). Center constrained page roots; retain full-width workspaces.
- Real payment/installment confirmation remains external. Graduation evidence now comes only from Member 10's recent accepted plan for the same student and term; synthetic seed records alone do not satisfy it.

## Mailbox (2026-11-27)

- **Everyone:** the bell → a popup of the latest six → an item opens in **Messages → Inbox** with the list beside it, and is marked read. **Mark as unread** returns to the list. A received message has **Reply**; replies appear under **Sent** and in the sender's inbox, so a conversation can continue. `/notifications` and `/coordinator/messages` addresses redirect.
- **Coordinators, advisors and students** reach Messages from the sidebar (advisors and students since 2026-11-27, on user instruction), and **New message** starts the journey below. Administrators use the bell and can reply; since 2026-12-12 they also have **Messages** in the sidebar for Inbox, Sent, Conversations and Reports, but still no **New message**.

## Writing messages (2026-11-27)

- **Journey:** **Messages** → **New message** → choose who receives it, write the subject and message → confirm, which names how many people → the sent message, with a row per person saying whether the notification and email arrived. Back links return to the list with its search.
- **Choosing people:** coordinators choose a whole group or specific people; advisors choose "All my students" or specific people; students go straight to specific people. A whole group shows "Goes to N people" before sending. The search offers only people the sender may write to (staff: students, advisors and coordinators; a student: other students and their own advisor, who is always listed first as "Your advisor") and keeps a chosen list beside the results; Enter in that search never sends.
- **Recipients** read it in their inbox and by email, and can reply.

## Motion and sidebar (2026-11-12)

- **Sidebar navigation:** the blue highlight slides from the previous page to the clicked one as soon as it is clicked, without waiting for the page to load. It doesn't move on first load, and it fades away on pages with no sidebar link (such as Profile), then reappears in place.
- **Hiding and showing the sidebar (desktop):** the panel slides on a drawer curve while its links fade, and the header icon cross-fades between "hide" and "show". On narrow windows the drawer slides in over a backdrop that fades with it.
- **Dark mode:** a "Dark mode" row above Log out; the whole row is the switch, and the choice is remembered per browser. Light stays the default. The sign-in page uses the shared colors too, so it appears dark after signing out in dark mode, apart from its own brand panel.
- **Feedback:** buttons and sidebar rows press slightly; dialogs grow in and close instantly; success and error messages after an action slide in; opened dashboard cards and the draft editor's sessions panel settle in.
- **Limits:** a browser walkthrough of every page in dark mode hasn't been recorded yet (see verification.md).
# 2026-11-26: Draft session assignment

Selecting a new course no longer requires a separate Save draft click before assigning groups.
Assign sessions first saves changed course selections, then reserves sessions with the returned
version. Failures retain group choices; a completed course save stays saved if reservation fails.
Explicit saving of an incomplete draft remains available. Build and targeted sequencing tests
passed; browser acceptance of the updated journey remains pending.

### Calendar configuration visibility ? 2026-11-26

My schedule always renders the Google Calendar card, including its setup warning when OAuth is unavailable. Previously it silently disappeared for disconnected users without configuration, making Req 116 undiscoverable.

### 2026-11-26 ? Rejected exit-exam history

The student workspace Graduation plan tab now retains previous rejected exit-exam requests with reason, Coordinator note and date. A new submission retains that history. Pending/approved records display their actual response note when available.

## Advisor handover journey (2026-12-07)

Overview, "New handovers" row, handover page (assignment, counted summary, question box, cases by urgency), source record. The row leaves the queue once opened; the assignment notification in the mailbox still opens the handover.

The student record also has a "Handover" button for the current advisor (added 2026-12-08), and the handover's back link returns there.

Open: source records have their own back links and do not return to the handover.

## Swap alerts (Sprint 3, Member 7, 2026-12-10)

**Journey:** a normal student opens **My schedule**. The **Swap requests** card now has a **Swap alerts** part: **Watch groups** opens a dialog listing the same groups See other groups offers (published, exactly the same courses), each with an optional timetable preview. Saving needs no matching request to exist. The row then says what is being watched, until when, with **Edit groups** and **Stop watching** (asks first). When another student opens a swap that fits both ways, the alert in the inbox has **Open swap request**, which opens My schedule at the card with the request first under "From your swap alert": **View schedule** and **Complete this swap** if it can still be completed, or a warning saying it closed (completed, withdrawn, expired) or no longer fits, and why. **Close** removes it.

**Boundaries:** one alert per term, so Watch groups is hidden while one can be edited. A watch whose group or courses changed (for example after a swap or a coordinator reassignment) reads **Needs update** instead of silently never matching. After the deadline it reads Expired and offers no edit. The requester stays anonymous everywhere. The alerted request is not listed twice. Advising students do not see the card.

## Carpool workspace (Sprint 3, Member 8, 2026-12-10)

A new **Carpool** sidebar workspace for normal and advising students, with three tabs that are real routes: **Find a ride** (`/student/carpool`), **My journeys** (`/student/carpool/journeys`) and **Drive** (`/student/carpool/drive`). Find a ride matches other drivers' offers on a chosen day against the student's processed timetable (fitting rides first, each with a plain-language reason) and lets them request a seat or post "I need a ride". My journeys holds the student's seats (withdraw, accept/decline invitations) and their posts. Drive is where they offer a ride, approve or reject seat requests, cancel a ride and invite students who posted. My schedule also gains a **Find a ride** link in its header. Carpool notifications open the tab that holds the record (Drive for driver-facing events, My journeys otherwise).

Open: there is no standalone ride page; a notification about a specific ride opens the relevant tab's list rather than the single record. Editing a posted ride is cancel-and-repost, as in the backend contract.

## Direct conversations: Conversations tab (Sprint 3, Member 3 UI, 2026-12-12)

- **Journey:** **Messages → Conversations** lists the person's two-person conversations, most recently active first. Each row shows the other person, the last message ("You:" when it was theirs) and the date. The tag says "n new" when unread, says why sending is closed (blocked, or the other account is inactive), or otherwise names the other person's role. **All / Unread** live in the address, so a refresh keeps them, and the unread counts come from the server.
- **Starting one:** on this tab the header button becomes **New conversation** for every role, including administrators, who have no **New message**. The dialog searches active people by name or GUC email from two characters, and **Message** opens the conversation. Choosing someone you already talk to opens the existing conversation; the server keeps one per pair. An empty list offers the same button.
- **Reading and replying (2026-12-12):** a row opens `/messages/conversations/:id` under the same tabs. The page shows the other person's name, role and email, then the messages oldest to newest; yours sit on the right and are marked "You". It opens at the newest message and marks the conversation read for you only, with no popup. **Load earlier messages** appears above the first 100 and keeps your place. New messages from the other person appear within about 15 seconds while the page is open; the view follows them only if you were at the end. The box below sends with **Send** or Ctrl+Enter. When either side has blocked the other or the other account is inactive, the box is replaced by a warning that says why, and the history stays. A send refused for that reason reloads the page so the warning appears. **Back to conversations** keeps the list's filter. Someone else's conversation shows "This conversation was not found."
- **Unread and links (2026-12-12, on user decision):** the Conversations tab shows a teal count of conversations with unread messages on every mailbox tab ("Conversations (2 unread)" for screen readers). Reading a conversation also reads its Inbox notifications, so the bell drops at the same time. In the bell popup a direct message opens its conversation; in the Inbox it reads "Direct message", has no Reply (the conversation is where you answer) and offers **Open conversation**. Its text says only who wrote, never the message itself. Counts refresh when a conversation is read or the bell finds something new (it checks every minute).
- **Blocking and reporting (2026-12-12):** the conversation's toolbar has **Block**. It asks first, naming the person; Cancel has the focus, as for other dangerous actions. While blocked it shows **Unblock**, which needs no confirmation. The other person isn't told either way. Each of the other person's messages has a small flag. It opens a dialog that quotes the message and asks why, then shows "Reported" on that message. Reporting again after a refresh closes the dialog with the server's "You already reported this message."
- **Staff Reports tab:** coordinators and administrators see a fourth mailbox tab, **Reports**, with a teal count of reports waiting. Other roles get the "no access" page at `/messages/reports`. The page lists reports oldest first, filtered as Waiting, Reviewed, Dismissed or All (kept in the address). Each shows only the reported message, its sender, who reported it and why, never the rest of the conversation. **Review** opens a dialog with an optional note and **Dismiss** or **Mark reviewed**. Both are final, and if another reviewer decided first, the list just refreshes. Decided reports show who decided, when, and the note.
- **Administrators (2026-12-12):** **Messages** is now in the administrator's sidebar too, last, as for the other roles.

