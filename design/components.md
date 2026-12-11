# Shared components

Import from `client/src/components/ui/index.js`. These components contain no API calls or business rules: pages own the data and pass in states. Rules for when to use them are in the [agreement](ui-ux-agreement.md).

```jsx
import { Alert, Button, Dialog, EmptyState, ErrorState, FormField, IconButton, LoadingState, PageHeader, useConfirm } from "../components/ui";
```

## Button

| Prop | Values | Notes |
|---|---|---|
| `variant` | `secondary` (default), `primary` (filled navy, one per area), `outline`, `tertiary` (text only), `outline-danger` (the quiet destructive action beside a primary, such as **Delete draft** or **Return for changes**), `danger`, `success` | Main, second and third action of a section. Confirmations for destructive actions use `danger`. `success` (green, `--success`) is only for an action that completes a stage of a record, currently **Mark ready for student review** (Req 80). |
| `aria-pressed` | boolean | For on/off groups: the pressed button looks filled, the others outlined |
| `loading` | boolean | Shows a spinner, disables the button and blocks repeat clicks |
| `icon` | Lucide component | Hidden from screen readers |
| `type` | defaults to `button` | Set `type="submit"` in forms |

```jsx
<Button variant="primary" type="submit" loading={saving}>Save course</Button>
```

For navigation, use a link with the same look: `<Link className="btn btn-outline-primary" to="/somewhere">Open</Link>`.

## IconButton

`label` is required and becomes the accessible name and tooltip.

```jsx
<IconButton icon={X} label="Close details" onClick={close} />
```

## FormField

Wrap exactly one input, select or textarea. It connects the label, description and error to the control for you, so don't set `id` yourself unless you need to.

| Prop | Notes |
|---|---|
| `label` | Required |
| `required` | Marks the field and sets `required` on the control |
| `description` | Help text that stays visible |
| `error` | Message shown under the control; marks it invalid |

```jsx
<FormField label="Reason" required error={errors.reason} description="Your advisor sees this.">
    <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
</FormField>
```

## Alert

`tone` is `error`, `success`, `warning` or `info`. Errors and warnings are announced immediately; others politely. Optional `onDismiss` adds a close button, and `action` holds a button such as retry. Show it near what it describes, and clear it when the next action starts.

```jsx
{error && <Alert tone="error" onDismiss={() => setError("")}>{error}</Alert>}
```

## Action popups

`components/ActionFeedback.jsx` is mounted once in `main.jsx` and draws the green, red and blue result popups, above dialogs too. `axiosClient` fills it for every changing request, so pages do nothing.

- **Name an action:** add a line to `RULES` in `api/actionFeedback.js`, such as `"DELETE /courses/:id": made("Course deleted", "Course deletion failed")`. Either part can be a function of `{ data, body, response }`, or `null` for no popup. An action without a line gets a general message.
- **No popup for one request:** pass `{ feedback: false }` in its config.
- **An action without a request:** `showFeedback({ tone, title, detail })`, with `tone` `success`, `error` or `info`.

One shows at a time (2026-11-27): a new result sends the one on screen away (`dismissFeedback(id, { replaced: true })`, class `is-replaced`), and the same result again only nudges it. Pointing at them, having the keyboard in them or being in another tab keeps them open. Colors and opacity are the `--feedback-*` tokens; movement is in `motion.css`. A closing popup stays in the page with `is-leaving` for 220ms (`EXIT_MS`, a little longer than its exit).

## NotificationBell and the mailbox (2026-11-27)

- **`NotificationBell`** (`components/NotificationBell.jsx`): the header bell. It shows the unread count, checks it every minute while the tab is visible, and opens a `role="dialog"` popup of the latest six items. Escape, a click elsewhere, leaving it with the keyboard or changing page closes it. Clicking an item opens it in the inbox, except a direct message, which is marked read and opens its conversation (2026-12-12).
- **`pages/messages/`:** `MailboxLayout` (header, Inbox and Sent tabs, New message for coordinators), `InboxPage` (full-width list, Unread filter, search, an opened item at full width, reply), `MailToolbar` and `ExpandingSearch` (the slim bar and the search button that opens into a bar; Escape clears, then closes), `SentPage`, `MessageDetailPage`, `MessageComposePage`. Shared helpers are in `inboxShared.js` and `messagesShared.js`.
- **Keeping them in step:** after changing read state, call `announceInboxChange(source)`; the bell and the inbox reload unless they made the change.
- **Related pages:** `relatedLink(item, permissionRole)` links an item to the page it is about, only where that role can open it.

