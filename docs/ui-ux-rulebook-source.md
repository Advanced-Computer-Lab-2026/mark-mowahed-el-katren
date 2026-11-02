For your GUC University Schedule Management System, I recommend establishing a single UI/UX rulebook that all 10 members must follow.

Because every member is working on different features, the biggest risk is ending up with 10 different designs: different buttons, tables, spacing, navigation, and error messages.

Your rubric allocates 80 marks to UI/UX and another 20 marks to smooth app flow, so these rules should be treated as project requirements, not optional styling preferences.
UI/UX Rulebook — Sprint 2
Where your 100 marks come from





UX 60


UI 20


App flow 20




Highest-priority areas
Information architecture	20 marks
Design for errors	10 marks
Professional appearance	10 marks
UI consistency	10 marks
Sprint 1 regression	20 marks


1. Information Architecture — 20 marks
This is your highest-weighted UX criterion. The rubric specifically mentions proper information layout, avoiding excessive whitespace, eliminating random buttons, and correctly constructed menus.

Mandatory rules:
- Every page must have a clear title and an understandable purpose.
- Use the same application layout: sidebar, header, content area, and optional contextual panels.
- Group related information into meaningful sections or cards.
- Place the main action where users expect it, preferably near the page title or at the end of its associated form.
- Never scatter unrelated actions throughout a page.
- Organize navigation by user role: Student, Advisor, Coordinator, and Admin.
- Use tables for collections of requests, schedules, transactions, and records.
- Use appropriate whitespace between sections, but avoid large empty areas without a purpose.
- Keep navigation menus concise and logically grouped.
Example: Advisor dashboard

Illustrative layout

University System

 Overview

 Schedules

 Requests

 Students


Advising Requests

Review pending requests



12
Pending


8
Completed



Recent requests
Student 1001

Pending


Student 1002

Approved


Student 1003

Under review




All members should reuse this overall layout structure rather than independently designing different navigation systems.
2. Feedback and Responsiveness — 5 marks
Every user action should produce visible feedback.
Action	Required feedback
Clicking Save	Loading state, then success or error message
Submitting a request	Confirmation that submission succeeded
Loading data	Skeleton or loading indicator
Clicking a disabled button	Explain why the action is unavailable
No records found	Meaningful empty-state message
Backend error	Friendly error with a retry option

Rule: Never allow a user to click a button and wonder whether anything happened.

For example, after requesting extra hours, display "Extra-hours request submitted successfully" and update the request status.
3. Navigation is Reversible — 5 marks
Your rubric explicitly states do not rely on the browser's Back button and indicates a one-mark penalty per non-reversible page.

Every page must have a clear way to return to its parent page.
Requests

Request #1042

Extra-Hours Request Details

Student request overview and decision history
Navigation example

The required behavior is simple: a user must be able to open a request, inspect its details, and return to the request list without getting lost. Ideally, preserve the search terms and filters they were using.

For forms, Cancel must work, and navigating away with unsaved changes should trigger a warning.
4. Learnability — 5 marks
A first-time user should understand the interface without needing an explanation from a developer.

Use descriptive labels such as Submit Extra-Hours Request rather than vague names like "Process" or "Execute."

Navigation labels must use terms matching the university's actual processes. Forms should provide hints for unusual inputs, and icons that are not universally understood must have accompanying labels or tooltips.
5. Visibility — 5 marks
Users should always understand their current location and the status of their actions.
Consistent status indicators
Pending

Approved

Rejected

Under Review


Use both text and visual indicators; don't rely on color alone.
All members must reuse the same labels, colors, and status components for equivalent states. The schedule and request workflows should clearly communicate what the user can do next.
6. Efficiency — 5 marks
Minimize unnecessary steps and repetitive work.

A student should not need to navigate through five pages to see their schedule. An advisor should be able to filter requests by status and student. Tables should support searching, filtering, and pagination when the data size requires it.

Prefer completing related tasks on a single logical page, but don't overload that page with every possible action.
7. Design for Errors — 10 marks
This deserves special attention because it accounts for twice as many marks as several other UX criteria.

Every form must implement:
- Required-field validation.
- Clear errors displayed next to the relevant field.
- Validation before submitting to the backend.
- Server-side validation even when frontend validation exists.
- Prevention of duplicate submissions.
- Confirmation before destructive or irreversible actions.
- Preservation of entered values when a submission fails.
- User-friendly errors instead of raw server messages.
- Recovery options where possible.
Example: Student course selection
Course

Preferred tutorial slotChoose a slot

Submit Selection
For your university system, make sure you correctly handle timetable clashes, unavailable slots, duplicate requests, ineligible courses, invalid extra-hours applications, and payment failures. These are examples of errors that should produce useful, specific messages.
8. Satisfaction — 5 marks
The application should feel polished and predictable.

Avoid unexpected page refreshes, layout shifts, overly long forms, unnecessary modal popups, and cluttered dashboards. Use calm, professional colors and consistent feedback.

Small details matter here: readable text, smooth loading states, sensible form spacing, and interfaces that work at normal browser zoom.
9. UI Elements and Professional Appearance — 20 marks
I strongly recommend using a common design system.
Proposed shared design tokens

Primary

#15324F


Accent

#2878B5


Surface

#F5F7FA


Success

#21805C


Danger

#C04747



Component standards
Element	Recommended standard
Font	Inter or a consistent system sans-serif
Body text	14–16px
Page titles	24–30px
Spacing	8px spacing system
Buttons	Consistent heights and variants
Border radius	6–10px
Tables	Consistent headers, spacing, and row actions
Inputs	Visible labels, consistent height and validation
Icons	One icon library, such as Lucide
Responsive layout	Desktop-first, also usable on tablet and mobile


These are recommended engineering standards, not exact sizes or colors prescribed by the rubric.

With React, I would have the team use shared components such as AppLayout, PageHeader, DataTable, StatusBadge, ConfirmDialog, FormField, EmptyState, and LoadingState.

The team must not independently recreate these components for every feature.
10. Smooth App Flow — 20 marks
The rubric states that up to 20 marks can be lost when previously implemented Sprint 1 requirements stop working, with one mark per nonworking requirement.

This means regression testing must be part of your Sprint 2 acceptance process.

For example, test the complete flow of signing in as a student, viewing a schedule, requesting a change, having an advisor process the request, and confirming the updated result is reflected correctly.

Also verify permissions. A student should not see Coordinator-only actions, and hiding a button is not a substitute for checking authorization in the backend.

Final evaluation checklist for all 10 members
I would have your Scrum Master use this checklist before approving any frontend pull request.
UI/UX Pull Request Checklist

0/12



[ ] Shared layout

Page uses the approved sidebar, header, spacing and typography.


[ ] Clear hierarchy

Page title, sections and primary actions are easy to find.


[ ] Responsive layout

No overlapping elements or unintended horizontal scrolling.


[ ] Reversible navigation

Back, Cancel or breadcrumbs allow safe navigation.


[ ] Loading and feedback

Every meaningful action shows progress and outcome.


[ ] Empty states

Empty tables and unavailable records have useful messages.


[ ] Form validation

Invalid entries show clear, actionable errors.


[ ] Destructive actions

Delete, reject and irreversible operations use confirmation.


[ ] Consistent components

Buttons, tables, dialogs and statuses use shared components.


[ ] Role-based access

Pages and actions respect authorization on frontend and backend.


[ ] Working integration

Frontend, backend and database behave correctly together.


[ ] Sprint 1 regression

Existing requirements still pass their tests.


Reset Copy checklist