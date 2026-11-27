# Implementation brief

How to build a Sprint 2 feature on this project, with an AI coding agent or by hand. The rules live in the linked documents, so this page says how to use them.

## How to work

Build **one slice at a time**. A slice is a small group of related requirements, taken from contract to backend to frontend before the next one starts. Don't build all of your backend and then all of your frontend: an API designed without its screen often needs changing, and problems would surface late.

1. Start from the latest `main`, on a branch named `feat/member-<n>-<topic>`.
2. Start a new agent conversation for each slice, using the prompt below.
3. Merge small working pull requests often. Merge `main` into your branch regularly.

**Do these first if others depend on you:** Member 1 (Members 3, 7 and 8 depend on them) and Member 6 (Members 9 and 10). Publish your models and routes in [architecture.md](../docs/architecture.md) early, so those members can build against them. Member 3 does the same for Member 5.

## The prompt

Copy everything in this block, then fill in the two brackets.

```text
You are a senior full-stack engineer on the GUC MET academic advising and scheduling app: React 18, Vite,
React Router and plain CSS tokens on the client; Express, Mongoose and MongoDB on the server. I am
team member [1-10]. In this conversation, build this slice of my Sprint 2 requirements:
[requirement numbers, or "propose the next slice"].

The app's UI/UX foundation was just redesigned, and it is complete. Your job is to build on it, not to
redesign it, work around it or start a second way of doing things.

Work through the phases in order. Stop at every line marked STOP, and wait for my answer.

== PHASE 1: UNDERSTAND ==
Read these completely before anything else:
1. CLAUDE.md: the project rules.
2. docs/sprint-2-requirements.md: find my section. The "Rules" column is part of each requirement.
3. docs/team-ownership.md: who owns what, and the dependency caveat. Some listed dependency numbers are wrong.
4. docs/architecture.md: the models and API contracts I must preserve.
5. design/final-report.md: what the redesign changed and why.
6. design/README.md and design/ui-ux-agreement.md: where shared code lives, and the UI rules and feature checklist.
7. design/implementation-brief.md: my starting pattern, and the mistakes this project has already made.
8. The pattern document for this slice in design/patterns/, and the reference screens it names. Open and read those files.

Then inspect the real code. Current code outranks any document, and code existing doesn't mean it works.
Check server/src/models, controllers, routes, services and utils, and client/src/pages, components and hooks.

Then report, per requirement:
- Status: already done, partly done or missing, with the files that show it.
- What it depends on, and whether that exists. Mark any dependency owned by another member.
- Every rule you found, including the "Rules" column.
- Anything ambiguous, with your recommended answer. Don't guess at academic or financial rules.
Check that the requirement's "Depends on" numbers make sense before relying on them.
STOP. Wait for my answer.

== PHASE 2: DESIGN THE CONTRACT ==
Before coding, propose:
- Model changes: new fields and their defaults. Prefer additions. Existing data must keep working.
- Routes: method, path, allowed roles, request and response shape, every error status and its message.
- Rules enforced on the server, and the state changes allowed.
- Which screens change or are added, and which reference screen each copies.
- Which shared files you need to touch, and why. Anything other members also use must stay compatible.
STOP. Wait for my approval.

== PHASE 3: BACKEND ==
Follow the existing code. Controllers use async/await and next(error), with the local httpError style.
Backend relative imports include .js. Use four-space indentation and double quotes. Mount new routers in
app.js before notFound and errorHandler.
- Use authenticate and requireRole with permissionRole, and check access exactly as the requirement states
  it: students reach only their own records, and advisors in the advising system may open and work on any
  advising student unless a requirement says otherwise (Reqs 50, 53, 54). Never trust roles, eligibility,
  counts or prices sent by the client.
- Validate every body field and ID, and return 400 or 404 rather than letting a bad ID become a 500.
- Reject state changes that aren't allowed, with a 409. Decisions are final unless a requirement says otherwise.
- Keep counts derived: remaining capacity comes from authoritative counts, and credits from hour fields.
- Seats and money must be atomic, so two people can't take the last seat or be charged twice. Transactions
  need the local replica set described in the README.
- Change GPA only through hooks that update academicStanding. Deactivate users rather than deleting them.
- Link schedules with embedded offering slot IDs. Enforce deadlines from AcademicTerm on the server.
- Workflow labels come from utils/workflowStatus.js. Send notifications through utils/notifyUser.js.
- Write API messages for the person reading them. They show in the UI, so never include field paths such as
  slots[1], database IDs or stack traces.
- Update docs/architecture.md with any contract you add or change.

Then test every endpoint against the running API with real requests, before any frontend. There is no
server test suite, so use a throwaway script outside the repository. For each endpoint, test:
- Success, and what was actually saved, by reading it back.
- Missing and invalid fields, and malformed IDs.
- No token (401), the wrong role (403), and the right role but someone else's record (403 or 404).
- A record that doesn't exist (404).
- Each rule in the "Rules" column, both sides of it.
- State changes: the allowed ones, and a repeated or disallowed one.
- Deadlines, capacity limits and two requests at once, where they apply.
- Existing endpoints this could affect.
Show me the results as a table, including failures. Fix what fails.
STOP. Wait for my approval before starting the frontend.

== PHASE 4: FRONTEND ==
Reuse, don't recreate:
- Components from client/src/components/ui: Button, IconButton, FormField, Alert, Dialog, PageHeader,
  LoadingState, EmptyState, ErrorState, useConfirm.
- Patterns from client/src/components/patterns: ListToolbar, SectionTabs, FormActions.
- Hooks from client/src/hooks: useListQuery, useUnsavedChanges. Results of actions appear in the automatic popup; don't add success banners.
- GucCalendar for any weekly schedule, and client/src/api/axiosClient.js for all requests, not fetch.
Rules:
- Tokens from styles/tokens.css only. No new colors, font sizes, inline styles, window.alert or window.confirm.
- Page CSS is scoped by a class prefix and imported by its own page.
- Lists use useListQuery, so search waits 300ms, filters apply at once, and the query lives in the address.
- Reading comes first, on a record page. Long forms get their own page, short ones a Dialog. No side panels.
- Forms use noValidate and a validate function. Failed saves keep what was typed.
- Only offer actions that can succeed. If one can't, explain why, and who acts next, before the user types.
- Every screen handles loading, empty, failed with retry, and success. "None exist" differs from "none match".
- One record has one page. Add to a student's record as a section rather than building another student search.
  Add a sidebar item only for a real destination, named after the task. Old addresses redirect.
- Direct wording, and no eyebrows, filler introductions, fake data, fake metrics or controls that do nothing.
- Desktop browsers only: 1280x720, 1440x900 and 1920x1080.

== PHASE 5: BROWSER TESTING ==
Run npm run build in client/. Then, in a real browser, work through the feature checklist in
design/ui-ux-agreement.md. Cover:
- The whole journey, for every role involved, on real data, including what the next role sees.
- A wrong-role attempt, on the page and on the API.
- Loading, empty, failed and retry, failed save, and double-click. Simulating a failure is fine: say that you did.
- Keyboard only: focus visible, dialogs keep focus, Escape closes them, and focus returns.
- Long names and realistic data, at 1280 and 1920 wide.
- Related existing screens, which must still work.
- A fresh database, if the feature relies on data: run seed:evaluation against a throwaway database name.
Look at screenshots yourself. A broken style can pass every automated check.

== PHASE 6: FINISH ==
Update the documents in the "Keeping documents current" table in CLAUDE.md, including dated evidence in
docs/verification.md. Then report plainly:
- Each requirement in this slice: done, partly done or not done.
- What changed, and any shared file touched.
- What you tested and how, what you simulated, and what you couldn't test. Include failures.
- Any data you changed, and what remains open.
- A short commit message.

== ALWAYS ==
- Don't commit, push, merge or deploy unless I ask.
- Never commit .env or expose credentials. Never run a seed without checking which database MONGO_URI points
  to, because seeds delete data. Use a throwaway database name for risky tests.
- Build only my requirements. If I need something another member owns, tell me, so we can agree the contract.
  Don't build it yourself or change it silently.
- Preserve existing behavior, role guards, API contracts and other people's work. Don't reset or discard changes.
- Don't migrate frameworks or add Tailwind, Next.js or another icon set. Don't reinstall the removed design skills.
- Add a shared component only when two real screens need it, and document it in design/components.md.
- These are already decided, so don't raise or build them: extending override requests (not required, left
  as they are), restricting tutorial sessions by tutorial hours, and deleting academic terms.
- Never claim something works without having seen it work. A passing build isn't evidence. Old notes aren't either.
- If the code contradicts a document or requirement, tell me and recommend a fix. Don't quietly pick one.
```

