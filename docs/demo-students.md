# Demo students

Created by `npm run demo` (`server/src/seed/seed-demo-students.js`) on its temporary database. Every password is `Password123!` and every email ends in `@student.guc.edu.eg`.

## How to use them

- **Odd semesters** take courses in **Winter 2027/2028** and **even semesters** in **Spring 2026/2027**. Choose that term when you create a draft; the others are closed or meant for other tests.
- **Normal students** (`.a` and `.b`) already have a processed schedule, in groups 1 and 2 of the same major, so they can test swaps. Group 3 is free.
- **Advising students** have no draft. Log in as the advisor in the table (`ahmed.advisor@guc.edu.eg`, and so on) to build one. Any advisor can open any advising student.
- **Known problem in the app:** the website has no way to add a failed or unattended (mandatory) course to a draft, so validation keeps blocking those students. To go from a draft to ready for review, use a `.transfer` student, or have a mandatory-course removal approved first.
- GPAs are set to fit each case; they aren't calculated from the transcript.
- Semesters 1 and 2 have no advising students, because the credit-hour allowance starts at semester 3. Semester 8 is the bachelor project, so its normal students have no schedule; its advising students can take earlier courses and electives.
- Every course has three lecture groups, and four tutorial and four lab groups if it has those hours.
- One tutorial group in each semester except 8 is full, to show what a full group looks like: semester 1: CHEMT 102 tutorial 1; semester 2: CSEN 202 tutorial 1; semester 3: CSEN 301 tutorial 1; semester 4: COMM 401 tutorial 1; semester 5: CSEN 501 tutorial 1; semester 6: CSEN 601 tutorial 1; semester 7: CSEN 701 tutorial 1; semester 9: CSEN 801 tutorial 1; semester 10: CSEN 1001 tutorial 1.

## Where this data needed a choice

- Two hours of a type are one weekly session, and a student is assigned a whole group. A course with 4 hours of a type (such as MATH 103) has groups that meet twice a week. 3 hours (PHYS 101) are one weekly and one every-other-week meeting, and 1 hour (EDPT 201) is one meeting every other week. Member 9's Winter 2029/2030 courses and the slot-change demo groups get the same extra meetings.
- `CSEN 1010` Seminar is a made-up code, because the sheet says "xxxx". The electives are the ten already in the catalogue, changed to 2 lecture and 2 tutorial hours in both seasons.
- DMET 901 is open to both majors, as in the sheet. DMET 502 has 6 hours; the sheet's semester 5 row says 0.

## Students

### Semester 1 (Winter 2027/2028)

Normal schedule: CS 8 courses, 34 hours; DMET 8 courses, 34 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem1.cs.a` | Omar Khaled | 71-10001 | Normal | CS | 2.49 | 0 | Schedule group 1 |
| `sem1.cs.b` | Mariam Saad | 71-10002 | Normal | CS | 2.23 | 0 | Schedule group 2 |
| `sem1.dmet.a` | Youssef Nader | 71-10003 | Normal | DMET | 2.48 | 0 | Schedule group 1 |
| `sem1.dmet.b` | Habiba Tamer | 71-10004 | Normal | DMET | 1.47 | 0 | Schedule group 2 |

### Semester 2 (Spring 2026/2027)

Normal schedule: CS 7 courses, 32 hours; DMET 7 courses, 32 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem2.cs.a` | Ali Sherif | 72-10005 | Normal | CS | 1.79 | 8 | Schedule group 1 |
| `sem2.cs.b` | Salma Fouad | 72-10006 | Normal | CS | 2.28 | 8 | Schedule group 2 |
| `sem2.dmet.a` | Mahmoud Ezzat | 72-10007 | Normal | DMET | 2.56 | 8 | Schedule group 1 |
| `sem2.dmet.b` | Nour Hisham | 72-10008 | Normal | DMET | 1.70 | 8 | Schedule group 2 |

### Semester 3 (Winter 2027/2028)

