# UI/UX redesign: final report

Written 2026-11-04, at the end of the redesign on `feat/ui-ux-redesign`. This is a summary of that work, not a living rulebook: current rules are in the [agreement](ui-ux-agreement.md), and test evidence is in [verification.md](../docs/verification.md).

## What every teammate should read

Read these in order:

1. [CLAUDE.md](../CLAUDE.md): project rules, and which document to update for each kind of change.
2. [README.md](../README.md): local setup, including MongoDB and transactions.
3. [design/README.md](README.md): where shared code lives and which screen to copy.
4. [ui-ux-agreement.md](ui-ux-agreement.md): the rules and the feature checklist.
5. [implementation-brief.md](implementation-brief.md): the prompt for AI agents, your starting pattern, and mistakes to avoid.
6. The pattern for your feature, then [components.md](components.md) as a reference while building.

## Functionality

**Functionality was preserved through the redesign,** and the checks are listed below. **This doesn't confirm that every Sprint 1 requirement is complete:** no requirement-by-requirement check was done, and several behaviors depend on data that doesn't exist yet.

## Subtle inconsistencies found and fixed

| Area | Before | Now |
|---|---|---|
| Names | "Templates" and "groups" for one thing, and three product names | One name each |
| Headings | Eyebrows, restated titles, and page titles repeated in the top bar | One `<h1>` per page, set through `PageHeader`, which also names the browser tab |
| Term labels | "2026/2027 — Winter", "2026/2027 · Winter" | "Winter 2026/2027" |
| Messages | Each page had its own alerts and loading text | Shared `Alert`, `LoadingState`, `EmptyState` and `ErrorState` |
| Refresh | Refresh buttons standing in for current data | Removed. Pages load fresh and update from what was saved |
| Popups | `window.confirm` and `window.alert` | `useConfirm`, and messages on the page |
| Status badges | Neutral badges invisible, wrapped text | One shape, readable, with text as well as color. Words still differ where the meaning does: a group is a draft, an offering is unpublished |
| API messages | `entries[1]`, `slots[1]`, database IDs | Plain words that name the course or session |
| Links | Links in sentences marked only by color | Underlined |
| Controls | Different heights and borders | One control height and focus style |

## Search standardization

Every searchable list now behaves the same way, through `useListQuery` and `ListToolbar`: students, schedule groups, course catalogue, course offerings, manage advisors and assign advisors.

Text applies about 300ms after typing stops. Selects apply immediately. Enter applies at once with no duplicate request. There is no Apply button. Clear all resets everything. The query is in the address, so links, refresh and Back restore it. A slower old response can't replace newer results. "None exist yet" and "None match these filters" are different messages.

Academic terms has no search, because a university only adds a few terms a year. Notifications has an All/Unread filter in the address.

## Page widths

| Type | Width | Used by |
|---|---|---|
| List or workspace | Full content width | Lists, schedules, student records, and schedule-group and offering pages |
| Reading | `--page-width-reading` (960px) | Course records and editors, term editor, CSV import, profile, notifications, preferences, coordinator dashboard |
| Short form | `--page-width-form` (640px) | My advisor |

Constrained pages stay left-aligned, so headings line up from page to page.

## Editing surfaces

Every side-panel editor was reviewed, and none needed its neighboring list while editing, so all were removed.

| Edit | Surface | Why |
|---|---|---|
| Course, term, offering, schedule group | Own page, with save controls kept in view | Long forms that deserve a link and full width |
| Assign an advisor, add or remove by email, override request | Dialog | Short and self-contained |
| Moving a student's group | Short form on their record | One value, in context |
| Publish, unpublish, approve, mark read | One action | Routine. Only consequential ones confirm |

## Schedule-group improvements

**Before:** one page held the list, an always-open form and the details, which appeared below the form, off screen. There was no week view. Clashes, duplicates and locked groups appeared only as errors after saving.

**Two real bugs fixed:** the term filter could show Spring while listing Winter groups, and "No major" could never be saved, so early-semester groups couldn't be created.

**Now:**
- A searchable list, then a read-only page showing the week, courses, seats and students, then a separate editor.
- **Add all** adds every course open to the group and fills in the matching sessions.
- The week updates while you edit, and clashes are named immediately.
- Only eligible courses are offered. Changing the major removes only courses that no longer qualify, and says which.
- Two clear buttons: **Save as draft** and **Save and publish**.
- A group with students explains why it's locked and lists them. Drafts with no students can be deleted.

