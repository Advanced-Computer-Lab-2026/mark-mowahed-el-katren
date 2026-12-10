# Project guide: GUC academic advising and scheduling

## Read first

- [README.md](README.md): local setup and development utilities.
- [docs/architecture.md](docs/architecture.md): architecture, shared contracts and rationale.
- [docs/team-ownership.md](docs/team-ownership.md): active Sprint 2 assignments for members 1-10, dependency caveats and historical Sprint 1 context.
- [docs/verification.md](docs/verification.md): dated evidence, current source-review notes and unresolved questions.
- [design/README.md](design/README.md): starting point for any screen; links the [UI/UX agreement](design/ui-ux-agreement.md), [component guide](design/components.md), pattern guides and [workflow audit](design/workflow-audit.md).
- [design/implementation-brief.md](design/implementation-brief.md): how to build a Sprint 2 feature, with a reusable prompt and the starting pattern for each member.
- [docs/sprint-2-requirements.md](docs/sprint-2-requirements.md): Sprint 2 requirements by member, generated for reading. [docs/project-requirements.xlsx](docs/project-requirements.xlsx) is the source and wins if they differ. Local root workbook/CSV exports are intentionally ignored.

## Project facts

MERN application for GUC MET (CS/DMET), using React/Vite, React Router, CSS tokens and Lucide. Backend uses Express and Mongoose with ESM. Requirements currently assign 46 features to Sprint 1 and 82 to Sprint 2. The team's deadline is November 20, 2026.

Sprint 2 uses the active member 1-10 allocation in team-ownership.md; do not reuse the historical 1A-5B mapping. Shared screens/components may span several requirement owners. The recorded dependency graph needs semantic review before it is used as a build order.

Current source takes precedence over historical implementation notes. Verify whether work already exists before scaffolding it. Do not equate source presence with tested completion.

## Non-negotiable implementation rules

- No sign-up. Preserve role guards and resource ownership checks.
- One users collection with discriminators; studentType is distinct from role. Use permissionRole for route authorization.
- Deactivate users instead of deleting academic/audit history. Preserve token revocation behavior.
- Change GPA through Student save/create or findOneAndUpdate hooks; other write paths can leave academicStanding stale.
- Keep course credits derived from hour fields and remaining capacity derived from authoritative counts.
- Use embedded offering slot IDs when linking schedules. Preserve shared contracts documented in architecture.md.
- Validate request bodies and IDs. Never trust client-supplied roles, eligibility, counts or permissions.
- Backend relative imports include .js; preserve frontend conventions. Use existing controller/error patterns, async/await, four-space indentation and double quotes.
- Mount new routers in app.js before notFound/errorHandler.
- Never commit .env or expose real credentials. Never run destructive seeds without confirming the database is an authorized development target.
- Preserve unrelated user changes. Do not run ad hoc database repair scripts against shared data.

## Frontend and redesign direction

Retain React/Vite, CSS tokens and Lucide. Follow design/ui-ux-agreement.md and reuse `client/src/components/ui/` rather than creating new controls or styles. Sidebar workspaces, their tabs and tab titles live in `client/src/components/navigation.js` (`WORKSPACES`, `SIDEBAR`; workspaces since 2026-11-27: the sidebar is not one item per requirement). Never use `window.alert` or `window.confirm`. Every action shows a green or red result popup for a few seconds (user rule, 2026-11-25): `axiosClient` does this for every changing request, and new actions get a name in `client/src/api/actionFeedback.js`. Desktop browsers are the target. Preserve required capabilities and backend authorization. Navigation must be reversible without relying solely on browser Back.

The redesign is complete; [design/final-report.md](design/final-report.md) summarizes it. Copy the reference screens listed in design/README.md for new work. The external design skill collection has been removed; do not reinstall it. Do not introduce framework migrations or conflicting aesthetic rules by default.

## Current Member 6 implementation and handoff

FRs 72, 83, 85, 87, 90, 96, 97, 100 and 102 are implemented. Read [extra-hours-contract.md](docs/extra-hours-contract.md) for the current lifecycle, APIs, permissions, shared models and remaining integrations. It supersedes earlier phase proposals; do not rebuild those models. Team ownership and the recorded Member 1 handover remain in team-ownership.md; do not infer teammate acceptance from implementation.

