# Sprint 2 requirements

Generated from the "Functional Requirements" sheet of [project-requirements.xlsx](project-requirements.xlsx) for easy reading and searching. If the two differ, the workbook wins. Owners come from [team-ownership.md](team-ownership.md).

"Rules" is the workbook's "Extra comments / Advising rules you MUST follow" column, so treat it as part of the requirement. "Depends on" is copied exactly, and some of its numbers look wrong: read the dependency caveat in team-ownership.md before relying on one.

## Member 1: Advising & Schedule Validation

8 requirements, 22 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 24 | 16, 23 | Administrator | duplicate course offerings from a selected previous Winter, Spring or Summer term into a target academic term | The Administrator selects the source academic year and season and an existing target term. The system copies the offered courses, assigned instructors, eligible major and semester groups, and lecture, tutorial and lab group structures including their days, times, rooms and maximum capacities. Every copy is created as an unpublished draft in the target term. Do not copy enrolled students, assigned-student counts, remaining-capacity values, schedule assignments, swap or change requests, publication status or activity history. Recalculate remaining capacity from the copied maximum capacity, flag room or instructor conflicts, and skip rather than overwrite any course offering that already exists in the target term. The Administrator must review and publish the copied offerings before scheduling uses them. | 2 |
| 38 | 34 | Normal Student | view my submitted or completed whole-schedule swap requests, their group details and statuses | Statuses are Open, Completed, Withdrawn and Expired. | 2 |
| 39 | 16, 32, 79 | Normal Student | withdraw my own open whole-schedule swap request | A completed, withdrawn or expired request cannot be withdrawn. | 2 |
| 62 | 52, 58 | Advisor / Coordinator | create an open draft schedule for an advising student | Display any submitted scheduling preferences while the draft is created. Preferences are optional and their absence does not block schedule creation. | 4 |
| 70 | 61, 62 | Advisor / Coordinator | view the other courses an advising student is eligible to take in the selected term | Exclude completed courses, courses with unmet prerequisites and courses not offered in the selected season. Eligibility follows the student's semester progression and published course offerings. | 2 |
| 74 | 26,61 | Advisor / Coordinator | save an advising student's incomplete schedule as a draft and continue editing it later |  | 4 |
| 75 | 70 | Advisor / Coordinator | select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities |  | 4 |
| 79 | 62, 70, 75 | Advisor / Coordinator | view all validation issues in a draft schedule before processing it | Validation covers missing mandatory courses, missing required slots, prerequisites, unpublished offerings, timetable clashes, capacity and allowed or approved credit hours. | 2 |

## Member 2: Mandatory Courses & Removal Requests

8 requirements, 19 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 59 | 58,61 | Advisor / Coordinator / Administrator | view an advising student's advising reason, system-calculated credit-hour allowance, schedule status and bachelor-project eligibility | Advising reasons are probation, more than two failed courses in a season, unattended courses, undeclared CS or DMET major, or transfer from another major/university. Standard allowances are 34 hours for semesters 3-4, 30 for semesters 5-6, 28 for semester 7, and 24 from semester 8 onward. On the GUC scale, probation is GPA 3.70 or above; probation students receive 25% less hours than normal student (any decimal points to be rounded up) hours and cannot receive an increase. Workflow status is calculated automatically from the student's draft, pending approvals, settlement decision and processing actions; it is not manually selected by an Advisor. Bachelor-project eligibility requires completion of all courses from semesters 1-6 and all English courses including RPW. A student with only one or two failed courses from semesters 1-6 remains eligible if all English courses including RPW are complete. | 3 |
| 60 | 58 | Advisor / Coordinator | add the bachelor project to an eligible student's schedule and select whether it will be taken in Winter or Spring | A bachelor student may take up to four courses with the project: at most two core courses and two humanities. Humanities are German courses, Seminar, Introduction to Management and Project Management. These courses are treated as extra hours and follow the extra-hours approval and payment flow. | 4 |
| 63 | 60, 61 | Advisor / Coordinator | select the mandatory courses to include in an advising student's schedule | Mandatory courses are selected before other courses and consume the student's available credit hours. If mandatory courses consume all allowed hours, no other course may be added without approved extra hours. | 2 |
| 64 | 60 | Advisor | request the removal of a mandatory course and provide the reason | Valid cases include an incorrect mandatory designation due to first- or second-makeup eligibility, or deferral when the student completed more than 157 hours or would otherwise take restricted pairs of CS, Math or Physics courses in the same term. Students always receive a first makeup. A second makeup is available only when the student has one or two failed courses. | 2 |
| 65 | 63 | Coordinator | view a list of mandatory-course removal requests |  | 2 |
| 66 | 64 | Coordinator | search mandatory-course removal requests using a student ID, course code or Advisor's name or GUC email |  | 2 |
| 67 | 64 | Coordinator | filter mandatory-course removal requests by Advisor, request status and submission date |  | 2 |
| 68 | 64, 65, 66 | Coordinator | view and select a mandatory-course removal request from the displayed search or filter results to open its details |  | 2 |