Normal schedule: CS 7 courses, 33 hours; DMET 7 courses, 33 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem3.cs.a` | Karim Wagdy | 73-10009 | Normal | CS | 2.68 | 15 | Schedule group 1 |
| `sem3.cs.b` | Laila Ashraf | 73-10010 | Normal | CS | 1.68 | 15 | Schedule group 2 |
| `sem3.dmet.a` | Hazem Ramy | 73-10011 | Normal | DMET | 1.57 | 15 | Schedule group 1 |
| `sem3.dmet.b` | Malak Essam | 73-10012 | Normal | DMET | 2.53 | 15 | Schedule group 2 |
| `sem3.probation` | Tarek Magdy | 73-10013 | Advising | CS | 3.85 | 13 | Probation, two failed courses: CHEMT 102 failed, CHEMP 102 failed. Advisor: Omar. Allowance 26 hours |
| `sem3.transfer` | Jana Osama | 73-10014 | Advising | DMET | 2.10 | 15 | Transfer, nothing failed. Advisor: Salma. Allowance 34 hours |
| `sem3.unattended` | Amr Helmy | 73-10015 | Advising | DMET | 2.90 | 14 | One unattended course: CHEMP 102 unattended. Advisor: Youssef. Allowance 34 hours |
| `sem3.failed` | Farida Sameh | 73-10016 | Advising | CS | 3.45 | 12 | Three failed courses in one season: CHEMT 102 failed, EDPT 201 failed, CHEMP 102 failed. Advisor: Ahmed. Allowance 34 hours |

### Semester 4 (Spring 2026/2027)

Normal schedule: CS 8 courses, 34 hours; DMET 8 courses, 34 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem4.cs.a` | Seif Hatem | 74-10017 | Normal | CS | 1.71 | 22 | Schedule group 1 |
| `sem4.cs.b` | Hana Gamal | 74-10018 | Normal | CS | 1.91 | 22 | Schedule group 2 |
| `sem4.dmet.a` | Adham Reda | 74-10019 | Normal | DMET | 1.79 | 22 | Schedule group 1 |
| `sem4.dmet.b` | Rana Mostafa | 74-10020 | Normal | DMET | 1.54 | 22 | Schedule group 2 |
| `sem4.probation` | Marwan Bassel | 74-10021 | Advising | CS | 3.85 | 19 | Probation, two failed courses: PHYS 202 failed, ENGD 301 failed. Advisor: Ahmed. Allowance 26 hours |
| `sem4.transfer` | Yara Ehab | 74-10022 | Advising | DMET | 2.10 | 22 | Transfer, nothing failed. Advisor: Mariam. Allowance 34 hours |
| `sem4.unattended` | Sherif Anis | 74-10023 | Advising | DMET | 2.90 | 21 | One unattended course: ENGD 301 unattended. Advisor: Omar. Allowance 34 hours |
| `sem4.failed` | Dina Labib | 74-10024 | Advising | CS | 3.45 | 18 | Three failed courses in one season: PHYS 202 failed, ENGD 301 failed, ELCT 201 failed. Advisor: Salma. Allowance 34 hours |

### Semester 5 (Winter 2027/2028)

