# Project guide: GUC academic advising and scheduling

## Read first

- [README.md](README.md): local setup and development utilities.
- [docs/architecture.md](docs/architecture.md): architecture, shared contracts and rationale.
- [docs/team-ownership.md](docs/team-ownership.md): active Sprint 2 assignments for members 1-10, dependency caveats and historical Sprint 1 context.
- [docs/verification.md](docs/verification.md): dated evidence, current source-review notes and unresolved questions.
- [design/README.md](design/README.md): starting point and planned deliverables for the project-specific design foundation.
- [docs/project-requirements.xlsx](docs/project-requirements.xlsx): tracked requirements. Local root workbook/CSV exports are intentionally ignored.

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

Retain React/Vite, existing CSS-token foundations and Lucide. Improve workflow and information architecture alongside visual consistency. Preserve required capabilities and backend authorization. Navigation must be reversible without relying solely on browser Back.

The design agreement, shared UI components and reference screens are upcoming work. The external design skill collection has been removed; do not reinstall it as a prerequisite. Build project-specific patterns from the requirements and existing application. Do not introduce framework migrations or conflicting aesthetic rules by default.

## Verification and maintenance

Run relevant available checks for changed behavior. State what was actually verified and distinguish historical tests from current evidence. Do not claim the entire sprint passes based on old notes.

Keep this guide concise. Put contract changes in architecture.md, ownership changes in team-ownership.md, and dated test evidence in verification.md. Update links when moving documents. Historical layouts and superseded implementation diaries remain available through Git history.
