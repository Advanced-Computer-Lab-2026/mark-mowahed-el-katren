# UI/UX agreement

These are the rules for every screen, and each section says how far it is implemented. Desktop browsers are the target: check 1280x720, 1440x900 and 1920x1080. Dedicated phone or tablet layouts are out of scope.

## Visual tokens (Implemented)

Use values from `client/src/styles/tokens.css`. Do not add hex colors or new font sizes to page files.

- **Theme:** the main light theme remains the default. On the Member 6 integration branch, the user's explicit dark-mode direction is preserved through optional semantic-token overrides in theme/Theme.css and the existing theme control. Page layouts, shared controls and main's light tokens remain the same. Do not add page-specific dark colors.
- **One accent:** `--accent` marks primary actions, links and the active page.
- **Text:** `--text-primary`, `--text-secondary`, `--text-muted`. All pass 4.5:1 on white and on `--bg-surface`.
- **Status:** `--success`, `--warning`, `--danger`, each with a `-soft` background. Never use status color as the only signal; pair it with text or an icon.
- **Sizes:** `--control-height` (36px) for buttons, inputs and icon controls; `--page-gutter` for page padding; `--space-*` for gaps.
- **Motion:** color and focus transitions only. No entrance animation or hover movement. A loading spinner is the only movement allowed.

## Page structure and width (Implemented)

Pages own their single `<h1>`. The top bar holds only app-level controls, so it never repeats the title.

| Page type | Width | Examples |
|---|---|---|
| List or workspace | Full content width | Students, course offerings, schedules |
| Reading content | `max-width: var(--page-width-reading)` | Notifications, profile, preferences |
| Short focused form | `max-width: var(--page-width-form)` | Assign student to group |

Constrained pages are horizontally centered within the available content area through the shared Layout rule (user-requested correction, 2026-11-06). Lists and workspaces retain full width; text remains left-aligned. Never add a page-specific `max-width` or centering override to a page root. Use the shared `PageHeader` on new and migrated pages; do not add eyebrows above titles or introductions that only restate the title.

## Navigation and context (Implemented, except where noted)

- The sidebar lists destinations per role in `navigation.js`. Add one only when the feature exists. Do not organize by developer or requirement.
- Exactly one sidebar item is active. Sub-pages use `match` so their parent stays highlighted.
- Notifications are a bell in the top bar. Profile is the account link at the bottom of the sidebar.
- Sibling pages of one area use `SectionTabs`, with each tab as a real route.
- Every sub-page has a visible way back. Do not rely on the browser Back button.
- Signing in returns to a saved address only if that person may open it, using `getPathAfterLogin`. Otherwise it goes to their home page. Signing out on purpose saves no address. A new role area also needs adding to `ROLE_AREAS` in `auth/roleHome.js`.
- A wrong-role address shows "You don't have access" and an unknown address shows "Page not found". Both keep the address visible and offer a way home. This is a courtesy; authorization stays on the backend.
- When a route moves, redirect the old address rather than letting it break.
- List filters live in the URL and are carried through detail links, so returning restores them.
- One record has one page, with a route per section, rather than a separate search page per feature. See [lists and details](patterns/lists-and-details.md).
- A new page starts at the top, with the keyboard in its content. Back returns to the earlier place in a long list. `Layout` handles this through `useNavigationFocus`, so pages do nothing.
- `PageHeader` also sets the browser tab title, so tabs show the record's name.

## Forms and validation (Implemented)

- Use `FormField` for persistent labels, required marks, descriptions and errors linked to the input. Placeholders are not labels.
- Keep entered values after a failed save, and show the error inside the form or dialog the user is working in.
- Use `Button loading` while saving, which also prevents duplicate submissions.
- Show the backend's message when it gives one. Use a specific fallback ("We could not delete this slot."), never raw technical text.
- The backend decides academic rules. Do not copy eligibility or financial logic into shared components.

## Feedback (Implemented)

Never use `window.alert` or `window.confirm`.

| Situation | Use |
|---|---|
| First load | `LoadingState` |
| Save succeeded | `Alert tone="success"`, which stays until the next action |
| A request failed | `Alert tone="error"` near the action, or `ErrorState` with retry if the page could not load |
| A persistent blocker | `Alert tone="warning"` saying what is blocked and what resolves it |
| Nothing to show | `EmptyState`, distinguishing "none exist" from "none match these filters" |
| Unavailable action | Explain why next to it; don't leave a disabled button unexplained |

## Confirmation (Implemented)

