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

No address was removed. Old ones redirect.

## Student workspace (Reqs 6-9, 10, 14-15 links, 30-31, 50-58)

**Before:** finding a student's schedule, history and preferences meant up to four separate searches, and back links lost the student.

**After:** search once, open the student, and switch sections. Back to students restores the search and filters.

**Kept:** every filter for both roles, the transcript PDF, account activation (administrators only), assignment history, and advisor scope through the advising API.

## Advising drafts (Reqs 62, 70, 74, 75), 2026-11-05

**Journey:** an advisor in the advising system, or a coordinator, opens an advising student's record. From the **Schedule** tab they choose **Create draft schedule** and pick the term in a dialog. Only terms still open for advising, and with no schedule yet for that student, are offered. The draft editor then opens on its own page. It shows the student's preferences, the chosen courses (each with its sessions and remaining seats on request), and the other eligible courses with **Add**. **Save draft** returns to the Schedule tab with "Draft saved.", where the chosen courses and **Edit draft** wait for next time.

**Decisions:**
- Any advisor in the advising system can work on any advising student's draft (Reqs 50, 53, 62). Administrators read only, and are refused at the editor address.
- The reason a draft is locked is shown before anyone starts: the advising deadline, or the schedule no longer being a draft. The same goes for why no draft can be started: every term is closed, every open term already has a schedule, or the account is deactivated.
- A draft without assigned sessions says "No sessions assigned yet" instead of showing a week of "Free".
- When two people edit at once, the second save is refused and offers **Reload draft**.
- Other terms' schedules are linked from the Schedule tab, so a second draft is never out of reach.

**Validation (Req 79, 2026-11-06):** the Schedule tab and the editor's side column list every issue in the saved draft. Issues are grouped in the order a person would fix them (offerings, mandatory courses, prerequisites, credit hours, sessions, clashes, capacity, then information), and each is labelled Blocking or Information in text. With unsaved changes, the editor says the list is for the saved draft. A draft with no issues says so. A failed check has its own Try again and doesn't block the page. Administrators, who read schedules only, don't see validation.

**Limits:** sessions are assigned by Member 3's Reqs 76 and 77, which don't exist yet, so the editor shows sessions but can't assign them. The week view doesn't mark a clash yet; validation names it.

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
| My advisor | Advising student | Shows | Recovers | Real | Not applicable | Sidebar | Refused |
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

## Open problems

The team decided on 2026-11-04 not to extend override requests, restrict tutorial sessions by tutorial hours, or add deleting academic terms. See the [final report](final-report.md).

- The unsaved-work warning covers links, refresh and closing the tab, but not the browser's Back button or Log out.
- Prerequisites are typed as course codes. A picker would prevent typos, which the API already rejects.
- The back link on a student's page goes to the student list, even when they were opened from a schedule group.
- The group list on a student's Overview shows group numbers only, so groups from different terms with the same number would look alike. The API returns only the term's ID there.
- Secondary text on a hovered table row falls below 4.5:1 contrast. The hover colour is in the shared `base.css`, so it affects every table.
- The student list always loads every student. Fine at today's size; large lists would need server pagination.

## Extra hours (Reqs 72, 83, 85, 87, 90, 96, 97, 100, 102), 2026-11-06

Built by Member 6 and taken over by Member 1 on 2026-11-06. History is in Git and [extra-hours-contract.md](../docs/extra-hours-contract.md).

**Journey:**
1. An advisor in the advising system opens an advising student's record and chooses **Request extra hours** on the Schedule tab, or **New request** on the Extra hours tab.
2. The request form has its own page. It shows the allowance and the draft's hours, offers only courses that may be requested, and is explained in advance when no request is possible (probation, an unresolved request, no draft).
3. A server-calculated preview shows the price, and **Submit request** sends it.
4. The coordinator sees the pending count on the dashboard and opens the requests page, which lists waiting requests first. On the record, approving needs a response note and doesn't ask again. Rejecting asks first.
5. The student sees a notice on their dashboard, then chooses Pay Now or the next university installment on the record. The choice is confirmed and can't be switched.
6. Coordinators and administrators find payments and deferred charges under **Extra-hours financials**, filter them by date, option and status, and refund or cancel one in a dialog that names the action and requires a reason.

**Decisions:**
- Removing a course from a draft (Req 72) happens in the draft editor. A mandatory course can't be removed.
- There is no refresh button or polling. Pages load fresh and update from what was saved.
- Dates use the app's shared format. Status filters use the same labels as the badges.
- This feature branch retains the user-requested optional dark theme.

**Limits:** paying (Req 91) and confirming the installment (Req 92) are Members 9 and 8's and not built, so no request becomes paid or deferred yet, and financial records exist only in tests. Requests above three extra hours wait for a graduation assessment from Member 10.

### Advisor extra hours inside the student record (2026-11-05)

The advisor sidebar now leads to Students, with Extra hours as a section of each assigned student record. The section lists only that student's requests, provides New request, and keeps creation and details under /advisor/students/:studentId/extra-hours. The workspace retains its single student heading and tabs. The form fixes the student from the record; backend eligibility still decides whether a draft can receive extra hours. Request status and pagination use ehStatus/ehPage to avoid colliding with student-list filters. Old advisor extra-hours links redirect to the student workspace (or Students when no student is supplied). Coordinator and financial navigation are outside this change.


### Coordinator dashboard and advisor updates (2026-11-05)

Removed the coordinator request sidebar entry. Pending requests are now summarized first on the dashboard, with real counts, five review links at most, a link to the full pending queue and request history. Detailed decisions retain their existing record pages so the full quote/reason is available. Financials remains a separate ledger destination, also reachable from the dashboard; recent request/settlement changes include reversal statuses. Advisor recent updates link into assigned student records, after existing advisor decisions. Summaries load on mount and offer Try again on failure; the incoming design removes polling and manual refresh.


### Correction: compact dashboard work rows (2026-11-05)

The standalone expanded extra-hours dashboard card is superseded. Coordinator extra hours is a collapsed-by-default disclosure row inside the existing Your work list. Advisor extra hours uses the same disclosure in a Your work section. The row shows an icon, descriptive label, pending count and expansion chevron; the table, empty/loading/error messages, retry control and links appear only when expanded. Native details/summary supports keyboard expansion. Counts load when the dashboard opens. Existing coordinator rows keep their original navigation behavior.


### Administrator and advising-student audit (2026-11-05)

Financials retains the shared ListToolbar/useListQuery ledger pattern with a focused reversal Dialog. The reversal now identifies student ID, term, original reference and confirmation date before authorization; status options reuse readable domain labels. Student extra hours retains SectionTabs for requests/history, the shared settlement confirmation and read-only history dialog. Financial history returns to Wallet, and related-request links preserve the history pagination context. Full staff financial-record detail navigation is FR101 (another member), not silently implemented here. No new always-open form or dashboard card was introduced.


### 2026-11-06: staff student extra-hours review and administrator home

Coordinator and administrator advising-student records now expose Extra hours alongside the existing sections. Coordinators can review/decide; administrators read the same request and open financial records filtered by the human student ID. Normal-student records do not show this tab. Administrator /admin is now the default home with a sidebar Dashboard and compact Your work disclosure, plus financial/student record links. No approval permission was added to administrators. Existing advisor behavior remains.