## Member 3: Slot Assignment & Schedule Review

5 requirements, 20 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 76 | 75 | Advisor / Coordinator | assign a student's lecture, tutorial and lab slots for a selected course | The action must prevent overlapping slots and must update remaining capacity atomically so two users cannot take the same final seat. | 4 |
| 77 | 75 | Advisor / Coordinator | change a student's assigned lecture, tutorial or lab slot | The action must prevent overlapping slots and must update remaining capacity atomically so two users cannot take the same final seat. | 4 |
| 78 | 61 | Advisor / Coordinator | remove a student's assigned lecture, tutorial or lab slot | The action must prevent overlapping slots and must update remaining capacity atomically so two users cannot take the same final seat. | 4 |
| 80 | 78 | Advisor / Coordinator | mark a completed and valid advising schedule as Ready for Student Review | The action is allowed only when every required course and lecture, tutorial and lab slot is assigned and no blocking validation issue remains. It gives the Advising Student read-only access to the completed schedule and enables pre-processing slot-change requests. | 4 |
| 82 | 80 | Advisor / Coordinator | reopen a processed advising schedule and provide a reason | Reopening returns the schedule to Draft status and hides it from the student until it is completed, validated and marked Ready for Student Review again. A reason is required. | 4 |

## Member 4: Schedule Swaps & Coordinator Dashboard

8 requirements, 22 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 35 | 31,34 | Normal Student | submit a whole-schedule swap request by selecting one or more desired group numbers before the deadline | The system auto-populates the student's current group number and complete current schedule from the processed record; the student cannot edit them. The student selects one or more eligible desired groups and may have only one active swap request. | 2 |
| 37 | 35 | Normal Student | complete an eligible open whole-schedule swap request and move into the requester's current group | Immediately before completion, revalidate the deadline, request status, desired-group membership, exact subject match, term and both processed schedules. Then atomically exchange the two students' group assignments and every lecture, tutorial and lab slot. Do not apply a partial swap or change either student's registered subjects. Only the first valid completion may succeed. | 2 |
| 118 | 53 | Advising Student | receive a warning email after remaining on probation for two consecutive semesters | The email is sent to the student's GUC email after the second consecutive probation semester. It warns that if the student does not leave probation in the following semester, the student may be exposed to termination from the university. | 2 |
| 119 | 5 | Advisor | receive notifications when I am assigned an advising student or when an assigned student submits or withdraws a slot-change request |  | 2 |
| 122 | 1 | Coordinator | view a pending-work dashboard showing every student's workflow status, blocking step and requests awaiting action, grouped by student type, request type and Advisor | Statuses are system-derived from completed actions and cannot be manually overwritten by an Advisor. The dashboard includes open and completed normal-student group swaps and advising-student draft, review, change-request, approval, settlement and processing states. | 2 |
| 124 | 122 | Coordinator / Administrator | filter the schedule activity history by action type and date range |  | 4 |
| 125 | 122 | Coordinator / Administrator | search the schedule activity history using a student ID or staff member's name or GUC email |  | 4 |
| 126 | 122 | Coordinator / Administrator | export the displayed schedule activity history |  | 4 |