Use `useConfirm()` for consequential or irreversible actions: deleting, deactivating, removing, reassigning, or discarding work. Do not confirm routine reversible actions, or the routine choice in a decision: rejecting a request asks first, approving does not. The title names the action and record, the message states the consequence, and the button repeats the verb ("Delete course", not "OK"). Cancel receives focus first on destructive confirmations.

## Status labels (Partly implemented)

Keep distinct workflow states distinct, and do not merge them into generic labels. Workflow labels and badge colors for students are centralized in `pages/students/studentsShared.js`. Neutral states such as "Not Started" use a plain `.badge`. Other pages still choose their own badges. Centralize them only where meanings are genuinely the same.

## Search and filters (Implemented)

- Text search applies automatically about 300ms after typing stops.
- Selects and checkboxes apply immediately.
- Enter applies the text at once without sending a duplicate request.
- There is no Apply button. An exception (such as an expensive report) must say why in its pull request.
- Provide one clear reset and keep filters in the URL.
- Keep showing current results while refreshing, and ignore out-of-date responses.

Use `useListQuery` and `ListToolbar` for server-backed lists. Lists that filter data already in the browser must still follow the same rules. Schedule groups use the hook and match the text in `load`, because the API has no text search. The course catalogue and course offerings do the same. So do the two advisor lists.

## Editing surfaces (Implemented)

| Edit type | Surface |
|---|---|
| Small and self-contained | `Dialog` |
| Long or complex | Dedicated page with a back link and visible record name |
| Simple single value | Inline, only when the link to the value is obvious |
| Must compare with visible context | Side panel, only when that context is truly needed |

Reading is the default, and long forms have their own page. See [forms and feedback](patterns/forms-and-feedback.md) and [schedule workspace](patterns/schedule-workspace.md). Assigning an advisor and adding one by email are short, so they use `Dialog`, and the dialog's text states the consequence instead of a second confirmation. No side-panel editor remains, because none needed its neighbor while editing.

## Accessibility (Implemented in shared components; check your page)

Everything must work by keyboard, focus must be visible, every control needs an accessible name, and dialogs must trap focus, close with Escape and return focus. When a control is about to disappear, such as a remove button, move focus somewhere useful. A column with no visible heading uses `<span className="sr-only">`. Underline links inside sentences. Clickable non-buttons need a role, focus and key handling; prefer a real `<button>`.

## CSS ownership (Implemented for new code)

- Global selectors belong only in `base.css` and `components/ui/ui.css`.
- Page CSS is imported by its own page and scoped under a page-specific class. Do not use generic class names such as `.header` or `.title` in page files.
- A feature must not import another feature's stylesheet. If two features need the same component, the component imports its own styles.
- Remove old styles only after confirming they are unused.

## Adding a shared component

Add one when at least two real screens need the same behavior. Keep props few, keep API calls and business rules out, and document it in [components.md](components.md) in the same commit. If only one screen needs it, keep it in that feature.

## Feature checklist

A feature is complete only when:

- [ ] It uses the agreed page width, a single `<h1>`, and a visible way back.
- [ ] It uses shared components and tokens, with no new colors, popups or inline visual styles.
- [ ] Its loading, empty, error and success states exist and were seen working.
- [ ] Failed saves keep entered values, and double-clicks can't submit twice.
- [ ] It works by keyboard, with visible focus and named controls.
- [ ] It was opened in a browser at 1280 and 1920 wide, with long names and realistic data.
- [ ] Its role permissions were checked, including a wrong-role attempt.
- [ ] Related existing workflows still work, and `npm run build` passes in `client/`.
- [ ] The relevant documents were updated in the same commit.


### Staff extra-hours entry points and dark appearance (2026-11-05)

Advisor creation and records belong in the assigned student workspace; the advisor dashboard surfaces recent changes. Coordinator pending extra-hours work appears first on the dashboard, with review links and a full queue/history beneath that dashboard destination. Financials remains a separate cross-student ledger destination because it supports date/status searches and consequential reversals. The coordinator dashboard also links to the ledger and exposes recent request/settlement updates. Optional dark mode uses neutral charcoal palette overrides, readable semantic status colors and distinct surface levels; the light foundation is unchanged. The theme action uses the shared labeled IconButton alongside notifications.


### Correction: compact dashboard work rows (2026-11-05)

The standalone expanded extra-hours dashboard card is superseded. Coordinator extra hours is a collapsed-by-default disclosure row inside the existing Your work list. Advisor extra hours uses the same disclosure in a Your work section. The row shows an icon, descriptive label, pending count and expansion chevron; the table, empty/loading/error messages, refresh control and links appear only when expanded. Native details/summary supports keyboard expansion. Counts keep refreshing while collapsed. Existing coordinator rows keep their original navigation behavior.
