# UI/UX agreement

These are the rules for every screen, and each section says how far it is implemented. Desktop browsers are the target: check 1280x720, 1440x900 and 1920x1080. Dedicated phone or tablet layouts are out of scope.

## Visual tokens (Implemented)

Use values from `client/src/styles/tokens.css`. Do not add hex colors or new font sizes to page files.


- **Palette (changed 2026-11-27, on user instruction): navy, cream and teal (teal `#2EC4B6` replaced coral `#FF6B5B` the same day, on user instruction).** Navy `#14213D` is text, headings and the filled primary button (`--primary`, 16:1 with white). Cream `#F4EDE0` is the page (`--bg-canvas`); cards and dialogs stay white, where the work happens. Teal (`--c-identity`, exposed as `--brand`) is identity only: the brand mark, the sidebar's active-page bar and the unread count, always with navy on it (7.4:1; 5.5:1 on the active sidebar row). Teal measures 2.2:1 on white and 1.9:1 on cream, so it is **never text and never an ordinary button**, and it is not used for danger, which stays dark red (`--danger` `#B42318`, 6.6:1). The sidebar is a navy rail with its own `--sidebar-*` tokens; its focus ring is cream (13.7:1). Form controls use `--border-input` (3.7:1 on white) so inputs are findable; read-only and disabled fields get a dashed edge on the grey inset. Dark mode (changed 2026-11-27, on user request) is a neutral dark: plain greys that lighten as they rise (`#161618` page, `#202023` cards, `#1a1a1d` sidebar), off-white text, blue primary buttons `#3D6FC4` with white text (4.92:1; changed the same day, on user request, because near-white didn't read as a button), and teal as the only colour accent (8.0:1 on the sidebar). The earlier navy-tinted dark was replaced because it looked heavy. Every pairing was measured with the WCAG formula; the script and results are in docs/verification.md.
- **One accent:** `--accent` (`#2B5797`, a lighter navy-blue) marks links, selection and focus. Primary buttons use `--primary` (navy) instead, so a link never looks like body text and a button never looks like a link. Exception (decided 2026-11-11): an action that completes a stage of a record may use the green `success` button variant, so it stands apart from ordinary saving. Only **Mark ready for student review** uses it so far. Its label always says what it does, so the color is never the only signal.
- **Weekly calendar (2026-11-11):** `GucCalendar` session blocks have an `--accent-soft` background and an `--accent` left edge on every screen, so sessions stand out from free periods. Clashes keep the dashed `--danger` style, which overrides the blue.
- **Text:** `--text-primary`, `--text-secondary`, `--text-muted`. All pass 4.5:1 on white and on `--bg-surface`. Since 2026-11-20 muted and secondary share one color, because anything lighter fails 4.5:1; muted text (hints, table headings) is set apart by its smaller size.
- **Status:** `--success`, `--warning`, `--danger`, each with a `-soft` background. Never use status color as the only signal; pair it with text or an icon.
- **Three button tiers in every section (2026-11-27, on user instruction):** the main action is filled (`variant="primary"`, or `danger`/`success` when it destroys or completes), the second is outlined (the default `Button`, or `btn-outline-danger`), and the third is colored text only (`variant="tertiary"`: Cancel beside two others, Mark all as read, Clear all, View all). Each section (a card, a dialog footer, a toolbar) has at most one filled button. In an on/off group such as All / Unread, the chosen button is filled and the others are outlined. Changing tier fades colors in 140ms and never moves; pressing still shrinks to 0.97. Pages never redefine the shared button classes.
- **Sizes:** `--control-height` (36px) for buttons, inputs and icon controls; `--page-gutter` for page padding; `--space-*` for gaps.
- **Type scale (2026-11-20):** `h1` 24px (`--text-2xl`), `h2` 18px (`--text-lg`), `h3` 16px. Weights are 400, 500 and 600 only. Use only the `--text-*` sizes, including in the calendar and the header badge. Figures (GPAs, credit hours, amounts, counts) use equal-width digits: tables, `dd`, badges and anything with the `.num` class get `font-variant-numeric: tabular-nums`.
- **Surfaces (2026-11-20):** cards are white (`--bg-elevated`) with a border and no shadow. Grey (`--bg-surface`) is kept for the sidebar, default buttons and insets inside a card. Default buttons darken slightly on hover instead of turning white. Radii come from `--radius-*`; the sign-in pages use the same radii and weights as the app but keep their larger controls on purpose.
- **Themes (2026-11-12):** light is the default; dark is opt-in from the sidebar's **Dark mode** switch and remembered per browser. Dark values live in `tokens.css` under `:root[data-theme="dark"]`, so pages never set theme colors themselves. Every text pairing in both themes is checked at 4.5:1, and controls at 3:1. In dark, filled buttons use dark text (`--text-on-accent`), because a blue light enough to read on dark surfaces is too light for white text. `index.html` applies the saved theme before first paint, so it never flashes.
- **Motion (changed 2026-11-12):** purposeful motion only, all in `styles/motion.css`, using its shared curves and durations. Ask, in order: how often will people see it (anything used dozens of times a day, or from the keyboard, stays instant); what is it for (feedback, showing a state change, tying new content to what opened it); then use ease-out, under 250ms, and animate only `transform` and `opacity`. Hover stays color-only.
  - **Animated:** button and icon-button press (`scale(0.97)`; wide sidebar rows `0.98`); dialogs and confirmations enter with fade and `scale(0.96 → 1)` and close instantly; success and error messages rise in 4px (warnings and notes don't, as they are usually part of the page); opened dashboard disclosures and the draft editor's sessions panel rise in; the sidebar's active highlight slides to the clicked page; desktop sidebar hide/show slides with its contents fading; the hide/show icon cross-fades; the mobile drawer and its backdrop; the dark-mode switch knob.
  - **Action popups (2026-11-25, on user instruction):** they come down from the top bar (280ms, the one entrance over 250ms, because it travels its own height), the check or cross draws itself, and they leave upwards in 150ms. Only one shows at a time (2026-11-27, on user instruction): when a new result arrives, the one on screen sinks 10px, shrinks to 0.94 and fades in 150ms beneath the new one coming down. Transitions, not keyframes, so quick results retarget. The same result again nudges the popup by 3%.
  - **Bell popup (2026-11-27, on user instruction):** it pops out of the bell, growing from its top-right corner (200ms), its rows following 25ms apart, and goes back into it in 140ms. New mail rings the bell once and pops the count. Opening the inbox itself never moves.
  - **Mailbox search (2026-11-27, on user instruction):** the search button opens into a bar, uncovered from the button leftwards (240ms clip-path) with its text following; it folds back in 160ms. Its space is kept while closed, so nothing moves.
  - **Tabs and remaining controls (2026-11-27, on user instruction):** a tab's underline slides to the chosen tab (240ms ease-in-out), also between pages that share tabs; tabs, chips, back links and small text buttons press like buttons; dashboard number tiles press very slightly (0.985); clickable rows and text links fade their background or color on hover; the coordinator's pending-work groups and the extra-hours disclosures open like the advisor's decision history.
  - **Never animated:** table rows, the page under a tab, page changes, search and filter results, calendar data, keyboard actions, hover movement, and anything on first page load.
  - **Added 2026-11-27, on user request ("I can't find any animation"):** a new page rises 8px and fades in (240ms; `Layout` adds `page-enter` when the path changes, never for query changes, and never remounts or wraps the page); dashboard sections arrive in a short stagger (50ms steps); the arrow on a clickable row, metric or section button leans 2-3px toward its destination on hover and focus; the account menu rises in; filter chips and tabs change colour over 160ms. Only `transform` and `opacity` move.
  - **Remaining controls (2026-11-27, on user request):** inline links fade their colour; task rows, bell-popup items and the advisor's decision summary fade their background; metric tiles and the brand mark press to 0.985; the "More filters" chevron turns (200ms); checkboxes and radios press to 0.9. Existing motion was not retuned.
  - **Reduced motion:** movement (scale, slide, rotate, blur) is removed and short fades stay.

## Page structure and width (Implemented)

Pages own their single `<h1>`. The top bar holds only app-level controls, so it never repeats the title.

| Page type | Width | Examples |
|---|---|---|
| List or workspace | Full content width | Students, course offerings, schedules, schedule activity |
| Dashboard (since 2026-11-27) | `max-width: 1200px`, centred (`.desk-page`) | Every role's Overview |
| Reading content | `max-width: var(--page-width-reading)` | Notifications, profile, preferences |
| Short focused form | `max-width: var(--page-width-form)` | Assign student to group |

Constrained pages are horizontally centered within the available content area through the shared Layout rule (user-requested correction, 2026-11-06). Lists and workspaces retain full width; text remains left-aligned. Never add a page-specific `max-width` or centering override to a page root. Use the shared `PageHeader` on new and migrated pages; do not add eyebrows above titles or introductions that only restate the title.

## Navigation and context (Implemented, except where noted)

- **Every page has an in-app way back (2026-11-27).** The rubric deducts a mark per page without one. Record pages use `PageHeader`'s `back`; lists opened from a list carry the filtered address back with them; app-wide pages opened from the header or sidebar (Notifications, My profile) use `hooks/useReturnLink.js`, which names the page they came from ("Back to Students") or returns home on a direct visit.

- **Workspaces (changed 2026-11-27, on user request).** The sidebar answers "where am I working?"; a workspace's tabs answer "what am I working on?". The sidebar is no longer one item per requirement. Coordinator: Overview, Students, Requests (Extra hours, Slot changes, Mandatory-course removals), Graduation plans (Plans, Exit exams), Records (Schedule activity, Extra-hours financials), Administration (Advisors, Advisor assignments, Schedule groups). Administrator: Overview, Students, Records, Academic setup (Course offerings, Course catalogue, Academic terms). Advisor: Overview, Students, Requests, Graduation plans. Advising student: My schedule (Weekly schedule, Preferences, Slot-change requests), Payments (Extra-hours requests, Financial history, Wallet), Academic record (Academic history, Graduation plan). Normal student: My schedule. Workspaces and their tabs are defined once in `navigation.js` (`WORKSPACES`, `SIDEBAR`) and every tab is still its own route, so existing links and filters in the address keep working. Add a destination as a tab of the workspace it belongs to; add a sidebar item only for a genuinely new kind of work.

| Mechanism | Use it for |
|---|---|
| Sidebar | Major independent workspaces |
| Workspace tabs (`WorkspaceHeader`) | Related pages within a workspace |
| Section tabs inside a record | The parts of one record (a student's Overview, Schedule, ...) |
| Breadcrumbs (`PageHeader`) | Nested pages: every parent is a link |
| Account menu | Occasional personal actions: profile, appearance, log out |
| Dialog | Short tasks and confirmations |
| Dedicated page | Long or complex work, such as editing a schedule |

Side drawers are not used: the earlier side-panel editors were removed (see the workflow audit), and a drawer would bring back a second editing pattern.
- Exactly one sidebar item is active. Sub-pages use `match` so their parent stays highlighted.
- Notifications are a bell in the top bar. Profile, dark mode and log out are in the account menu at the bottom of the sidebar (2026-11-27; they were three permanent rows).
- **Mailbox (2026-11-27, on user instruction):** notifications and messages are one mailbox at `/messages`, with Inbox and Sent tabs. Both tabs are full-width lists, one line per item, under a slim toolbar (All, Unread and Mark all as read in the inbox; a search button in both). An opened item takes the whole width, with Back to inbox and Mark as unread in the toolbar; opening it reads it. The bell opens a popup of the latest six with "Mark all read" and "Open the inbox". Coordinators, advisors and students have Messages in the sidebar and a New message button; the choice of recipients follows the role (docs/architecture.md). Everyone can reply to a message they received.
- Sibling pages of one area use `SectionTabs`, with each tab as a real route.
- Every sub-page has a visible way back. Do not rely on the browser Back button. Since 2026-11-27 it is a breadcrumb trail: `PageHeader` turns `back` into a one-parent trail with an arrow ("← Students"), and pages nested deeper pass `breadcrumbs` ("Students › Maya Hany › Schedule"). The current page is not repeated in the trail; the title below names it.
- Signing in returns to a saved address only if that person may open it, using `getPathAfterLogin`. Otherwise it goes to their home page. Signing out on purpose saves no address. A new role area also needs adding to `ROLE_AREAS` in `auth/roleHome.js`.
- A wrong-role address shows "You don't have access" and an unknown address shows "Page not found". Both keep the address visible and offer a way home. This is a courtesy; authorization stays on the backend.
- When a route moves, redirect the old address rather than letting it break.
- List filters live in the URL and are carried through detail links, so returning restores them.
- One record has one page, with a route per section, rather than a separate search page per feature. See [lists and details](patterns/lists-and-details.md).
- A new page starts at the top, with the keyboard in its content. Back returns to the earlier place in a long list. `Layout` handles this through `useNavigationFocus`, so pages do nothing.
- `PageHeader` also sets the browser tab title, so tabs show the record's name.

## Cards, sections and actions (Partly implemented)

A card is for independent items people may compare, select or open, and for separate tools such as a table. The related parts of one record share one `Sheet`, split by `SheetSection` headings and dividers. Each area has at most one primary action. Where a destructive action sits beside it, the destructive one comes first and uses the quiet `btn-outline-danger` (`<Button variant="outline-danger">`); solid danger is for the confirmation that follows. Since 2026-11-27 this also covers decision pairs: **Return for changes** / **Reject request** come first as outline-danger, then the primary approval. Applied to the extra-hours request page and the calendar sync card. Other pages move over when they are next changed.

## Dashboards (changed 2026-11-27, on user request; replaces the 2026-11-25 grid)

The 2026-11-25 grid (four key numbers, two columns of equal panels, three rows each) repeated the same counts in up to four places, gave every panel the same weight and filled fixed tiles with zeros. Staff dashboards are now one **desk**, built from `components/patterns/Desk.jsx`, read top to bottom:

1. **Work queue first.** One list of everything the role must act on, oldest or most urgent first, with filter buttons by kind (shown only when there is more than one kind). Each row says who, what, how long it has waited and the action ("Decide", "Start draft", "Continue"). Six rows, then **Show all**. Links to the full lists sit under the queue.
2. **Gaps only when they exist.** Missing setup is written as sentences with the fix beside them ("2 normal students have no schedule group. Assign groups"). With nothing missing, one quiet line says so. Zero is never a tile.
3. **Figures last, in a metric strip** (`components/patterns/MetricStrip.jsx`, changed 2026-11-27 on user request; it replaced underlined inline figures). One bordered strip of equal cells: the number above a short label. A cell that opens records is wholly clickable, shows a small arrow and has hover and focus states; it opens exactly the records it counts. Academic and financial figures are separate strips. Colour marks a number only when its status means something (paid green, still owed amber, needs action amber). No bar charts of small numbers, no tiles, no explanatory sentence about clicking.

Rules that stay: each part loads and fails on its own (`useLoad`); a failed source says so and the rest still shows; history lives on its own page (Schedule activity, Extra-hours requests and financials), not on the dashboard; orange marks only something that needs action; nothing animates. The coordinator's **Student progress** section is Req 122's pending-work view; it also replaces the separate advising-progress and per-advisor charts, since its groupings show the same students. The student's **My schedule** keeps its summary above the calendar.

## Forms and validation (Implemented)

- Use `FormField` for persistent labels, required marks, descriptions and errors linked to the input. Placeholders are not labels.
- Keep entered values after a failed save, and show the error inside the form or dialog the user is working in.
- Use `Button loading` while saving, which also prevents duplicate submissions.
- Show the backend's message when it gives one. Use a specific fallback ("We could not delete this slot."), never raw technical text.
- The backend decides academic rules. Do not copy eligibility or financial logic into shared components.

## Feedback (Implemented)

Never use `window.alert` or `window.confirm`.

**Action popups (2026-11-25, on user instruction): every action, on every page, states its result in a popup for a few seconds.** Green edge when it worked ("Transaction successful", "Course created") for 4 seconds; red edge when it failed ("Transaction failed") with the reason, for 7. Blue, for 5, only when nothing happened either way ("Nothing to export").

- **Look:** tinted glass from the `--feedback-*` tokens, the only translucent surface in the app: kept low key (changed 2026-11-27, on user instruction): the title is 14px medium, the reason 13px, both white, an 18px mark and a small close button, with a soft shadow, at 4.5:1 or better over the page behind. Keep that ratio if the fills or `--feedback-opacity` change. It turns solid for reduced transparency.
- It is automatic for every request that changes something, and for file downloads. Name a new action in `api/actionFeedback.js`: two to five words saying what happened, "... failed" for the failure. Use `showFeedback` only for actions that don't go through `axiosClient`.
- Popups are for what the person did. Loading, reading, calculations inside a form and automatic checks show none (`{ feedback: false }`).
- A payment without an answer says "Transaction not confirmed", never "failed", because the money may have moved.
- **No green banner repeats the popup (2026-11-27, on user instruction).** Pages don't show a success message after an action, on the same page or the next one (the old `useLocationNotice` hook is gone). That includes the sign-in page after signing out or resetting a password, the reset-code notice, a sent reply, a processed schedule and a removal decision (removed 2026-11-27, on user instruction). A notification-delivery warning from the server travels in the popup's detail. A page keeps a success message only when it holds something the popup can't: an import report, an email preview link, or a result that didn't come from a request (the Google Calendar return). Errors and warnings stay on the page as before.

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

Keep distinct workflow states distinct, and do not merge them into generic labels. Labels are sentence case ("Not started", "Awaiting coordinator"); the server's stored workflow values stay as they are and are shown through `workflowLabel()`. Role names are lowercase inside sentences ("your advisor", "a coordinator"). Workflow labels and badge colors for students are centralized in `pages/students/studentsShared.js`. Neutral states such as "Not Started" use a plain `.badge`. Other pages still choose their own badges. Centralize them only where meanings are genuinely the same.

## Search and filters (Implemented; toolbar compacted 2026-11-27)

The toolbar is one row on the page, not a card: search (with its label kept for screen readers and repeated as the placeholder), the first three filters, **More filters (n)** for the rest (opened automatically when one of them is in use), the result count, and one **Clear filters** that only appears when something is filtered. The search box has its own clear icon; empty states no longer repeat a clear button.

- Text search applies automatically about 300ms after typing stops.
- Selects and checkboxes apply immediately.
- Enter applies the text at once without sending a duplicate request.
- There is no Apply button. An exception (such as an expensive report) must say why in its pull request.
- Provide one clear reset and keep filters in the URL.
- **Few filters in view (2026-11-27, on user instruction):** a list shows at most three filters beside the search. The rest sit behind one **All filters** button, which shows how many of them are applied. Applied filters appear as **Active filters** chips that remove themselves when clicked, with **Clear all** after them and the result count on the right. The Students list follows this; other lists with many filters move over when they are next changed.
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

## Printing (Implemented 2026-11-27)

Browser printing drops the sidebar, header, back links, buttons, toolbars and tabs, keeps headings with their content, avoids splitting cards, and always uses the light values, even from dark mode (`base.css` and `tokens.css`, `@media print`). The schedule's own **Print** window keeps its fixed light layout.

## Wide tables (2026-11-27)

A table wider than its card scrolls inside the card; the page itself never scrolls sideways. Grid page roots use `grid-template-columns: minmax(0, 1fr)` so a wide child cannot widen the page. Identifiers and amounts do not break mid-value (`white-space: nowrap`); names and prose wrap normally.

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