## Member 5: Notifications & Request History

7 requirements, 19 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 36 | 30, 31 | Normal Student | view open whole-schedule swap requests that I am eligible to complete | A request is visible only when the viewer's current group is one of the requester's desired groups, both students have the exact same registered course-code set and term, and both schedules are processed. Show the requester's current group, complete schedule and desired group options, but do not reveal the requester's identity. | 2 |
| 84 | 82 | Coordinator | view all extra-hours requests and their details | Each request shows the student, requesting Advisor, requested courses and hours, eligibility checks, itemized cost, Coordinator decision, settlement status and submission date. | 2 |
| 95 | 82 | Advising Student / Advisor / Coordinator | view the status and decision history of an extra-hours request | The history shows the Coordinator decision and whether the request is Awaiting Payment Choice, Paid, Deferred to Next Installment, Failed, Cancelled or Refunded. | 3 |
| 117 | 5 | Normal Student / Advising Student | receive notifications about open or completed group-based schedule swaps, advising schedule review and slot-change decisions, schedule processing or reopening, extra-hours decisions, payments, deferred charges, refunds, graduation-plan decisions and exit-exam decisions | Only events relevant to the student's type and own requests are sent. | 4 |
| 120 | 5 | Coordinator | receive notifications when a graduation plan is submitted or when an exit-exam, mandatory-course removal, extra-hours or financial-reversal request requires action |  | 2 |
| 121 | 6 | Advisor / Coordinator | receive reminders before the advising deadline for assigned schedules that remain open |  | 4 |
| 123 | 1 | Coordinator / Administrator | view the automatically recorded history of schedule processing and reopening actions | The system records entries automatically. From a selected student's advising details, show that student's history; from the global history page, show all advising students. Each entry shows the student ID, action, schedule version, staff member's full name, GUC email and role, date and time, and reopening reason when applicable. | 2 |

## Member 6: Extra-Hours Requests & Financial Management

9 requirements, 24 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 72 | 61 | Advisor / Coordinator | remove a non-mandatory course from an advising student's draft schedule |  | 4 |
| 83 | 72 | Advisor | request extra credit hours for an advising student and specify the courses and requested hours | Probation students cannot receive extra hours. Other students may not exceed 34 total hours. A student not graduating within one year may add at most three hours above the standard allowance. A student graduating within one year may add hours up to the 34-hour maximum. Repeated-course hours cost EGP 1,000 each; new-course hours cost EGP 800 each. | 2 |
| 85 | 83 | Coordinator | search extra-hours requests using a student ID |  | 2 |
| 87 | 83 | Coordinator | approve or reject an extra-hours request and provide a response note | Approval confirms the eligibility rules and itemized cost, then makes the request available for the student to settle. Approval alone does not activate the extra hours or add the courses to the usable schedule. | 2 |
| 90 | 87 | Advising Student | choose to pay an approved extra-hours request now or add its amount to my next university installment | The request remains Awaiting Payment Choice until one option is confirmed. | 2 |
| 96 | 90 | Advisor | withdraw an extra-hours request before Coordinator approval | An approved, rejected, paid or deferred request cannot be withdrawn. Approved requests use the cancellation or refund flow. | 2 |
| 97 | 90 | Advising Student | view my extra-hours payment and deferred-charge history including each record's settlement option and status |  | 2 |
| 100 | 97 | Coordinator / Administrator | filter extra-hours financial records by date, settlement option and status |  | 4 |
| 102 | 100 | Coordinator / Administrator | refund a paid extra-hours charge or cancel an unpaid deferred charge for an eligible cancelled request | A paid amount is refunded to the student's wallet and cannot be refunded twice. An unpaid deferred charge is removed from the next installment without crediting the wallet. In both cases, revoke the related extra hours and unapplied schedule additions and retain the reversal history. | 4 |

