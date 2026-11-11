# Design foundation

Start here before building or changing a screen. Rules live in one place each, so follow the links rather than copying them.

## Documents

| Document | Use it for |
|---|---|
| [implementation-brief.md](implementation-brief.md) | Start here for a Sprint 2 feature: how to work, the prompt for AI agents, your starting pattern, and mistakes to avoid |
| [ui-ux-agreement.md](ui-ux-agreement.md) | The rules: tokens, page widths, navigation, forms, feedback, status, editing surfaces, CSS ownership and the feature checklist |
| [components.md](components.md) | How to use each shared component, with props and examples |
| [workflow-audit.md](workflow-audit.md) | What was wrong per role, what changed, the audit matrix, and what is still open |
| [final-report.md](final-report.md) | Summary of the redesign and the decisions left for the team |
| [patterns/lists-and-details.md](patterns/lists-and-details.md) | How to build a searchable list and a record page, with files to copy |
| [patterns/forms-and-feedback.md](patterns/forms-and-feedback.md) | How to build a form: validation, saving, leaving and deleting |
| [patterns/schedule-workspace.md](patterns/schedule-workspace.md) | How to build a complex editor with a live week preview |
| [patterns/requests-and-decisions.md](patterns/requests-and-decisions.md) | How to build a request and the screen that decides it |

## Where shared code lives

| Location | Contents |
|---|---|
| `client/src/styles/tokens.css` | Colors, type sizes, spacing, control height and page-width values |
| `client/src/styles/base.css` | Global classes (`.btn`, `.card`, `.badge`, `.alert`, `.form-field`, `.table`) |
| `client/src/styles/motion.css` | All motion: shared curves and durations, press feedback, entrances, sidebar and switch motion, reduced-motion rules (see the Motion rule in the UI/UX agreement) |
| `client/src/components/ui/` | Generic controls with no API calls or business rules |
| `client/src/components/patterns/` | Reusable page patterns (`SectionTabs`, `ListToolbar`, `FormActions`) |
| `client/src/hooks/useListQuery.js` | Search, filter and loading behavior for lists |
| `client/src/hooks/useUnsavedChanges.js` | Warning before unsaved work is lost |
| `client/src/hooks/useLocationNotice.js` | Showing a success message after moving to another page |
| `client/src/hooks/useNavigationFocus.js` | Scroll and focus when the page changes. Used by `Layout` |
| `client/src/components/navigation.js` | Sidebar destinations per role, active-item rules and browser tab titles |
| `client/src/components/Layout.jsx` | App frame: sidebar, top bar and confirmation provider |

## Building a feature

1. Read the [agreement](ui-ux-agreement.md) and the [components guide](components.md).
2. Add the page inside `client/src/pages/` and its route in `client/src/App.jsx` inside the correct `ProtectedRoute`.
3. If it is a new top-level destination, add it to `NAV_BY_ROLE` and `PAGE_TITLES` in `navigation.js`. Name it after the task, never after a requirement or team member.
4. Keep API calls, eligibility and status meanings in the page or domain code, and keep the backend authoritative.
5. Check it in a browser using the checklist in the agreement. There is no automated client test suite; see [verification.md](../docs/verification.md).
6. Update the documents listed under "Keeping documents current" in [CLAUDE.md](../CLAUDE.md).

## Reference screens

| Building | Copy |
|---|---|
| Searchable list or record page | [Lists and details](patterns/lists-and-details.md) |
| Short form inside a record | `GroupAssignmentCard` in `pages/students/StudentOverviewSection.jsx` |
| Form in a dialog | `pages/advisors/AssignAdvisorDialog.jsx` |
| List with an action on each row | `pages/advisors/ManageAdvisorsPage.jsx` |
| Long form on its own page | [Forms and feedback](patterns/forms-and-feedback.md) |
| Editor with a week preview | [Schedule workspace](patterns/schedule-workspace.md) |

## Reviewing shared changes

A change to `tokens.css`, `base.css`, `components/ui/`, `components/patterns/` or `navigation.js` affects every screen, so check at least one affected page for each role that uses it and update [components.md](components.md) in the same commit. A named reviewer for shared UI still needs team agreement.

**Recommended way to manage this:** one shared-UI owner and one backup, who only review the files that affect everyone.

| Change | Review |
|---|---|
| A page or stylesheet in your own feature | Normal pull request review |
| Adding a line to `App.jsx`, `app.js` or `navigation.js` | Normal review. These conflict often but are low risk |
| A new prop or a new shared component that changes nothing existing | The owner, quickly |
| A change to how `tokens.css`, `base.css`, `components/ui/`, `components/patterns/` or a shared hook already behaves | The owner, in its own small pull request, after telling the team |

GitHub can enforce this with a `.github/CODEOWNERS` file listing those paths and the owner's username, plus branch protection requiring code-owner review on `main`.

## Status

Implemented: the app frame, tokens, page-width policy, shared components, replacement of browser popups, the student list and workspace, the shared search behavior, the coordinator dashboard, schedule groups, and the administrator's terms, catalogue, import and offerings.

Also implemented: advisor management and assignment, the student and advisor dashboards, and every remaining page. All screens now use the shared components, and the old `AdminPages.css` and `AdvisorPages.css` are gone. Add a pattern document only once a working reference screen exists.

The external design skill collection removed on 2026-11-03 was never an application dependency. Do not restore it.
