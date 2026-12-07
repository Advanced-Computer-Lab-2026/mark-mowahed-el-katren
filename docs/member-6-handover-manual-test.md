# Member 6 — advisor handover test and presentation guide

Tested on 7 December 2026 on branch `feat/member6-advisor-handover`. Member 6 supplies the live handover data, access checks and source links. Member 5 consumes the service for MCP and assistant Q&A. See [the integration contract](advisor-handover.md).

## Run the evaluation database

Open two PowerShell terminals from the repository root. Use a prepared evaluation database. Start it without resetting it.

~~~powershell
cd server
npm.cmd run evaluation:start
~~~

~~~powershell
cd client
$env:VITE_API_URL = "http://127.0.0.1:5002/api"
npm.cmd run dev -- --port 5173 --strictPort
~~~

Open http://localhost:5173. Use separate browser profiles for Mina and Omar. All fixture passwords are `Password123!`.

| Person | Evaluation login | Use |
|---|---|---|
| Mina | mina.coordinator@guc.edu.eg | Reassign Maya and decide her request |
| Omar | omar.advisor@guc.edu.eg | Receive and inspect the handover |
| Salma | salma.advisor@guc.edu.eg | Original advisor in the prepared evaluation data |
| Ahmed | ahmed.advisor@guc.edu.eg | Submitting advisor on Maya's seeded pending request |
| Maya | maya.hany@student.guc.edu.eg | Student ID 66-32341 |

## Live walkthrough

1. **Check the starting state as Mina.** Open Advisor assignments and locate Maya by ID. Record her current advisor. Open her extra-hours requests and locate the **pending** Winter 2029/2030 request for CPS 402, two hours at EGP 800 each. Verify Ahmed is the submitter. Prior demonstrations may have consumed this case. If so, use another pending request and write down its student, creator and cost first.
2. **Reassign.** In Advisor assignments choose **Change** beside Maya and select Omar. If Omar is already assigned, use another active advisor and sign in as that advisor for the following steps.
3. **Open the handover as Omar.** From the new assignment notification, choose **Open handover**. Verify the student's name and ID and the previous/current advisor. Copy the page URL for the access test.
4. **Inspect the extra-hours case.** Find CPS 402. Expect EGP 1,600, a coordinator decision and Ahmed as the advisor who can withdraw. Follow the source link and compare the record. Return to the handover using the saved URL.
5. **Inspect schedules separately.** Maya also has a Winter 2032/2033 draft. Find that term's schedule card, expand its issues, and compare them with the linked draft. Deadlines use Cairo time. Each term and each request has its own record.
6. **Test a live decision if you intend to consume this fixture.** As Mina approve Maya's pending request with a note. As Omar choose **Refresh handover**. Expect Awaiting Payment Choice and a student settlement action. Approval consumes the pending test case and persists in the evaluation database.
7. **Check revocation and restore the assignment.** As Mina change Maya back to her original advisor. As Omar refresh or reopen the saved URL. Expect an access error and no case cards. Returning the assignment creates history and notifications. It does not reverse an approved request.

## Additional acceptance checks

| Case | Manual check | Expected |
|---|---|---|
| Empty handover | Assign an advising student who has no open visible cases | Student identity and “No outstanding cases” |
| Mandatory removal | Assign a student with a pending mandatory-course removal, such as Adam in a fresh evaluation seed | Course code, coordinator decision and a link to the student's removal details |
| Slot change | Open a student with a pending request owned by the viewing advisor | Advisor/coordinator decision and student withdrawal; a request owned by another advisor is omitted |
| Graduation plan | Open an assigned student whose draft belongs to the viewing advisor, then reassign to a different advisor | The owner's draft appears for its owner; the incoming advisor cannot see the old private draft or infer it from a count |
| Exit exam | Open a student with a pending exit exam, such as s2.exit in a fresh evaluation seed | Course and coordinator decision, linked to the student's graduation-plan workspace |
| Closed cases | Compare a paid request against the handover | The closed request is absent; the ordinary financial history still contains it |
| Non-advisor | Use Maya's session to call the handover endpoint | HTTP 403; a signed-out request returns 401 |
| Duplicate assignment | Try assigning the student to the current advisor again | Rejected; no second assignment notification |

## Verification evidence and limits

The production client build passed. A disposable MongoDB test exercised authenticated HTTP requests, coordinator reassignment and notification creation. It covered an empty handover, six case categories, private draft and slot-request filtering, duplicate assignment, payment-state changes, and loss of access after reassignment. Request state transitions in this test were written directly to isolated fixtures to exercise the handover reader.

Headless Chrome opened the destination from the generated notification using an authenticated advisor session. It verified the heading, five visible case cards, Ahmed's withdrawal action, EGP 1,600, refresh and navigation back to Students. The run used a local API and captured email. Clicking the notification in the live mailbox, following every source detail and completing the decision through Mina's UI are manual checks above. MCP and LLM behavior are separate Member 5 integration tests.

On the development machine the local regression harness is under the Git-ignored server/test directory. After a client build, run from server:

~~~powershell
$env:TEST_HANDOVER_BROWSER = "1"
node test/advisorHandover.local.mjs
~~~

Expected final output includes `Chrome handover page passed` and `HTTP handover checks passed`. The browser run requires Python Playwright and Chrome.