## Member 7: Advisor Slot Changes & Comparisons

8 requirements, 24 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 41 | 39 | Advising Student | view my slot-change requests, their statuses and the Advisor or Coordinator response | Statuses are Pending, Approved, Rejected and Withdrawn. The response identifies any approved replacement slot. | 2 |
| 42 | 39 | Advising Student | withdraw my pending slot-change request | Only a Pending request may be withdrawn. A request that has already been approved, rejected or withdrawn cannot be withdrawn again. | 2 |
| 43 | 39 | Advisor / Coordinator | view a list of advising-student slot-change requests | An Advisor sees requests from assigned advising students. A Coordinator may see all advising-student requests. | 2 |
| 44 | 42 | Advisor / Coordinator | search advising-student slot-change requests using a student ID, student name or course code |  | 4 |
| 45 | 42 | Advisor / Coordinator | filter advising-student slot-change requests by request status, Advisor, course and submission date |  | 4 |
| 46 | 42, 43, 44 | Advisor / Coordinator | view and select an advising-student slot-change request from the displayed search or filter results to open its details |  | 2 |
| 47 | 45 | Advisor / Coordinator | compare the student's current slot with available alternatives, remaining seats and timetable clashes |  | 4 |
| 48 | 46 | Advisor / Coordinator | approve or reject an advising-student slot-change request and provide an optional response note | Approval selects the exact replacement slot. Revalidate capacity and timetable clashes, then update the completed schedule and both slot capacities atomically so the same final seat cannot be assigned twice. The schedule remains Ready for Student Review until all pending requests are resolved and it is processed. | 4 |

## Member 8: Electives, Schedule Processing & Exit Exams

9 requirements, 22 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 40 | 30, 32 | Advising Student | request a change to one assigned lecture, tutorial or lab slot in my completed schedule before it is processed and include an optional preference note | This action is available only while the completed schedule is Ready for Student Review and before the advising deadline. The request identifies the course, component type and current slot. The preference note may mention a preferred group or day. The student cannot directly change the slot. | 2 |
| 69 | 70 | Coordinator | approve or reject a mandatory-course removal request and provide a response note | Approval removes the course from the mandatory list and any unprocessed draft schedule. Rejection leaves it mandatory. | 2 |
| 71 | 69 | Advisor / Coordinator | add an eligible non-mandatory course to an advising student's draft schedule |  | 4 |
| 73 | 62, 70 | Advisor / Coordinator | view the selected, allowed, extra and remaining credit hours while building an advising student's schedule |  | 2 |
| 81 | 79 | Advisor / Coordinator | process a valid advising schedule | Processing finalizes the schedule. It is blocked while any slot-change request is Pending or while a required approval or payment choice remains unresolved. After processing, the student may view and download the final schedule but cannot submit a new pre-processing slot-change request. | 4 |
| 92 | 89 | Advising Student | confirm that the approved extra-hours amount will be added to my next university installment | Confirmation creates an outstanding deferred charge linked to the next installment and immediately activates the approved hours and courses. The amount must not also be charged to the wallet or gateway. | 2 |
| 103 | 53 | Advisor | create a graduation plan and assign every remaining course to the next Winter, Spring or Summer term | Every remaining course must be assigned. Course offering seasons and prerequisite order must be respected. Each term must remain within the student's standard or separately approved credit-hour limit. An approved exit exam may replace the single failed course covered by that approval. | 2 |
| 108 | 53 | Advisor | request an exit exam for an advising student who has exactly one remaining failed course that cannot be repeated before graduation | The request identifies the course and explains why it cannot be placed in the next Winter, Spring or Summer term, such as the course not being offered or no valid placement remaining. | 2 |
| 115 | 30 | Advising Student | view the status and Coordinator response for an exit-exam request submitted for me |  | 2 |

## Member 9: Payments, Receipts & Financial Reports

