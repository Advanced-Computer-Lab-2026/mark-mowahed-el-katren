# UI/UX agreement

These are the rules for every screen, and each section says how far it is implemented. Desktop browsers are the target: check 1280x720, 1440x900 and 1920x1080. Dedicated phone or tablet layouts are out of scope.

## Visual tokens (Implemented)

Use values from `client/src/styles/tokens.css`. Do not add hex colors or new font sizes to page files.


- **One accent:** `--accent` marks primary actions, links and the active page. Exception (decided 2026-11-11): an action that completes a stage of a record may use the green `success` button variant, so it stands apart from ordinary saving. Only **Mark ready for student review** uses it so far. Its label always says what it does, so the color is never the only signal.
- **Weekly calendar (2026-11-11):** `GucCalendar` session blocks have an `--accent-soft` background and an `--accent` left edge on every screen, so sessions stand out from free periods. Clashes keep the dashed `--danger` style, which overrides the blue.
- **Text:** `--text-primary`, `--text-secondary`, `--text-muted`. All pass 4.5:1 on white and on `--bg-surface`. Since 2026-11-20 muted and secondary share one color, because anything lighter fails 4.5:1; muted text (hints, table headings) is set apart by its smaller size.
- **Status:** `--success`, `--warning`, `--danger`, each with a `-soft` background. Never use status color as the only signal; pair it with text or an icon.
- **Sizes:** `--control-height` (36px) for buttons, inputs and icon controls; `--page-gutter` for page padding; `--space-*` for gaps.
- **Type scale (2026-11-20):** `h1` 24px (`--text-2xl`), `h2` 18px (`--text-lg`), `h3` 16px. Weights are 400, 500 and 600 only. Use only the `--text-*` sizes, including in the calendar and the header badge. Figures (GPAs, credit hours, amounts, counts) use equal-width digits: tables, `dd`, badges and anything with the `.num` class get `font-variant-numeric: tabular-nums`.
- **Surfaces (2026-11-20):** cards are white (`--bg-elevated`) with a border and no shadow. Grey (`--bg-surface`) is kept for the sidebar, default buttons and insets inside a card. Default buttons darken slightly on hover instead of turning white. Radii come from `--radius-*`; the sign-in pages use the same radii and weights as the app but keep their larger controls on purpose.
- **Themes (2026-11-12):** light is the default; dark is opt-in from the sidebar's **Dark mode** switch and remembered per browser. Dark values live in `tokens.css` under `:root[data-theme="dark"]`, so pages never set theme colors themselves. Every text pairing in both themes is checked at 4.5:1, and controls at 3:1. In dark, filled buttons use dark text (`--text-on-accent`), because a blue light enough to read on dark surfaces is too light for white text. `index.html` applies the saved theme before first paint, so it never flashes.
- **Motion (changed 2026-11-12):** purposeful motion only, all in `styles/motion.css`, using its shared curves and durations. Ask, in order: how often will people see it (anything used dozens of times a day, or from the keyboard, stays instant); what is it for (feedback, showing a state change, tying new content to what opened it); then use ease-out, under 250ms, and animate only `transform` and `opacity`. Hover stays color-only.
  - **Animated:** button and icon-button press (`scale(0.97)`; wide sidebar rows `0.98`); dialogs and confirmations enter with fade and `scale(0.96 → 1)` and close instantly; success and error messages rise in 4px (warnings and notes don't, as they are usually part of the page); opened dashboard disclosures and the draft editor's sessions panel rise in; the sidebar's active highlight slides to the clicked page; desktop sidebar hide/show slides with its contents fading; the hide/show icon cross-fades; the mobile drawer and its backdrop; the dark-mode switch knob.
  - **Action popups (2026-11-25, on user instruction):** they come down from the top bar (280ms, the one entrance over 250ms, because it travels its own height), the check or cross draws itself, the others slide to make room, and they leave upwards in 150ms. Transitions, not keyframes, so quick results retarget. The same result again nudges the popup by 3%.
  - **Never animated:** table rows, tabs, page changes, search and filter results, calendar data, keyboard actions, hover movement, and anything on first page load.
  - **Reduced motion:** movement (scale, slide, rotate, blur) is removed and short fades stay.

## Page structure and width (Implemented)

Pages own their single `<h1>`. The top bar holds only app-level controls, so it never repeats the title.

| Page type | Width | Examples |
|---|---|---|
| List, workspace or dashboard | Full content width | Students, course offerings, schedules, schedule activity, every dashboard |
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

## Cards, sections and actions (Partly implemented)

A card is for independent items people may compare, select or open, and for separate tools such as a table. The related parts of one record share one `Sheet`, split by `SheetSection` headings and dividers. Each area has at most one primary action. Where a destructive action sits beside it, the destructive one comes first and uses the quiet `btn-outline-danger`; solid danger is for the confirmation that follows. Applied to the extra-hours request page and the calendar sync card. Other pages move over when they are next changed.

## Dashboards (Implemented 2026-11-25)

- Up to four key numbers, then work on the left and context on the right. Build them from `components/patterns/Dashboard.jsx`.
- A linked number opens exactly the records it counts. If no list can show them, jump to the panel that does, or don't link it.
- **Three rows (changed 2026-11-25, on user instruction):** every dashboard list, for every role and the student's My schedule, shows three rows. When there are more, a small **View all 10** button sits at the top right of the card. It opens the list in place and becomes **Show less**; if a page already lists exactly those records, it opens that page. No button when nothing is hidden. Order rows so that what needs action is never hidden.
- Orange marks a number only when someone has to act on it.
- Compare parts of a whole with `BarList`: one color, every value printed. No pie charts, gradients, welcome banners or shortcut buttons that repeat the sidebar.
- Each panel loads and fails on its own. Nothing on a dashboard animates except opening a disclosure.
- Rows with badges use `--bg-surface` on hover, because badges on `--bg-hover` fall below 4.5:1.

## Forms and validation (Implemented)

- Use `FormField` for persistent labels, required marks, descriptions and errors linked to the input. Placeholders are not labels.
- Keep entered values after a failed save, and show the error inside the form or dialog the user is working in.
- Use `Button loading` while saving, which also prevents duplicate submissions.
- Show the backend's message when it gives one. Use a specific fallback ("We could not delete this slot."), never raw technical text.
- The backend decides academic rules. Do not copy eligibility or financial logic into shared components.

## Feedback (Implemented)

Never use `window.alert` or `window.confirm`.

**Action popups (2026-11-25, on user instruction): every action, on every page, states its result in a popup for a few seconds.** Green when it worked ("Transaction successful", "Course created") for 4 seconds; red when it failed ("Transaction failed") with the reason, for 7. Blue, for 5, only when nothing happened either way ("Nothing to export").

- **Look:** tinted glass from the `--feedback-*` tokens, the only translucent surface in the app: the title is 18px semibold, the reason 14px, both white, at 4.5:1 or better over the page behind. Keep that ratio if the fills or `--feedback-opacity` change. It turns solid for reduced transparency.
- It is automatic for every request that changes something, and for file downloads. Name a new action in `api/actionFeedback.js`: two to five words saying what happened, "... failed" for the failure. Use `showFeedback` only for actions that don't go through `axiosClient`.
- Popups are for what the person did. Loading, reading, calculations inside a form and automatic checks show none (`{ feedback: false }`).
- A payment without an answer says "Transaction not confirmed", never "failed", because the money may have moved.
- The popup is the quick answer. The page still keeps its message, because the popup disappears and the message holds the details, warnings and links.

| Situation | Use |
|---|---|
| First load | `LoadingState` |
| Any action finished | The green or red popup, automatically |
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
- [ ] It uses shared components and tokens, with no new colors, popups or inline visual styles. Its actions are named in `api/actionFeedback.js`.
- [ ] Its loading, empty, error and success states exist and were seen working.
- [ ] Failed saves keep entered values, and double-clicks can't submit twice.
- [ ] It works by keyboard, with visible focus and named controls.
- [ ] It was opened in a browser at 1280 and 1920 wide, with long names and realistic data.
- [ ] Its role permissions were checked, including a wrong-role attempt.
- [ ] Related existing workflows still work, and `npm run build` passes in `client/`.
- [ ] The relevant documents were updated in the same commit.