## EligibleCoursePicker (2026-11-27)

`pages/advisingDrafts/EligibleCoursePicker.jsx`, in the draft editor. Props: `courses` (the eligible list), `currentSemester`, `remaining` (hours left, or null), `saving` and `onAdd(offeringId)`, plus `rules` (the eligibility text behind "Why these courses?"). Groups by recommended semester, current first and open; four rows per group until "Show all"; search and filters open every matching group in full. The fit hint ("fits · 28 h left after", "2 h over") is only a hint.

## LoadingState, EmptyState, ErrorState

```jsx
<LoadingState label="Loading students..." />
<EmptyState icon={Users} title="No students match these filters" description="Clear a filter to see more." action={<Button onClick={clear}>Clear filters</Button>} />
<ErrorState message={error} onRetry={reload} />
```

`ErrorState` hides the retry button when `onRetry` is omitted. `recordTitle(title, message)` (2026-11-27) gives a record page's heading when it could not load: the server's "Course not found" when the message says not found, otherwise `title`. Use it in the loading/error branch of every record page. Use it only when nothing could load; if data is already visible, use `Alert` and keep the data.

## PageHeader

Since 2026-11-27 `back` renders as a breadcrumb ("← Students"), and `breadcrumbs: [{ label, to }]` gives a longer trail of parents for deeper pages. The nearest parent keeps the `ui-page-back` class.

Renders the page's single `<h1>`, and sets the browser tab title from `title`.

| Prop | Notes |
|---|---|
| `title` | Required |
| `description` | One short line, only if it adds something |
| `back` | `{ to, label }` renders a back link above the title |
| `actions` | Buttons shown on the right |

```jsx
<PageHeader title={student.fullName} back={{ to: `/staff/students${search}`, label: "Back to students" }} actions={<Button>Edit</Button>} />
```

## Sheet and SheetSection

One surface for the related parts of a single record, split by headings and dividers, instead of a card per part. Keep `.card` for independent items such as tables, lists and separate tools. Each `SheetSection` renders its `title` as an `<h2>`. A button placed directly in a section keeps its own width. Used by the extra-hours request page.

```jsx
<Sheet>
    <SheetSection title="Details">...</SheetSection>
    <SheetSection title="Decision">...</SheetSection>
</Sheet>
```

## Dialog

Built on the browser's `<dialog>`, which keeps focus inside and returns it on close. Render it conditionally or control it with `open`.

| Prop | Notes |
|---|---|
| `open`, `onClose` | Required. Escape and the close button call `onClose` |
| `title` | Required; name the action and record |
| `size` | `sm`, `md` (default), `lg` |
| `footer` | Action buttons, kept in view while long content scrolls |
| `busy` | Blocks closing while saving |

Clicking the backdrop does not close a dialog, so nobody loses typed work by accident. Mark an element with `data-autofocus` to focus it first. Don't nest dialogs.

```jsx
<Dialog open={open} onClose={close} title="Request override" busy={saving}
    footer={<>
        <Button onClick={close} disabled={saving}>Cancel</Button>
        <Button variant="primary" type="submit" form="override-form" loading={saving}>Submit request</Button>
    </>}>
    <form id="override-form" onSubmit={submit}>...</form>
</Dialog>
```

## useConfirm

Replaces `window.confirm` on any page inside `Layout`. It returns a promise that resolves to `true` or `false`.

```jsx
const confirm = useConfirm();

async function deleteCourse() {
    const confirmed = await confirm({
        title: `Delete ${course.canonicalCode}?`,
        message: "This cannot be undone.",
        confirmLabel: "Delete course",
        danger: true,
    });
    if (!confirmed) return;
    // call the API here
}
```

## SectionTabs

From `components/patterns/SectionTabs.jsx`. Links between sibling routes of one area.

One underline slides to the active tab (2026-11-27). Pages that share tabs should pass the same `label`: the line then carries on from the previous page's tab.

```jsx
<SectionTabs label="Advisors" items={[{ to: "/coordinator/advisors", label: "Manage advisors" }, { to: "/coordinator/advisor-assignments", label: "Assign to students" }]} />
```

## ListToolbar and useListQuery

The search box, filters, result count and Clear all, with the agreed behavior built in. Usage and return values are in [lists and details](patterns/lists-and-details.md).

