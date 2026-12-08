# Advisor handover

After assignment, the incoming advisor can open the assignment notification to view the student's outstanding cases. Older notifications without a student reference retain their original destination.

## Integration contract for Member 5

Use GET `/api/students/:id/advisor-handover` with the advisor's bearer token and the student's MongoDB ID. An in-process MCP tool can call `getAdvisorHandover({ studentId, viewer })` from `server/src/services/advisorHandover.js`. Supply the authenticated user document from the trusted session on each invocation. The model may supply the student ID. It must never supply viewer identity, role or permission flags.

The response contains student identity, current and previous advisor, assignment date and an items array. Each item includes kind, recordId, termId (when applicable), status, summary, nextActions, deadline, deadlineLabel and a nullable source link. Pending slot changes and submitted graduation plans follow the student into the handover. When their detail page is restricted to the original advisor, source is null and the case is shown as a summary. Private graduation drafts are visible only to their author while assigned. Extra-hours items include amount, currency and submitting advisor. Schedules include the existing validator's blocking issues and the term advising deadline. A missing deadline is null. An empty items array means the advisor can access the handover and there are no outstanding visible cases.

Each read checks current assignment. Unauthorized roles receive 403, invalid IDs receive 400 and an inaccessible student returns 404. Missing authentication returns 401. A second reassignment revokes the previous advisor's handover access. Role descriptions in nextActions identify who acts in the workflow; the respective action endpoint enforces permission and validates state again.

## Demonstration

In the evaluation database, choose Maya's pending extra-hours request before a coordinator decision. Reassign Maya to Omar as Mina, then open Omar's assignment notification. Ahmed remains the submitting advisor with the pending withdrawal action. After approval, refresh to see Maya's settlement choice. Reassign Maya again and reopen Omar's old link to verify access is denied.
