# Forms and feedback

**Status: implemented.** Copy these working files when building a form.

| Need | Copy from |
|---|---|
| A long form on its own page | [CourseEditorPage.jsx](../../client/src/pages/admin/CourseEditorPage.jsx) |
| Dates in labelled pairs | [TermEditorPage.jsx](../../client/src/pages/admin/TermEditorPage.jsx) |
| Repeating rows in a table | [OfferingEditorPage.jsx](../../client/src/pages/admin/OfferingEditorPage.jsx) |
| A read-only record with actions | [CourseDetailPage.jsx](../../client/src/pages/admin/CourseDetailPage.jsx) |
| A file upload with row errors | [CourseCsvImportPage.jsx](../../client/src/pages/admin/CourseCsvImportPage.jsx) |

## The journey

List → read-only record → editor → back to the record with a success message. Skip the record page only when the list already shows everything, as academic terms do.

| Address | Screen |
|---|---|
| `/things` | List |
| `/things/new` | Editor, empty. Prefill it from the list's filters where that helps |
| `/things/:id` | Record, with its actions |
| `/things/:id/edit` | Editor, filled |

## Validation

- Use `noValidate` on the form, and validate in one `validate(form)` function that returns errors by field. Browser popups can't be styled or tested, and they miss rules such as "at least one weekly hour".
- Show errors only after the first save attempt, then update them live as fields change.
- On a failed attempt, focus the first `[aria-invalid="true"]` control and put a summary in `FormActions`.
- Mirror only simple checks: required fields, formats, ranges. Academic rules stay on the API.
- When the API refuses, keep everything entered and show its message. If the message is clearly about one field (a duplicate code, an unknown prerequisite), show it on that field too.
- API messages reach users, so write them in plain words. They must never contain field paths such as `slots[1]` or database IDs.

## Reduce the work

- Only offer valid choices. Courses on the new offering form are filtered to the term's season, and courses the term already has are left out. The API still checks.
- Hide a field that doesn't apply, rather than leaving it disabled. "DMET semester" disappears for a CS-only course.
- Start new rows from the row before. Show derived values live, such as credit hours.
- Require an explicit choice where a default could silently be wrong, such as the semester.

## Saving and leaving

- Put the buttons in `FormActions`, which stays in view with the save error beside them.
- `Button loading` prevents double submission.
- Call `useUnsavedChanges(hasChanges && !saving)`, comparing the form with a saved copy.
- The green or red popup appears by itself. Name the action in `api/actionFeedback.js`.
- After saving, navigate with `{ state: { notice } }`, and show it on the next page with `useLocationNotice`. A refresh won't show it again.
- If a record can't be deleted afterwards, make sure Enter can't create it by accident. See the schedule-group editor.

## Destructive actions

- Use `useConfirm`. Name the record and the consequence.
- Don't offer an action the record can't take, and say why near the top: an offering with assigned students has no Delete, and an alert explains it.
- After deleting, return to the list with a message, keeping the list's filters.