With more than three filters, pass the most used as children and the rest as `moreFilters` (with `moreActiveCount`), and pass `chips` (`{ key, label, onRemove }`) for everything applied. With `chips`, the count moves to the right and **Clear all** becomes a link after the chips. Filters are `FilterSelect` and `FilterDate` (`label`, `value`, `min`, `max`, `onChange`). A list inside a record passes `searchKey` and its own filter names, because the record keeps the outer list's query in the address; **Clear all** removes only the list's own filters.

Paginated lists may pass optional pageKey: "page" to useListQuery and include "page" in filterKeys. Changing text or another filter resets the page; changing the page itself preserves filters. Without pageKey, existing lists behave exactly as before. Extra-hours lists return the full server records/pagination envelope from load rather than a bare rows array. They still pass the AbortSignal and retain current results while refreshing.

## useUnsavedChanges

From `hooks/useUnsavedChanges.js`. Pass `true` while a form has unsaved work. Following a link asks first, and closing or refreshing the tab shows the browser's warning. The browser's Back button and Log out aren't covered. Navigating from code, such as after a save, isn't interrupted.

```jsx
useUnsavedChanges(hasChanges && !saving);
```

## FormActions

From `components/patterns/FormActions.jsx`. The save buttons of a long form, kept in view while scrolling. `error` shows beside them, and `hint` shows when there is no error.

```jsx
<FormActions error={saveError}>
    <Link className="btn btn-outline-primary" to={backTo}>Cancel</Link>
    <Button variant="primary" type="submit" loading={saving}>Save changes</Button>
</FormActions>
```

## Where screens use them

`GroupAssignmentCard` in `pages/students/StudentOverviewSection.jsx` for `FormField`, `Button`, `Alert` and `useConfirm` together; `StudentDashboard.jsx` for `Dialog` with a form; `pages/students/StudentListPage.jsx` for list states; `CoordinatorDashboard.jsx` for `ErrorState` and `LoadingState`.

## Advising draft feature components

`DraftValidation` in `pages/advisingDrafts/` (Req 79) shows every validation issue in a saved advising schedule, grouped and labelled Blocking or Information. It loads its own data and has its own retry, so a failure doesn't block the page. The draft editor and the student's Schedule tab both use it.

| Prop | Notes |
|---|---|
| `scheduleId` | Required |
| `savedAt` | The schedule's `updatedAt`; the check reloads when it changes |
| `stale` | `true` while the page has unsaved changes, so it says the issues are for the saved draft |
| `headingLevel` | `2` (default) on its own card, `3` inside another card |
| `onIssueSelect(issue)` | Optional (2026-11-27). Makes each issue that names a course a link; the draft editor opens that course's sessions and moves focus to its row |
| `onChecked(result)` | Optional. Receives each finished result, or `null` while checking or after a failure. The Schedule tab uses it to enable Req 80's **Mark ready for student review** |

`DraftCourseSessions` (Reqs 75–78) lists one chosen course's sessions with remaining seats and, when `canAssign`, lets the user assign, change and remove them. Every save that leaves a type without a session asks first through `useConfirm`. It loads its own sessions and reloads them whenever `draft.updatedAt` changes.

| Prop | Notes |
|---|---|
| `scheduleId`, `offeringId`, `courseCode` | Required |
| `draft` | The draft view; its `sessions` and `updatedAt` are used |
| `canAssign` | Shows choices and **Assign sessions**; otherwise read-only |
| `assignHint` | Shown instead of the button when it can't assign |
| `onAssigned(schedule)` | Receives the updated draft view |
| `onReload` | Offered as **Reload draft** after a stale refusal |
| `onDirtyChange(offeringId, pending)` | Reports an unassigned choice, for the unsaved-changes warning |

## Desk: staff dashboards (2026-11-27)

From `components/patterns/Desk.jsx`, used by the advisor, coordinator and administrator dashboards. No API calls inside.

| Part | Props | Use |
|---|---|---|
| `Desk` | children | The one-column page body |
| `DeskSection` | `id`, `title`, `description`, `action` | A titled region with no card chrome of its own |
| `TaskQueue` | `label`, `groups: { key, label }`, `items: { key, group, title, meta, waiting, actionLabel, to, content }`, `limit` (6), `empty`, `footer`, `notice`, `groupInMeta` | The role's work in one list with filter buttons by group (only when more than one group has items; shared `btn` on/off buttons, so the chosen filter is filled and the others outlined) and **Show all**. `content` replaces the link for a row decided in place |
| `GapList` | `items: { key, count, text(count), to, actionLabel, unknown }`, `clear` | Missing things as sentences with their fix; zero counts are left out; `null` means it could not load |
| `waitingFor(date)` | | "today", "1 day", "12 days" |

