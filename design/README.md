# Project design foundation

This folder is reserved for the application's shared UI/UX agreement and workflow patterns. The redesign has not yet been implemented; this README is the starting point, not a completed design system.

## Repository cleanup

The external skill packages, datasets, scripts and their lockfile were removed on 2026-11-03. They were not application dependencies or an approved team design system. Their previous versions remain in Git history. Do not restore them as a prerequisite for the redesign.

## Next implementation step

Create these documents alongside actual shared components and reference screens:

- `ui-ux-agreement.md`: tokens, layout, navigation, forms, feedback, accessibility, responsive behavior and review rules.
- `patterns/lists-and-details.md`: search, filters, selection, contextual actions and return navigation.
- `patterns/forms-and-feedback.md`: validation, loading, empty/error/success states and confirmations.
- `patterns/requests-and-decisions.md`: request review, decisions, blockers and history.
- `patterns/schedule-workspace.md`: related student information, courses, slots, credit totals and validation.

These files are planned deliverables, not existing documentation. Add them as the corresponding decisions and reference implementations are established. Shared React controls belong in `client/src/components/ui/`; reusable page patterns belong in `client/src/components/patterns/`.

Retain React/Vite, CSS tokens and Lucide. Audit each role's workflows, consolidate redundant journeys, and preserve requirements and role permissions. Shared screens may serve several Sprint 2 members; do not organize navigation by developer assignment.

Start with the [project guide](../CLAUDE.md), [architecture](../docs/architecture.md), [active team ownership](../docs/team-ownership.md), and requirements. Implement a searchable directory and an editing form as initial reference screens. Future developers should reuse the approved components and patterns rather than generate independent aesthetics.
