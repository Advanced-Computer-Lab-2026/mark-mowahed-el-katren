# Advisor handover

## For teammates (2026-12-08)

Members 6 and 5 have built their parts on `feat/member5-handover-assistant`.

**After pulling**
- Run `npm install` in `server/` (adds `@modelcontextprotocol/sdk` and `zod`).
- For written answers, add your own `OPENROUTER_API_KEY` to `server/.env` (see `server/.env.example`). Never commit it. Everything else works without it.

**To do or decide**

| Who | What |
|---|---|
| Member 10 | Use `generate()` from `server/src/services/advisorLanguageModel.js` for schedule suggestions; don't write a second adapter. The free limit is 50 requests a day per account. |
| Member 6 | Decide whether a **submitted** graduation plan and **pending** slot changes should appear in the new advisor's handover. Today they are listed only for the advisor who owns them, so the incoming advisor can't tell they exist. |
| Member 1 | Note the new `/api/mcp` mount in `server/src/app.js`. |
| Demo script owner | `server/src/seed/demo.js` never reads `--sprint2` or `--check`, so `demo:sprint2`, `demo:member10` and `check:sprint2` don't do what they say. Not fixed. |
| Everyone | `seed-courses.js` had the Winter 2026/2027 swap deadline before the advising deadline, which broke every seeded run. Fixed on this branch. |

**Quick test** (from `server/`: `npm run evaluation:prepare` once, then `npm run evaluation:start`; client with `VITE_API_URL=http://127.0.0.1:5002/api`; password `Password123!`)
1. As `mina.coordinator@guc.edu.eg`, move Maya Hany to Omar. "Email could not be sent" is expected.
2. As `omar.advisor@guc.edu.eg`, open the "New handovers" row: 3 cases, Ahmed can withdraw CPS 402.
3. Ask who can withdraw it (Ahmed, with a link), then the student's GPA (not in the records).
4. Reopen it from Students, Maya Hany, **Handover**.
5. Move Maya back to Salma; Omar is refused.

After assignment, the incoming advisor can open the assignment notification to view the student's outstanding cases. Older notifications without a student reference retain their original destination.

## Integration contract for Member 5

Use GET `/api/students/:id/advisor-handover` with the advisor's bearer token and the student's MongoDB ID. An in-process MCP tool can call `getAdvisorHandover({ studentId, viewer })` from `server/src/services/advisorHandover.js`. Supply the authenticated user document from the trusted session on each invocation. The model may supply the student ID. It must never supply viewer identity, role or permission flags.

The response contains student identity, current and previous advisor, assignment date and an items array. Each item includes kind, recordId, termId (when applicable), status, summary, nextActions, deadline, deadlineLabel and a nullable source link. Pending slot changes and submitted graduation plans follow the student into the handover. When their detail page is restricted to the original advisor, source is null and the case is shown as a summary. Private graduation drafts are visible only to their author while assigned. Extra-hours items include amount, currency and submitting advisor. Schedules include the existing validator's blocking issues and the term advising deadline. A missing deadline is null. An empty items array means the advisor can access the handover and there are no outstanding visible cases.

Each read checks current assignment. Unauthorized roles receive 403, invalid IDs receive 400 and an inaccessible student returns 404. Missing authentication returns 401. A second reassignment revokes the previous advisor's handover access. Role descriptions in nextActions identify who acts in the workflow; the respective action endpoint enforces permission and validates state again.

## Demonstration

In the evaluation database, choose Maya's pending extra-hours request before a coordinator decision. Reassign Maya to Omar as Mina, then open Omar's assignment notification. Ahmed remains the submitting advisor with the pending withdrawal action. After approval, refresh to see Maya's settlement choice. Reassign Maya again and reopen Omar's old link to verify access is denied.

## Member 5: MCP tools, questions and dashboard (2026-12-07)

**Tools** (`server/src/mcp/handoverTools.js`), both read-only and both reading through `getAdvisorHandover`:

| Tool | Arguments | Returns |
|---|---|---|
| `list_handover_cases` | `studentId` | The handover, with term names and an `actorName` and `isViewer` on each next action |
| `get_handover_case` | `studentId`, `recordId` | One item of that list; a record outside it is 404 |

The viewer is fixed from the signed-in session when the server is built. No tool takes a viewer or role. A refused call returns `isError` with `{ statusCode, message }`.

**MCP endpoint:** `POST /api/mcp` (Streamable HTTP, stateless, JSON responses), for advisors in the advising system with the usual bearer token. `GET` and `DELETE` are 405. A client such as MCP Inspector can connect with an `Authorization` header.

**Questions:** `POST /api/students/:id/advisor-handover/questions` with `{ question }` (1-500 characters) returns `{ answered, answer, sources: [{ recordId, label, link }] }`. The server reads the cases through the MCP tool, sends them to the model, and keeps only cited records that the tool returned; links are built on the server. An answer citing no real record is replaced by "The handover records don't answer that question." A cited record does not prove every sentence of an answer, so the page asks the advisor to check it. With no open cases the model is not called. Model failures are 503; the case list and summary do not depend on the model.

**What the model receives:** the question, today's Cairo time, advisor and student names, and for each case its type, summary, term, status, amount, submitter, deadline, who can act, and up to five blocking issues with their total. No email address, GPA or student number; bachelor-project eligibility details are withheld.

**Model adapter** (`server/src/services/advisorLanguageModel.js`), shared with the schedule suggestions: `generate({ system, prompt, timeoutMs })` resolves to a JSON string and throws `statusCode: 503` otherwise. It calls OpenRouter with `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (comma-separated, in order; default `nvidia/nemotron-3.5-super-vl:free`, then `nvidia/nemotron-3-ultra-550b-a55b:free`) and, for tests, `OPENROUTER_API_BASE`. Free models are limited to 20 requests a minute and 50 a day across the account (1000 a day after buying $10 of credits), and their providers may log prompts, so use demo data only.

**Screens:** the handover page adds a counted summary, urgency ordering and a question box. The advisor overview lists unread assignment notifications under "New handovers", only for students still assigned; opening one from there marks it read. The student record has a "Handover" button for the current advisor, so it stays reachable afterwards.