9 requirements, 24 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 86 | 83 | Coordinator | filter extra-hours requests by requesting Advisor, Coordinator decision, settlement option and settlement status |  | 2 |
| 88 | 86 | Advising Student | view a Coordinator-approved extra-hours request with its courses, credit hours, price per hour, subtotals and total cost |  | 2 |
| 91 | 88, 89 | Advising Student | choose my wallet or a third-party payment gateway and pay the approved extra-hours amount now | Wallet payment requires a sufficient balance; split payments are not required. The gateway is a sandbox, and the platform must not store card numbers, CVVs or gateway passwords. Apply the approved hours and courses only after successful payment. | 2 |
| 93 | 90 | Advising Student | retry a failed or cancelled third-party gateway payment |  | 2 |
| 94 | 90, 91 | Advising Student | view and download a payment receipt or deferred-payment confirmation | A paid receipt includes the payment method and transaction reference. A deferred-payment confirmation includes the related installment, amount due and confirmation date and must not be labelled as a paid receipt. | 2 |
| 98 | 90, 91 | Coordinator / Administrator | view a list of extra-hours financial records | Each record shows the student, request, amount, settlement option, transaction or deferred-charge reference, relevant date and status. | 2 |
| 99 | 97 | Coordinator / Administrator | search extra-hours financial records using a student ID, request ID, transaction reference or deferred-charge reference |  | 4 |
| 101 | 100 | Coordinator / Administrator | view and select an extra-hours financial record from the displayed search or filter results to open its details |  | 4 |
| 127 | 99 | Coordinator / Administrator | export filtered extra-hours financial records |  | 4 |

## Member 10: Graduation Plans & Calendar Integration

11 requirements, 24 marks.

| Req | Depends on | As a | I should be able to | Rules | Marks |
|---|---|---|---|---|---|
| 104 | 102 | Advisor | update a graduation plan that I created while it is still a draft | A submitted plan cannot be updated. | 2 |
| 105 | 102 | Advisor | delete a graduation plan that I created while it is still a draft | A submitted plan cannot be deleted. | 2 |
| 106 | 102 | Advisor | save an unfinished graduation plan as a private draft | A draft is visible only to the Advisor who created it. It is not visible to the Coordinator, student or other Advisors until submitted. | 2 |
| 107 | 102 | Advisor | submit a finalized graduation plan | Submission is allowed only when every remaining course is assigned to the next Winter, Spring or Summer term, or when the only unassigned failed course has an approved exit-exam request. The submitted plan becomes read-only while awaiting the Coordinator's decision. | 2 |
| 109 | 107 | Coordinator | approve or reject an exit-exam request and provide a response note | Approval allows the course to be represented by an exit exam in the graduation plan. Rejection requires the Advisor to place the course in a valid term before submitting the plan. | 2 |
| 110 | 106 | Advisor / Coordinator | view submitted graduation plans and their statuses | An Advisor sees plans they submitted. A Coordinator sees all submitted plans. Private drafts remain visible only to their creating Advisor. | 2 |
| 111 | 109 | Coordinator | filter submitted graduation plans by status, Advisor and submission date | Private drafts are excluded because they are visible only to their creating Advisor. | 2 |
| 112 | 109 | Coordinator | search submitted graduation plans using a student ID or Advisor's name or GUC email |  | 2 |
| 113 | 109 | Coordinator | accept or reject a submitted graduation plan and provide a response note | Acceptance confirms that the student can complete the remaining graduation requirements within one year. Rejection returns the plan to its creating Advisor as a private draft that can be corrected and resubmitted. | 2 |
| 114 | 112 | Advising Student | view my accepted graduation plan | The plan becomes visible to the student only after Coordinator acceptance. | 2 |
| 116 | 1 | Normal Student / Advising Student | connect my account to a supported third-party calendar using OAuth and synchronize my processed schedule | Support at least one provider, such as Google Calendar or Microsoft Outlook Calendar. The platform must not request or store the calendar password. Create recurring events for the teaching period using the university timezone. Each event includes course code and name, slot type, time, room and instructor when available. | 4 |
