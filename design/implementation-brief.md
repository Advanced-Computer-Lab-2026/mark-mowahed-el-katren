# Implementation brief

Give this to an AI coding agent, or follow it yourself, when building a Sprint 2 feature. Copy the prompt below and fill in the brackets. The rules live in the linked documents, so this page only says how to use them.

## The prompt

```text
You are working on the GUC MET advising and scheduling app. I am member [1-10].
Build requirement(s) [numbers] from docs/project-requirements.xlsx: [paste the requirement text].

Before writing anything:
1. Read CLAUDE.md, design/README.md and design/ui-ux-agreement.md.
2. Read the pattern document that fits this feature (see the table in design/implementation-brief.md),
   and open the reference screens it names.
3. Check docs/team-ownership.md for who owns related requirements and what this depends on.
4. Search the code for what already exists. Don't build something twice, and don't assume
   existing code works until you have tested it.
5. Tell me your plan: the screens, routes and API changes, and which reference screen each one copies.
   Ask me about anything the requirement leaves open. Wait for my answer before building.

While building:
- Reuse client/src/components/ui, components/patterns and the hooks. Add a shared component only
  when two real screens need it.
- Use tokens from styles/tokens.css. No new colors, font sizes, inline styles or browser popups.
- Keep academic rules and permissions on the backend. Validate every request there.
- Don't invent requirements, sample data or controls that do nothing.

Before saying it is finished:
- Run `npm run build` in client/.
- Open it in a browser and work through the feature checklist in design/ui-ux-agreement.md,
  for every role involved, including a role that must be refused.
- Look at it yourself at 1280x720 and 1920x1080. Automated checks don't notice everything.
- Update the documents listed under "Keeping documents current" in CLAUDE.md.

Then report: what changed, what you tested and how, what you simulated or couldn't test, any data
you changed, and what is still open. Don't commit or push unless I ask.
```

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

## Working safely

- `npm run seed:evaluation` **deletes data** in whichever database `MONGO_URI` points to. Check it first. To try something risky, set `MONGO_URI` to a throwaway database name for that command.
- Never commit `.env`. Setup, including local MongoDB and transactions, is in the [README](../README.md).
- Restart the API after changing server code if your file watcher hasn't picked it up. A stale API looks like a broken page.
- A change to `tokens.css`, `base.css`, `components/ui/`, `components/patterns/` or `navigation.js` affects everyone, so follow "Reviewing shared changes" in the [design README](README.md).
- Say what you actually tested. A passing build isn't evidence that a feature works, and old notes aren't evidence for today's code.