## Dashboard blocks and useLoad (2026-11-25)

`StatStrip`, `Panel`, `WorkList`, `BarList`, `ShowAll` and `StepTracker` remain for the student's My schedule summary and the extra-hours panel. Staff dashboards no longer use `StatStrip`, `DashboardColumns` or `BarList`.

In `components/patterns/Dashboard.jsx`, used by the advisor, coordinator and administrator dashboards and by `pages/dashboards/StudentSummary.jsx`. They hold no API calls.

| Part | Props | Use |
|---|---|---|
| `StatStrip` | `label`, `items: { label, value, detail, to, attention }` | Up to four key numbers. `to` opens exactly the records counted; `#id` jumps to a panel. A missing value shows a dash |
| `DashboardColumns` | `main`, `side` | Two thirds and one third; one column under 1100px |
| `Panel` | `id`, `title`, `count`, `description`, `action`, `footer`, `headingRef` | One titled card; "View all" links go in `footer` |
| `PanelContent` | `state`, `loadingLabel`, `children(data)` | Loading, failed with retry, or the content of a `useLoad` result |
| `WorkList` | `items: { key, title, meta, badge, to }` | Rows that each open one record |
| `BarList` | `items: { key, label, count, to }`, `total` | Parts of a whole in one color, every value printed. Pass `total` when only some parts are shown. Use it instead of pie or multi-color charts |
| `ShowAll` | `items`, `label`, `children(visible, button, open)` | Three rows and the View all button for any list already loaded |
| `ViewAllLink` | `count`, `label`, `to` | The same button when a page lists exactly these records |
| `ViewAllButton` | `count`, `label`, `open`, `onToggle` | For a list that loads the rest on demand |
| `StepTracker` | `label`, `steps`, `current` | A fixed sequence; `steps.length` means all done |

`hooks/useLoad.js`: `useLoad(load, { key, fallback })` returns `{ data, error, reload }`. One failure never hides the rest of the page.

## Extra-hours feature components

Feature components live in pages/extraHours/. The old `ExtraHoursDashboard` panel was removed on 2026-11-27: coordinators see pending extra-hours requests in their decision queue, and advisors see the requests they sent as an "Extra-hours requests you sent" desk section (in progress first).

StudentExtraHoursSection is reused by advisor/coordinator/admin workspaces; only advisors create and only coordinators decide. Advisor override decisions and history share the Waiting for your decision panel. ExtraHoursActionNotice links students to an approved request requiring their settlement choice.

Added 2026-11-24 (Reqs 91, 93, 94, 101, 127): `ExtraHoursPaymentSection` is the student's payment form inside the request page. `FinancialReversalDialog` (Req 102) is shared by the financial list and record pages. `downloadFile(path, filename, params)` in `extraHoursShared.jsx` saves an API file and throws the API's message when refused. `displayStatus(request)` gives the status to show, including Payment failed.

The Schedule term selector reuses FormField with description for accessible helper spacing. navigation.js remains the sidebar/title registry. The old ThemeProvider/ThemeToggle stay removed; the shared header contains navigation controls and notifications.

## Sidebar groups (2026-11-27)

`getNavGroups(permissionRole)` in `navigation.js` returns consecutive `{ group, items }` blocks from the items' `group` field. `Sidebar.jsx` renders each named block as `role="group"` with a small heading; ungrouped items (normal students, advisors) render as before. The sliding highlight still works because the groups are not positioned.

## Notification destinations (2026-11-27)

`pages/notificationDestinations.js` gives `notificationDestination(notification, permissionRole)`: `{ to, label }` for an **Open …** link, or `null`. It prefers the notification's `relatedResource`/`relatedResourceId` and falls back to the list page for its type. It only returns routes the role can open; the record page still enforces access.

## Sidebar: sliding highlight and dark-mode switch (2026-11-12)

Both live in `components/`, not `components/ui/`, because only the sidebar uses them.

