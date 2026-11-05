# Schedule workspace

**Status: implemented for schedule groups.** Copy these files when building a screen where someone assembles a weekly schedule, such as the advisor's advising-schedule builder in Sprint 2.

| Need | Copy from |
|---|---|
| Complex editor on its own page | [ScheduleGroupEditorPage.jsx](../../client/src/pages/scheduleGroups/ScheduleGroupEditorPage.jsx) |
| Read-only record with a week view | [ScheduleGroupDetailPage.jsx](../../client/src/pages/scheduleGroups/ScheduleGroupDetailPage.jsx) |
| Turning entries into calendar sessions, marking clashes | [scheduleGroupsShared.js](../../client/src/pages/scheduleGroups/scheduleGroupsShared.js) |
| Warning before unsaved work is lost | [useUnsavedChanges.js](../../client/src/hooks/useUnsavedChanges.js) |

## The journey

List → read-only record → editor → back to the record with a success message. Viewing is the default, so nobody opens an edit form just to read.

## Rules

- **Show the result while building.** `GucCalendar` updates with every choice, and a clash is named and marked on the week as soon as it exists.
- **The preview is not the authority.** `markClashes` gives early feedback only. The API repeats every check on save, and its messages are shown as they come.
- **Do the obvious work.** Choosing a course fills in the session matching the group number, or the only one offered. Nothing ambiguous is guessed, and every choice stays visible and changeable.
- **Only offer what is allowed.** Courses are filtered to the term, major and semester. If none exist, say so and say who can fix it.
- **Remove as little as possible.** Changing the major or semester removes only courses that no longer qualify, and the confirmation names them.
- **Explain a locked record before the attempt.** A group with students shows why it can't change and links to those students, instead of offering a form that fails on save.
- **Publishing is a choice of button,** not a status dropdown: "Save as draft" and "Save and publish".
- **Enter doesn't save** when a record can't be deleted afterwards.
- **Save controls stay in view** in a sticky bar, with save errors next to them. Field errors appear on the field and receive focus.

## Layout

Side by side at 1680px wide and above, so the week stays visible while choosing sessions. Stacked below that, with clash warnings placed above the course table, where they stay visible.

## Known limits

`useUnsavedChanges` covers links, refresh and closing the tab. It doesn't cover the browser's Back button or Log out, because the app uses `BrowserRouter`, which has no navigation blocker.