Normal schedule: CS 6 courses, 28 hours; DMET 6 courses, 28 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem5.cs.a` | Mostafa Kamel | 75-10025 | Normal | CS | 1.50 | 30 | Schedule group 1 |
| `sem5.cs.b` | Aya Barakat | 75-10026 | Normal | CS | 2.09 | 30 | Schedule group 2 |
| `sem5.dmet.a` | Ziad Selim | 75-10027 | Normal | DMET | 1.92 | 30 | Schedule group 1 |
| `sem5.dmet.b` | Nada Fikry | 75-10028 | Normal | DMET | 2.77 | 30 | Schedule group 2 |
| `sem5.probation` | Hassan Rizk | 75-10029 | Advising | CS | 3.85 | 28 | Probation, two failed courses: PHYSP 301 failed, PHYST 301 failed. Advisor: Salma. Allowance 23 hours |
| `sem5.transfer` | Mai Sobhy | 75-10030 | Advising | DMET | 2.10 | 30 | Transfer, nothing failed. Advisor: Youssef. Allowance 30 hours |
| `sem5.unattended` | Ibrahim Naguib | 75-10031 | Advising | DMET | 2.90 | 29 | One unattended course: PHYSP 301 unattended. Advisor: Ahmed. Allowance 30 hours |
| `sem5.failed` | Lina Shawky | 75-10032 | Advising | CS | 3.45 | 26 | Three failed courses in one season: PHYSP 301 failed, PHYST 301 failed, ELCT 301 failed. Advisor: Mariam. Allowance 30 hours |

### Semester 6 (Spring 2026/2027)

Normal schedule: CS 6 courses, 24 hours; DMET 6 courses, 24 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem6.cs.a` | Khaled Morsi | 76-10033 | Normal | CS | 1.53 | 36 | Schedule group 1 |
| `sem6.cs.b` | Sara Hegazy | 76-10034 | Normal | CS | 1.80 | 36 | Schedule group 2 |
| `sem6.dmet.a` | Fady Boutros | 76-10035 | Normal | DMET | 2.56 | 36 | Schedule group 1 |
| `sem6.dmet.b` | Reem Allam | 76-10036 | Normal | DMET | 2.65 | 36 | Schedule group 2 |
| `sem6.probation` | Bassem Talaat | 76-10037 | Advising | CS | 3.85 | 34 | Probation, two failed courses: CSEN 403 failed, CSEN 401 failed. Advisor: Mariam. Allowance 23 hours |
| `sem6.transfer` | Heba Zaki | 76-10038 | Advising | DMET | 2.10 | 36 | Transfer, nothing failed. Advisor: Omar. Allowance 30 hours |
| `sem6.unattended` | Nader Ghali | 76-10039 | Advising | DMET | 2.90 | 35 | One unattended course: CSEN 401 unattended. Advisor: Salma. Allowance 30 hours |
| `sem6.failed` | Salma Atef | 76-10040 | Advising | CS | 3.45 | 33 | Three failed courses in one season: CSEN 403 failed, CSEN 401 failed, ELCT 401 failed. Advisor: Youssef. Allowance 30 hours |

### Semester 7 (Winter 2027/2028)

Normal schedule: CS 5 courses, 24 hours; DMET 5 courses, 24 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem7.cs.a` | Wael Shaker | 77-10041 | Normal | CS | 2.11 | 42 | Schedule group 1 |
| `sem7.cs.b` | Mona Hafez | 77-10042 | Normal | CS | 2.15 | 42 | Schedule group 2 |
| `sem7.dmet.a` | Ramy Samir | 77-10043 | Normal | DMET | 1.80 | 42 | Schedule group 1 |
| `sem7.dmet.b` | Engy Wahba | 77-10044 | Normal | DMET | 2.22 | 42 | Schedule group 2 |
| `sem7.probation` | Hady Kassem | 77-10045 | Advising | CS | 3.85 | 40 | Probation, two failed courses: DMET 501 failed, CSEN 605 failed. Advisor: Youssef. Allowance 21 hours |
| `sem7.transfer` | Nancy Adly | 77-10046 | Advising | DMET | 2.10 | 42 | Transfer, nothing failed. Advisor: Ahmed. Allowance 28 hours |
| `sem7.unattended` | Samer Iskander | 77-10047 | Advising | DMET | 2.90 | 41 | One unattended course: CSEN 605 unattended. Advisor: Mariam. Allowance 28 hours |
| `sem7.failed` | Passant Nabil | 77-10048 | Advising | CS | 3.45 | 39 | Three failed courses in one season: MATH 501 failed, DMET 501 failed, CSEN 605 failed. Advisor: Omar. Allowance 28 hours |

### Semester 8 (Spring 2026/2027)

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem8.cs.a` | Aly Mansour | 78-10049 | Normal | CS | 1.91 | 47 | No schedule (bachelor project) |
| `sem8.dmet.a` | Christine Fahim | 78-10050 | Normal | DMET | 1.59 | 47 | No schedule (bachelor project) |
| `sem8.probation` | Peter Wassef | 78-10051 | Advising | CS | 3.85 | 45 | Probation, two failed courses: CSEN 602 failed, CSEN 603 failed. Advisor: Ahmed. Allowance 18 hours |
| `sem8.transfer` | Judy Salem | 78-10052 | Advising | DMET | 2.10 | 47 | Transfer, nothing failed. Advisor: Mariam. Allowance 24 hours |
| `sem8.unattended` | Mazen Farag | 78-10053 | Advising | DMET | 2.90 | 46 | One unattended course: CSEN 602 unattended. Advisor: Omar. Allowance 24 hours |
| `sem8.failed` | Nadine Refaat | 78-10054 | Advising | CS | 3.45 | 44 | Three failed courses in one season: CSEN 602 failed, CSEN 603 failed, CSEN 604 failed. Advisor: Salma. Allowance 24 hours |