- **Sliding highlight** (`Sidebar.jsx`): one `.nav-indicator` behind the links carries the active page's background and bar, and moves to the active link with `transform`. It is placed before paint, appears in place on first load and when returning from a page with no sidebar link, and only slides between pages. A `ResizeObserver` keeps it aligned. Until it is placed, `.nav-item.active` keeps its own background, so nothing depends on it.
- **`ThemeSwitch`** (`ThemeSwitch.jsx`): a sidebar row that is itself a `role="switch"` button with `aria-checked`, labelled "Dark mode". It sets `data-theme` on `<html>`, stores the choice in `localStorage` under `theme` (ignored where storage is unavailable), and briefly adds `theme-switching` so every color swaps at once. Switch colors are tokens: `--switch-track-off`, `--switch-track-on`, `--switch-knob`, `--switch-knob-shadow`.

## useReturnLink (2026-11-27)

From `hooks/useReturnLink.js`. For app-wide pages opened from the header or sidebar. The opener passes `state={{ from: pathname + search }}`; the hook returns `{ to, label }` for `PageHeader`'s `back` ("Back to Students"), or the role's home on a direct visit. Only in-app paths are accepted. `getPageTitle(pathname)` in `navigation.js` gives the page name.

## WorkspaceHeader (2026-11-27)

From `components/patterns/WorkspaceHeader.jsx`. The top of a page that is one tab of a workspace: the workspace's title, description and tabs from `navigation.js`, plus this page's `actions`. Props: `workspace` (id), `title` (this tab, used for the browser tab), `description`, `note` (a line under the tabs for this tab only), `actions`. With one tab for the role it falls back to a plain header titled `title`.

## AccountMenu (2026-11-27)

From `components/AccountMenu.jsx`, used by the sidebar. A disclosure (not an ARIA menu): the account button opens My profile, the dark-mode switch and Log out above it. Tab moves from the button into the menu; Escape closes it and returns focus; clicking elsewhere, tabbing away or navigating closes it.

## ListToolbar `visibleFilters` (2026-11-27)

`ListToolbar` shows the first `visibleFilters` (3) filters and puts the rest behind **More filters (n)**. Fragments around filters are flattened, so role-specific groups count correctly. A hidden filter with a value opens the extra filters by itself.

## MetricStrip (2026-11-27)

From `components/patterns/MetricStrip.jsx`. The one metric look on every dashboard and on the student's summary (`StatStrip` now draws through it).

| Prop | Notes |
|---|---|
| `label` | Accessible name of the list |
| `items` | `{ key, value, label, detail, to, tone, unavailable }`. `value` undefined is loading and null is "no figure yet" (both a dash); `unavailable` says it could not load. `to` makes the whole cell a link with a small arrow (`#id` stays on the page). `tone`: `success`, `warning` or `danger`, only for a meaningful status |
| `plain` | Drops the strip's own border inside a card that already has one |

Cells sit in one row (two per row under 760px), divided by thin lines; no shadows or icons besides the arrow.

## ChooseStudentDialog (2026-11-27)

From `pages/students/ChooseStudentDialog.jsx`. Picks an active advising student (search plus a short list), then navigates to `pathFor(studentId)`. Props: `title`, `intro`, `continueLabel`, `pathFor`, optional `note(student)` for a remark after the name, `onClose`. Used by Start a plan and the advisor's New extra-hours request.

## NewConversationDialog (2026-12-12)

From `pages/messages/NewConversationDialog.jsx`. Finds any active person through `GET /api/messages/people` (from two characters, after a short pause; Enter searches at once). **Message** posts `{ recipientId }` to `/api/messages/conversations` and navigates to the returned conversation. Prop: `onClose`, which it also calls before opening the conversation, because the layout stays mounted across that move. `MailboxLayout` owns it and passes `openNewConversation` to the tab pages through the outlet context. Since 2026-12-12 the layout also loads the conversation list once and passes it as `conversations` (a `useLoad` result), so the Conversations tab's unread count and the Conversations page share it. It reloads on `CONVERSATIONS_CHANGED_EVENT` (sent with `announceConversationsChange` in `messagesShared.js`) and on the inbox's `NOTIFICATIONS_CHANGED_EVENT`. Shares `.message-people` rows with the compose page's people picker.

## ReportMessageDialog (2026-12-12)

From `pages/messages/ReportMessageDialog.jsx`. Reports one of the other person's direct messages: it quotes the message and asks for a reason (required, up to 1000 characters), then posts to `/api/messages/reports`. Props: `message` (`_id`, `senderName`, `body`), `onClose`, `onReported(messageId)`. A 409 (already reported) also calls `onReported`. `ConversationThread` opens it from a flag button on each of the other person's messages and shows "Reported" after it. The staff Reports tab's review dialog lives in `ReportsPage.jsx`.

