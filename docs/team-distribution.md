**FINAL ASSIGNMENT**

**Module 1: Identity & Access Management**

* **1A:** reqs [1, 2, 3, 4]
* **1B:** reqs [6, 7, 8, 9, 10]

**Module 2: Academic Core**

* **2A:** reqs [16, 17, 18, 19, 20, 21, 128]
* **2B:** reqs [22, 23, 25, 26, 27]

**Module 3: Scheduling Engine**

* **3A:** reqs [28, 29, 49]
* **3B:** reqs [31, 32, 33, 34, 30]

**Module 4: Advising Operations**

* **4A:** reqs [50, 51, 52, 53]
* **4B:** reqs [11, 12, 13, 14, 15, 58, 60]

**Module 5: Student Services & Records**

* **5A:** reqs [54, 55, 56, 57]
* **5B:** reqs [5, 88]

---
Here is the exact merge pipeline to safely integrate the team's code into main :Wave 1: The Base Layer1A + 2AAction: Devs 1A and 2A merge their code. They populate the actual MongoDB database with the first real user accounts (Req 1) and course catalogues (Req 18).   Wave 2: The Population Layer1B + 2B + 5BAction: These developers delete their mock data, pull the main branch, and connect their routes to 1A and 2A's live collections. They merge the creation of students/advisors (Reqs 6, 11), course offerings (Req 22), and standalone utilities like notifications (Req 5).   Wave 3: The Engine Layer3AAction: Dev 3A pulls main, deletes their mock course offerings, and points their scheduling algorithm at 2B's live offering data to generate the real standard templates (Req 28).   Wave 4: The Consumer Layer3B + 4AAction: Dev 3B and 4A pull main. 3B connects the frontend calendar to the live schedule groups (Req 30), and 4A connects the advisor tables to the live student database (Req 50).   Wave 5: The Final Utilities5A + 4BAction: The capstone features merge last. 5A runs the PDF generator against live student history (Req 56), and 4B connects the advisor dashboard to the live student preferences (Req 58).


**Phase 1: Parallel Development (Days 1–7)**
`1A + 1B + 2A + 2B + 3A + 3B + 4A + 4B + 5A + 5B`
By agreeing on the exact Mongoose schemas and mock JSON responses on Day 1, the development pipeline becomes 100% flat. Every single developer builds their React components, Express routes, and Postman tests simultaneously. No one is blocked.

**Phase 2: The Merge & Swap Pipeline **
Even though the code is written simultaneously, merging into the `main` branch and swapping the mock JSON for actual `mongoose.find()` queries must be done in waves. If everyone merges at exactly the same time, the developers at the end of the dependency chain won't be able to test if their queries actually work with the real database records.

Here is the exact merge pipeline to safely integrate the team's code into `main`:

**Wave 1: The Base Layer**

* **`1A + 2A`**
* *Action:* Devs 1A and 2A merge their code. They populate the actual MongoDB database with the first real user accounts (Req 1) and course catalogues (Req 18).



**Wave 2: The Population Layer**

* **`1B + 2B + 5B`**
* *Action:* These developers delete their mock data, pull the `main` branch, and connect their routes to 1A and 2A's live collections. They merge the creation of students/advisors (Reqs 6, 11), course offerings (Req 22), and standalone utilities like notifications (Req 5).



**Wave 3: The Engine Layer**

* **`3A`**
* *Action:* Dev 3A pulls `main`, deletes their mock course offerings, and points their scheduling algorithm at 2B's live offering data to generate the real standard templates (Req 28).



**Wave 4: The Consumer Layer**

* **`3B + 4A`**
* *Action:* Dev 3B and 4A pull `main`. 3B connects the frontend calendar to the live schedule groups (Req 30), and 4A connects the advisor tables to the live student database (Req 50).



**Wave 5: The Final Utilities**

* **`5A + 4B`**
* *Action:* The capstone features merge last. 5A runs the PDF generator against live student history (Req 56), and 4B connects the advisor dashboard to the live student preferences (Req 58).