# Team ownership

## Active Sprint 2 assignment

Provided by the team on 2026-11-03. Member numbers 1-10 are the current Sprint 2 identifiers; do not infer a mapping to historical 1A-5B identifiers. Requirement ownership does not imply exclusive ownership of shared components, files, or screens.

Validated against functional-requirements.csv: all 82 Sprint 2 requirements are assigned exactly once, totaling 220 marks. Each member's full requirement text is in [sprint-2-requirements.md](sprint-2-requirements.md).

**Handover, 2026-11-06:** Member 1 took over the remaining work on Member 6's requirements (72, 83, 85, 87, 90, 96, 97, 100, 102), starting from Member 6's branch `Feature/Extra-requests-and-financial-management` merged into `feat/member-6-extra-hours`. The table below still shows the original allocation.

**Swap requests:** the shared model and route split in [swap-request-contract.md](swap-request-contract.md) were agreed with Member 4 on 2026-11-07. Member 4's Reqs 35 and 37 and Member 1's Reqs 38 and 39 (2026-11-11) are built against it; Member 5's Req 36 is not built yet.

| Member | Main responsibility | Requirements | Count | Marks |
|---|---|---|---|---|
| 1 | Advising & Schedule Validation | 24, 38, 39, 62, 70, 74, 75, 79 | 8 | 22 |
| 2 | Mandatory Courses & Removal Requests | 59, 60, 63, 64, 65, 66, 67, 68 | 8 | 19 |
| 3 | Slot Assignment & Schedule Review | 76, 77, 78, 80, 82 | 5 | 20 |
| 4 | Schedule Swaps & Coordinator Dashboard | 35, 37, 118, 119, 122, 124, 125, 126 | 8 | 22 |
| 5 | Notifications & Request History | 36, 84, 95, 117, 120, 121, 123 | 7 | 19 |
| 6 | Extra-Hours Requests & Financial Management | 72, 83, 85, 87, 90, 96, 97, 100, 102 | 9 | 24 |
| 7 | Advisor Slot Changes & Comparisons | 41, 42, 43, 44, 45, 46, 47, 48 | 8 | 24 |
| 8 | Electives, Schedule Processing & Exit Exams | 40, 69, 71, 73, 81, 92, 103, 108, 115 | 9 | 22 |
| 9 | Payments, Receipts & Financial Reports | 86, 88, 91, 93, 94, 98, 99, 101, 127 | 9 | 24 |
| 10 | Graduation Plans & Calendar Integration | 104, 105, 106, 107, 109, 110, 111, 112, 113, 114, 116 | 11 | 24 |

**Extra features (2026-12-07):** pairs and tasks are in [extra-features-team-plan.md](extra-features-team-plan.md). Member 5 took over the shared model adapter from Member 10. What teammates need to do after Member 5's work: [advisor-handover.md](advisor-handover.md#for-teammates-2026-12-08).

## Cross-member dependencies from the CSV

The supplied dependency screenshot is incomplete relative to the CSV: it omits Member 8 depending on Member 1 through Req 73 -> 62 and Req 73 -> 70. The full cross-member list below is mechanically derived from the CSV Depends on column. Sprint 1 dependencies and same-member dependencies are excluded. "None" means no cross-member Sprint 2 dependency recorded in that column, not technical independence.

| Member | Depends on members | Requirement connections (dependent -> prerequisite) |
|---|---|---|
| 1 | None recorded | None recorded |
| 2 | None recorded | None recorded |
| 3 | 1 | 76 -> 75; 77 -> 75 |
| 4 | None recorded | None recorded |
| 5 | 3 | 84 -> 82; 95 -> 82 |
| 6 | None recorded | None recorded |
| 7 | 1 | 41 -> 39; 42 -> 39; 43 -> 39 |
| 8 | 1 | 69 -> 70; 73 -> 62; 73 -> 70; 81 -> 79 |
| 9 | 6 | 86 -> 83; 93 -> 90; 94 -> 90; 98 -> 90; 99 -> 97; 101 -> 100 |
| 10 | 6 | 104 -> 102; 105 -> 102; 106 -> 102; 107 -> 102 |

## Dependency caveat: verify business semantics

The CSV dependency column contains apparent numbering inconsistencies. These are preserved, not silently corrected. For example, Req 41 is slot-change request history but points to Req 39 (whole-schedule swap withdrawal), while Req 40 creates a slot-change request. Reqs 104-107 (graduation-plan operations) point to Req 102 (financial reversal), while Req 103 creates a graduation plan. Req 39 (whole-schedule swap withdrawal) points to Req 79 (draft validation), which is unrelated. Req 74 (saving an advising draft) points to Req 26 (deleting offerings and sessions); the only real link is that drafts must survive a deleted offering or session, recorded in [architecture.md](architecture.md). Confirm corrected dependency semantics with the team before using the table as an implementation or merge order.

Practical integration also requires shared schemas, route contracts, validation rules, event/notification contracts and state transitions. A member marked independent still consumes existing services and may need coordination.

## Integration and redesign ownership

- Implement vertical slices against current shared schemas and routes. Coordinate contract changes with affected requirement owners.
- Shared components and role workspaces can serve multiple members; do not create one screen or navigation entry per member or requirement.
- Establish one shared UI foundation and reference screens during redesign. Shared UI reviewer ownership is still to be assigned.
- Integrate small working changes regularly and test complete cross-role journeys.
- See [architecture.md](architecture.md) for integration contracts and [verification.md](verification.md) for historical evidence.

## Historical Sprint 1 allocation

The previous 1A-5B allocation applied to Sprint 1 and is superseded for Sprint 2. It is not a current file-ownership constraint. The original table and merge pipeline remain in Git history. It included 60 and 88 despite their Sprint 2 classification and omitted Sprint 1 items 61 and 89; those historical discrepancies do not override the active assignment above.

## Extra-hours handoff documents (2026-11-06)

The current [extra-hours integration agreement](extra-hours-contract.md) replaces the phase diary and contains a per-member handoff table. Members 1/2/3/5/8/9/10 have direct academic, schedule, notification, settlement or graduation integration work. Members 4/7 need the dashboard and schedule-edit boundaries. All frontend owners follow [the UI agreement](../design/ui-ux-agreement.md): light only, compact Your work disclosures, no duplicate navigation, and term-first advising schedules. This documentation update records dependencies; it does not change assignments or claim teammate sign-off.