- Frontend feature files live in `client/src/pages/extraHours/`. Requests are embedded in advising-student workspaces. Coordinator decides; administrator reviews and manages financials. Advisor creation is allowed for any active advising student when the advisor is in the advising system; only the submitting advisor may withdraw pending requests.
- Dashboards (changed 2026-11-27, on user request; replaces the 2026-11-25 grid): staff dashboards use `components/patterns/Desk.jsx`: one work queue first, gaps only when they exist, then one line of linked figures. A linked figure opens exactly the records it counts. Each part loads with `hooks/useLoad.js`. The student page `/student` is still "My schedule", with a summary above the calendar. Notifications and messages share one mailbox, `/messages` (changed 2026-11-27, on user instruction): Inbox and Sent tabs, and the header bell opens a short popup of the latest items. Rows use pending-first server ordering.
- Advisor/coordinator Schedule starts with academic-term selection, stored as `academicTermId` in the URL. Explicit term links open directly. Reuse FormField.description for helper spacing; do not apply negative-margin heading notes beneath controls. Constrained page roots are centered through Layout; workspaces remain full width.
- Palette (2026-11-27, on user instruction): navy text and primary buttons, cream page, white working surfaces, teal (`--c-identity`, replaced coral 2026-11-27) only for identity (brand mark, active-page bar, unread count) and never as text or an ordinary button. Related pages are tabs of a workspace (`WorkspaceHeader`); profile, appearance and log out are in the sidebar account menu. Rules and measured contrast: design/ui-ux-agreement.md and docs/uiux-rubric-pass-progress.md.
- Light is the default theme. Dark mode (added 2026-11-12, on user instruction; neutral greys since 2026-11-27) is opt-in from the sidebar's "Dark mode" switch (`components/ThemeSwitch.jsx`) and is only a second set of values in `styles/tokens.css` under `:root[data-theme="dark"]`. Do not restore the old removed theme provider or toggle, and keep every color in tokens so both themes work.
- Motion follows the purposeful-motion rule in design/ui-ux-agreement.md; all of it lives in `styles/motion.css`.
- Req 72 now saves `selectedCourses` through the advising-draft PUT endpoint, not the retired course DELETE route. Mandatory courses and courses with assigned sessions cannot be removed. Inactive/non-advising students, non-draft states, closed deadlines and stale writes are refused.
- Standard allowance comes from FR59; pricing/eligibility are calculated on the server. Approval and settlement choice alone do not activate hours. Payment is implemented by Member 9 (`services/extraHoursPayments.js`, the only payment writer). Installment confirmation (Req 92, Member 8) is `services/extraHoursDeferred.js`, the only deferred writer; do not substitute seeded settlement for production processing.
- Financial reversals require transactions, ownership-marked course additions and matching settlement/ledger data. Refund to wallet once; unpaid cancellation never credits the wallet. Preserve audit and original confirmation dates.
- Local tests stay ignored under `server/test/`; the local `server/src/seed/seed-member6.local.js` stays ignored. New untracked design resources are ignored; existing tracked design agreements remain tracked. Do not create duplicate guides or seed files. README contains the existing evaluation-account test scenario; verification.md contains dated results.
- Keep integration work on the current feature branch; never modify/push main for this work. Preserve unrelated changes. Explain code changes, verification and integration limits after tasks.

The 2026-11-06 regression exam passed 64 backend, 16 replica and 27 browser/workflow reported tests (overlapping runs, not unique totals). These are dated evidence, not a promise that future changes pass. Existing ignored test suites were updated to the merged contracts.

## Verification commands and evidence

There is no committed client unit-test suite (local ignored Chrome regression checks exist): the team chose browser checks for now (Vitest was deferred on 2026-11-03). Run `npm run build` in `client/` and check changed behavior in a browser, using the checklist in design/ui-ux-agreement.md. State what was actually verified and distinguish historical tests from current evidence. Do not claim the entire sprint passes based on old notes.

Keep this guide concise. Historical layouts and superseded implementation diaries remain available through Git history.

### Keeping documents current

Every important change updates its document in the same commit. Update links when moving documents.

| Change | Document |
|---|---|
| Model, API, route or integration contract | docs/architecture.md |
| UI rule, token, layout or interaction decision | design/ui-ux-agreement.md |
| Shared component added or its props changed | design/components.md |
| Journey or navigation changed, or a workflow problem found | design/workflow-audit.md |
| Setup, commands or environment | README.md |
| Dated test evidence, defects found, or limits of testing | docs/verification.md |
| Team assignments | docs/team-ownership.md |
