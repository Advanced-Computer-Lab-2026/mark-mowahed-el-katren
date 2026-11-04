# Requests and decisions

**Status: implemented for override requests.** Copy these files for the Sprint 2 slot-change, mandatory-course removal, extra-hours and exit-exam requests. Overrides themselves aren't a requirement, so they aren't being extended.

| Need | Copy from |
|---|---|
| The person deciding | [AdvisorDashboard.jsx](../../client/src/pages/AdvisorDashboard.jsx) |
| The person asking | The override section of [StudentDashboard.jsx](../../client/src/pages/StudentDashboard.jsx) |

## The person asking

- **Only offer a request they can complete.** If something is missing, explain it before they type, and say who acts next. A student with no advisor sees "You can send requests once a coordinator assigns you an advisor" instead of an error after submitting.
- Hide the request entirely if it can never apply to them. Normal students have no advisor to send an override to.
- Status labels say who is acting: "Waiting for your advisor", not "pending".
- A failed send stays in the dialog and keeps what they typed.

## The person deciding

- **Put decisions first.** Waiting requests come before anything else on the page, with a count.
- Show everything needed to decide on the row: who, which course, what type, why and when. Link the student to their record for more.
- Approving is the routine action, so it doesn't ask. Rejecting asks first through `useConfirm`, naming the course and student and stating the consequence.
- Decided requests move to their own list right away, with a message saying what was done.
- Disable other decisions while one saves.

## Rules for the API

- A decision is final. Refuse a second one with 409, so a stale tab can't reverse it. The page shows that message and reloads the list.
- Check on the server that this person may decide this request. Showing or hiding buttons is only a courtesy.

## Empty states

Say what the state means and who acts next, not just that nothing exists. Don't show a screen that looks like real data: a student with no schedule sees an explanation, not a week of "Free". Treat a 404 for "nothing yet" as a normal state, not a failure.

## Response notes

Overrides have no response note, but several Sprint 2 requests require one. Check your requirement, and add the note in the same place in the decision and in the requester's view, rather than designing each request differently.
