# Workflow audit

A concise record of friction found per role, what changed, and what is still open. Dated test evidence is in [verification.md](../docs/verification.md).

## Findings by role (browser and source review, 2026-11-03)

| Role | Main tasks | Friction found | Status |
|---|---|---|---|
| All | Move around, recover from wrong addresses | Three product names; duplicate titles; silent redirects to profile or home | Fixed |
| Normal student | See schedule, request override | Side panel cut off; cyan "Free" week looks like a real timetable; popups for errors; dead pages `/student/courses` and `/student/overrides` | Cut-off, popups and dead pages fixed. Empty-week state open |
| Advising student | Schedule, preferences, history, wallet, advisor | Same schedule page issues | As above |
| Advisor | Review overrides, review students | Search repeated across 4 pages; back links lose the student; override cards showed "Unknown Student"; generic error text | Name and error text fixed. Repeated search open |
| Coordinator | Advisors, groups, students | Search repeated across 4 pages; home page labelled "(Dev)" and "(Req 30)"; two sidebar items for one area | Labels and tabs fixed. Repeated search and real dashboard open |
| Administrator | Catalogue, terms, offerings, students | Search repeated; import listed separately from the catalogue | Import fixed. Repeated search and side-panel editors open |

## Navigation changes

| Before | After | Capability kept through |
|---|---|---|
| Coordinator: Manage advisors, Assign advisors | Advisors, with two tabs | Same routes |
| Admin: Import courses | Removed from the sidebar | "Import CSV" in the catalogue |
| Staff: Student preferences, schedules, academic history | Removed from the sidebar, highlighted under Students | Temporary buttons on the student page; old addresses still work |
| Notifications in the sidebar | Bell in the top bar with unread count | Same route |
| My profile in the sidebar | Account link at the bottom of the sidebar | Same route |
| `/student/courses`, `/student/overrides` (text only) | Redirect to `/student` | Overrides are requested from the schedule page |

No route was removed.

## Planned journey changes

**Student workspace.** Replace repeated searches with one list leading to one student page with Overview, Schedule, Academic history and Preferences. Advisors stay under `/advisor/students` and coordinators and administrators under `/staff/students`, each on their existing API. Old `/staff/student-*` and `/staff/academic-history` addresses redirect. Group assignment for normal students moves here. Relevant requirements include 6-9, 31, 50-58.

**Search.** Standardize on the rules in the [agreement](ui-ux-agreement.md). The directory currently needs an Apply button and sends two requests; the advisor list searches as you type; the three older pages submit only on Enter.

**Editing surfaces.** Review the side-panel editors in the catalogue, terms and offerings.

**Schedule groups.** A full workflow review of `/coordinator/schedule-groups`.

**Dashboards.** Give the coordinator a real summary using real counts only.

## Open problems

- A student with no schedule sees a full week of "Free" and a "View Swap Options" button.
- The staff schedule page's "no schedule" check is case-sensitive and misses the API's wording, so the message appears above the student's name.
- The student dashboard still uses `fetch`, and some shared styles are still in page files.
- "+ Request" stays available to students with no advisor or no courses, and only explains the problem after they submit.
- Rejecting an override has no confirmation step, and neither does approving one. Decide whether these need one when requests are reviewed.
- The API accepted a tutorial slot for a course with 0 tutorial hours (CPS 402). Whether that should be allowed needs a team decision; nothing was changed.
- `/health` is a public page with developer wording ("Sprint 1 scaffold").