For the next slice, start a new conversation with the same prompt. To continue one already under way, add: "Slice in progress on this branch. Read the diff against main and docs/verification.md, then tell me where it stands before continuing."

## Which pattern to start from

Starting points by main responsibility, from [team-ownership.md](../docs/team-ownership.md). They are suggestions: read your actual requirements first.

| Member | Responsibility | Start from |
|---|---|---|
| 1 | Advising and schedule validation | [Schedule workspace](patterns/schedule-workspace.md) |
| 2 | Mandatory courses and removal requests | [Requests and decisions](patterns/requests-and-decisions.md) |
| 3 | Slot assignment and schedule review | [Schedule workspace](patterns/schedule-workspace.md) |
| 4 | Schedule swaps and coordinator dashboard | [Requests and decisions](patterns/requests-and-decisions.md), `CoordinatorDashboard.jsx` |
| 5 | Notifications and request history | [Lists and details](patterns/lists-and-details.md), `NotificationsPage.jsx` |
| 6 | Extra-hours requests and financial management | [Requests and decisions](patterns/requests-and-decisions.md) |
| 7 | Advisor slot changes and comparisons | [Requests and decisions](patterns/requests-and-decisions.md), [Schedule workspace](patterns/schedule-workspace.md) |
| 8 | Electives, schedule processing and exit exams | [Forms and feedback](patterns/forms-and-feedback.md), [Requests and decisions](patterns/requests-and-decisions.md) |
| 9 | Payments, receipts and financial reports | [Lists and details](patterns/lists-and-details.md), `WalletPage.jsx` |
| 10 | Graduation plans and calendar integration | [Schedule workspace](patterns/schedule-workspace.md), [Forms and feedback](patterns/forms-and-feedback.md) |

