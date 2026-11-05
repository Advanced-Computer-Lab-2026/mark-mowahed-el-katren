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

Retain React/Vite, CSS tokens and Lucide. Follow design/ui-ux-agreement.md and reuse `client/src/components/ui/` rather than creating new controls or styles. Sidebar destinations and tab titles live in `client/src/components/navigation.js`. Never use `window.alert` or `window.confirm`. Desktop browsers are the target. Preserve required capabilities and backend authorization. Navigation must be reversible without relying solely on browser Back.

The redesign is complete; [design/final-report.md](design/final-report.md) summarizes it. Copy the reference screens listed in design/README.md for new work. The external design skill collection has been removed; do not reinstall it. Do not introduce framework migrations or conflicting aesthetic rules by default.

## Verification and maintenance

There is no automated client test suite: the team chose browser checks for now (Vitest was deferred on 2026-11-03). Run `npm run build` in `client/` and check changed behavior in a browser, using the checklist in design/ui-ux-agreement.md. State what was actually verified and distinguish historical tests from current evidence. Do not claim the entire sprint passes based on old notes.

Keep this guide concise. Historical layouts and superseded implementation diaries remain available through Git history.

### Member 6 branch context

Active feature branch: Feature/Extra-requests-and-financial-management. FRs 72, 83, 85, 87, 90, 96, 97, 100 and 102 have implementations; exact behavior and remaining settlement/graduation dependencies are in [docs/extra-hours-contract.md](docs/extra-hours-contract.md) and the Member 6 section of architecture.md. Do not replace the implemented APIs/models with the older proposed schemas.

User preferences: tests remain local and ignored under server/test/ until explicitly changed. The design folder remains ignored for new untracked resources; main's tracked design instructions stay tracked. Explain changed functions, data flow, tests and integration limits in detail after tasks. All main-integration conflict fixes stay on this feature branch; never change or push main for this work.

The 2026-11-05 integration adopts main's design agreement and shared controls for Member 6. The user's earlier explicit dark-mode instruction is retained as an optional semantic-token override in theme/Theme.css; the main light appearance remains the default. Do not restore the removed external design skills or the obsolete duplicate dialog system.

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
