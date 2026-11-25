# Proposed fixes

## Remove the manual save prerequisite for assigning course groups

**Status:** Proposed; not implemented.

**Current behavior:** After selecting a course in an advising draft, the user must click **Save draft** before assigning its lecture, tutorial or lab groups. Course selection initially exists only in the browser, while session assignment immediately persists the assignment and reserves seats. The backend therefore requires the course to be in the saved draft.

**Requirement clarification:** Req 74 requires saving incomplete drafts, and Reqs 76–78 require safe session assignment and atomic capacity updates. They do not explicitly require a separate manual save before assigning groups. That extra step is an implementation constraint.

**Proposed change:** Automatically save pending course selections when the user proceeds to assign groups, then assign the sessions using the saved draft's latest version. Clearly report a failed save and retain the user's selections so they can retry.

**Acceptance criteria:**

- A newly selected course can have lecture, tutorial and lab groups assigned without first clicking Save draft.
- Session assignment proceeds only after the course selection is successfully persisted, using the returned current draft version.
- Failed or stale saves prevent session assignment and seat reservation, preserve entered choices, and show an actionable error.
- Existing role, student eligibility, mandatory-course, deadline and draft-status checks remain enforced on the server.
- Slot changes retain atomic capacity updates and clash protection; repeated clicks cannot duplicate assignments or consume seats twice.
- Users can still explicitly save incomplete drafts without assigning sessions, as required by Req 74.