## Simplified journeys

| Journey | Before | Now |
|---|---|---|
| Look up a student | Up to four separate searches, one per kind of information | Search once, then tabs on one record |
| Return to a list | Filters and place lost | Filters and scroll position restored |
| Assign a normal student | A form on the coordinator's home page | On their record, offering only matching groups |
| Find waiting work | Hunt through pages | Dashboard counts open exactly those records |
| Assign an advisor | Side panel on a separate page | From the list or the student's record |
| Remove an advisor | Type their email first | From the row. The required email flow stays in a dialog |
| Build a schedule group | Add rows, pick sessions, save, read the error | Add all, see the week, fix clashes, publish |
| Add an offering | Pick from every course, then learn it's the wrong season | Only courses the term can still take |
| A student with no schedule | A week of "Free" and buttons that fail | An explanation of who acts next |
| Decide a request | Below notifications and stat cards | Waiting requests first, with everything needed on the row |

## Other bugs fixed

- The downloadable CSV template could never be imported.
- Term date mistakes returned a server error instead of a message.
- "All majors" on an offering's group actually meant "no major".
- A decided request could be reversed through the API.
- A course could be deleted while offerings still used it.
- "+ Request" could never succeed for a normal student.
- The profile claimed "Verified by GUC", with nothing behind it.

## Backend changes

All are additions or message wording, with no breaking change. They are recorded in [architecture.md](../docs/architecture.md).

- `GET /schedule-groups` and `/:id` add student counts and names. `DELETE /schedule-groups/:id` removes empty drafts.
- `GET /advisors` adds student counts.
- `DELETE /courses/:id` refuses while an offering uses the course.
- `PUT /overrides/:id/resolve` refuses a second decision.
- Term date-order mistakes return 400. Several messages were rewritten in plain words.
- `npm run db:init` starts a local replica set. Local MongoDB is now the recommended setup: reads took about 2ms against about 300ms for Atlas on one machine.

## Browser verification

All on Edge, with evidence in [verification.md](../docs/verification.md).

| Check | Result |
|---|---|
| Accessibility rules (axe, WCAG A and AA) on 42 pages | Clean after fixes |
| Slow and blocked API on 26 screens | All show loading, explain failure, retry and recover |
| Keyboard-only journeys for coordinator, advisor and student, with scroll, long-name and repeat axe checks | 29 of 29 |
| 42 pages at 1280 and 1920 wide | One heading, no sideways scrolling, no broken text |
| Internal links | 152 checked, none dead |
| Zoom at 125%, 150% and 200% | Clean after one fix, using proportionally narrower windows |
| Fresh `seed:evaluation` database, full journey across roles | 13 of 13 |

**Not tested:**
- A screen reader.
- Browser zoom through the browser's own control.
- The Print window itself.
- A completed real password reset, and real wallet transactions.
- An advising student with a real schedule, which needs the Sprint 2 builder.

The team has no automated client test suite, by decision. These checks were run by scripts outside the repository, so **they won't protect against future regressions** unless the team adds tests.

## Unresolved items

**Decisions for the team:**

1. **Do override requests stay?** They aren't in the requirements workbook, and Sprint 2's slot-change requests may replace them. If they stay:
   - Add a response note, so a rejected student is told why.
   - Move pending requests to the new advisor on reassignment. From reading the code, they stay with the old advisor, which looks like it conflicts with the requirement that reassignment preserves requests.
   - Notify the advisor of new requests, because today this only writes a server log line.
   - Reject identical repeat requests, and validate the course and type before saving.
2. **May a course with 0 tutorial hours have a tutorial session?** The API allows it. This is an academic rule for the team to decide.
3. **Who reviews shared UI changes?** [team-ownership.md](../docs/team-ownership.md) records this as unassigned, and shared files affect everyone.
4. **Should academic terms be deletable?** A mistaken term currently stays in the list.

**Smaller known limits** are listed under "Open problems" in the [workflow audit](workflow-audit.md). Examples: typing prerequisites as codes rather than picking them, lists loading every record with no paging, and unsaved-work warnings not covering the browser's Back button or Log out.