### Semester 9 (Winter 2027/2028)

Normal schedule: CS 5 courses, 20 hours; DMET 5 courses, 20 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem9.cs.a` | Anas Soliman | 79-10055 | Normal | CS | 2.40 | 47 | Schedule group 1 |
| `sem9.cs.b` | Merna Halim | 79-10056 | Normal | CS | 1.58 | 47 | Schedule group 2 |
| `sem9.dmet.a` | Yehia Badr | 79-10057 | Normal | DMET | 2.77 | 47 | Schedule group 1 |
| `sem9.dmet.b` | Carol Maher | 79-10058 | Normal | DMET | 2.79 | 47 | Schedule group 2 |
| `sem9.probation` | Eyad Lotfy | 79-10059 | Advising | CS | 3.85 | 45 | Probation, two failed courses: CSEN 702 failed, CSEN 701 failed. Advisor: Salma. Allowance 18 hours |
| `sem9.transfer` | Shahd Rashad | 79-10060 | Advising | DMET | 2.10 | 47 | Transfer, nothing failed. Advisor: Youssef. Allowance 24 hours |
| `sem9.unattended` | Abdallah Yehia | 79-10061 | Advising | DMET | 2.90 | 46 | One unattended course: CSEN 701 unattended. Advisor: Ahmed. Allowance 24 hours |
| `sem9.failed` | Maya Sedky | 79-10062 | Advising | CS | 3.45 | 44 | Three failed courses in one season: CSEN 702 failed, CSEN 701 failed, CSEN 703 failed. Advisor: Mariam. Allowance 24 hours |

### Semester 10 (Spring 2026/2027)

Normal schedule: CS 7 courses, 26 hours; DMET 7 courses, 26 hours.

| Email | Name | Student ID | Type | Major | GPA | Passed courses | Details |
|---|---|---|---|---|---|---|---|
| `sem10.cs.a` | Loay Hamdy | 80-10063 | Normal | CS | 1.55 | 50 | Schedule group 1 |
| `sem10.cs.b` | Nourhan Galal | 80-10064 | Normal | CS | 2.37 | 50 | Schedule group 2 |
| `sem10.dmet.a` | Kirollos Amin | 80-10065 | Normal | DMET | 2.59 | 50 | Schedule group 1 |
| `sem10.dmet.b` | Rawan Shehata | 80-10066 | Normal | DMET | 2.35 | 50 | Schedule group 2 |
| `sem10.probation` | Hamza Zidan | 80-10067 | Advising | CS | 3.85 | 48 | Probation, two failed courses: CSEN 602 failed, CSEN 603 failed. Advisor: Mariam. Allowance 18 hours |
| `sem10.transfer` | Toqa Fathy | 80-10068 | Advising | DMET | 2.10 | 50 | Transfer, nothing failed. Advisor: Omar. Allowance 24 hours |
| `sem10.unattended` | Samir Nassar | 80-10069 | Advising | DMET | 2.90 | 49 | One unattended course: CSEN 602 unattended. Advisor: Salma. Allowance 24 hours |
| `sem10.failed` | Joudy Haddad | 80-10070 | Advising | CS | 3.45 | 47 | Three failed courses in one season: CSEN 602 failed, CSEN 603 failed, CSEN 604 failed. Advisor: Youssef. Allowance 24 hours |