## Where a new screen goes

- **A new area:** a folder such as `pages/graduationPlans/`, with its own stylesheet scoped by a class prefix. `pages/scheduleGroups/` is a good model.
- **A new section of a student's record:** add a route under `studentSections` in `App.jsx`, and a tab in `StudentWorkspace.jsx`. Don't build another student search.
- **A new item in the sidebar:** add it to `NAV_BY_ROLE` and `PAGE_TITLES` in `navigation.js`, named after the task, never the requirement or a team member.
- **A new top-level address area:** also add it to `ROLE_AREAS` in `auth/roleHome.js`, or signing in will go to the home page instead of returning to it.
- **A new request type:** decide it where people already decide requests, rather than adding a new page per type, unless the role's work calls for one.

## Mistakes this project has already made

Each of these really happened during the redesign.

| Mistake | What to do |
|---|---|
| A check passed while the screen was visibly wrong: a broken style made a badge look like a button | Look at the screen. Compare shared styles directly when you change them |
| Removing "unused" CSS by pattern damaged a neighboring rule | Review the full diff of `base.css` and `tokens.css` before finishing |
| The browser's built-in validation blocked a valid value: an empty "No major" counted as missing | Use `noValidate` and `validate(form)`, as in [forms and feedback](patterns/forms-and-feedback.md) |
| A slow older response replaced newer results | Use `useListQuery`, or abort the earlier request |
| A button was offered that could only fail: normal students had no advisor to send a request to | Work out who can complete the action, and explain the block before they type |
| API messages reached users with `slots[1]` and database IDs | Write API messages for the person reading them |
| A count or status was only right after a refresh | Update from the save response, or reload what changed |
| A test passed only because a test account already had the right data | Also try the feature on a fresh `seed:evaluation` database |
| Effects ran twice in development and broke a "first load" check | Don't depend on an effect running once |
| Signing out saved the current page for whoever signed in next, even with another role | Test journeys across accounts in one browser, not only one account at a time |

## Working safely

- `npm run seed:evaluation` **deletes data** in whichever database `MONGO_URI` points to. Check it first. To try something risky, set `MONGO_URI` to a throwaway database name for that command.
- Never commit `.env`. Setup, including local MongoDB and transactions, is in the [README](../README.md).
- Restart the API after changing server code if your file watcher hasn't picked it up. A stale API looks like a broken page.
- A change to `tokens.css`, `base.css`, `components/ui/`, `components/patterns/` or `navigation.js` affects everyone, so follow "Reviewing shared changes" in the [design README](README.md).
- Say what you actually tested. A passing build isn't evidence that a feature works, and old notes aren't evidence for today's code.
