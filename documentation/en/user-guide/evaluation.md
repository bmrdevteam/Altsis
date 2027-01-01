<!-- guide-source-ko: sha256-e6dd0190830d8620 -->
# Evaluation

Evaluation lives inside each course. The course teacher opens the table for that course and writes right in it, and what they write carries through to the report card. This page covers how to write and save evaluations, how to bring in scores from Excel all at once, and what students see.

- **Who**: The course's teachers and school admins. Students write self-evaluations and see results
- **Where**: Courses › Courses I teach › Course name › Evaluation
- **First**: A school admin sets the evaluation items and opens evaluation permission ([Form management](../admin-guide/form-management.md), [Permission settings](../admin-guide/permission-settings.md))

## The evaluation table

Press a course in **Courses › Courses I teach** and open the “Evaluation” tab. You see one table, with a row for each student and a column for each evaluation item. Press a cell and start writing.

![The “Evaluation” tab as the course teacher sees it](/guide-images/en/1-07-1.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Evaluation tab | Only the course's teachers and school admins see it. |
| ② | Fill many cells at once | Puts values from an Excel file, or responses from a board activity, into the empty cells. |
| ③ | Evaluation items | Your school chose these names. Drag the bar on the right to change the width. Press it twice to go back to the first width. |
| ④ | One row per student | The name stays on the left even when you move the table sideways. |
| ⑤ | Save | It turns red on a row that is not saved yet. |

If you have many students, press the funnel button. You can find students by name, ID, or grade, and show only the items you are writing now. The widths and items you choose stay on the device you use.

### Types of evaluation cells

Each school decides which items to have. Every item takes one of four shapes.

| Type | How to fill it in | Good for |
|---|---|---|
| Text | Write sentences. Several lines are fine. | Comments on ability, overall remarks |
| Number | It takes only numbers. An empty cell stays empty. It does not count as 0. | Scores, days attended |
| Choice | Pick from a set list. | Levels A to E, complete or not complete |
| File | Upload photos or documents. One cell holds 10 files of up to 20MB each. | Photos of work, slides |

## Write and save evaluations

The table saves a row the moment you leave a cell.

1. Press a course in **Courses › Courses I teach** and open the “Evaluation” tab.
2. Press a cell in a student's row and write. “Save” on that row turns red.
3. Press another cell or an empty spot. When “Save” goes back to gray a moment later, the row is saved.
4. Scroll to the end of the table and check that no red “Save” is left.

![“Save” turns red on the row you are writing](/guide-images/en/1-07-2.webp)

You can also press “Save” yourself. If the internet drops and a row could not be saved, it stays red. Press it again once you are back online.

File cells work a little differently. A file is saved the moment you upload or delete it, and a printed document shows only the file name.

> [!WARNING]
> **When two people write in the same cell**
> In a course with several teachers, if two of you edit the same cell, only the text saved last remains. Divide the students or the items between you.

## Enter many scores at once (bulk entry, CSV import)

If your scores are already in Excel, bring in the whole file. The buttons are at the top of the course's “Evaluation” tab. You see them only while evaluation permission is open.

1. Press “Download CSV template”. You get a file with your students and the evaluation items.
2. Open it in Excel or Google Sheets, fill in the scores, and save it as CSV, the format it came in.
3. Press “Import CSV” and choose the file with “Choose CSV file”.
4. Check how many students matched and how many cells will be filled.
5. Press “Fill empty cells only”. The filled cells are saved right away.

![Choose a file, and you see the result before anything goes in](/guide-images/en/1-07-3.webp)

Evaluations you already wrote do not change, so you do not need to worry about putting in the wrong thing. To correct a value that is already there, edit it in the table. File cells cannot be filled from a CSV file.

| If a number looks wrong | Why | What to do |
|---|---|---|
| Few students matched | The ID column was changed or is missing. | Download the template again and leave the ID column as it is. |
| There are 0 cells to fill | The cells already have values, or the file is empty. | Correct values right in the table. |
| Some columns were ignored | The name differs from the evaluation item, or teachers do not write that item. | Make the column name exactly the same as the item name. |

## Bring in scores and responses from board activities

If you collected a quiz or a report on the course board, you can move those responses into the evaluation too. In the course's “Evaluation” tab, press “Import from activities” and choose an activity. Then match each field of the activity to an evaluation item. Fields with the same name are matched for you. If a student submitted more than once, the latest response is used. As with CSV, only empty cells are filled.

> [!NOTE]
> **When you see it**
> “Import from activities” appears only when the course has a board. You create one in the course's “Board” tab ([Boards](boards.md)).

## Get draft evaluations from Alter

When you have comments to write for thirty students, the first sentence is the hard one. Ask Alter for a draft to start from.

1. With the “Evaluation” tab open, open Alter at the top of the screen. The “Evaluation draft” card appears.
2. Check the items and students on the card. If something is off, press that row to change it. “Empty fields only” in the “Students” row is on from the start.
3. Send something like “Draft comments for the four who are left”. It goes together with the settings on the card, and writing starts right away. If you have nothing to add, just press “Write”.
4. Read the draft for each student and press “Apply”. Nothing is saved yet.
5. Edit row by row and press “Save”.

![Drafts written by Alter. Read them first, then put them in the table](/guide-images/en/1-07-4.webp)

Alter looks at the student's self-evaluation, what teachers have already written, and the guidelines your school set. Up to eight students are chosen at first, and you can raise that to thirty at a time. If you have more, ask in parts. If you turn off “Empty fields only”, new text also replaces what is already in the cells. For fixed values such as scores, a CSV file is more exact than Alter.

> [!WARNING]
> **The teacher writes the evaluation**
> A draft comes from something that has never met the student. If it does not match what you saw in the classroom, delete it and write it again. The last sentence is always the teacher's.

## Evaluations shared within a subject (evaluation sync)

If a student takes two Korean courses, you do not have to write the evaluation twice. When the subject is the same, what you write in one course also goes into the other. Courses in different subjects do not affect each other.

![Scores are shared within a season, and comments within a school year](/guide-images/en/1-07-5.webp)

The evaluation unit of each item decides how far the change reaches. A school admin chooses it. A season is one school term.

| Evaluation unit | Courses that change together | Example |
|---|---|---|
| Season | Courses in the same subject that the student takes this season | This season's score |
| School year | Courses in the same subject that the student takes this school year | Comments written across both seasons |

So you may find text that you did not write. Another teacher wrote it. If you edit it, it changes in their course too, so talk with them first.

## What students see, and self-evaluation

Set up a self-evaluation item if you want students to look back on their own learning first. Students press the course in **Courses › Enrollment status** and open the “Evaluation” tab.

![What each person sees, by evaluator setting](/guide-images/en/1-07-6.webp)

> [!WARNING]
> **Students have to press “Save”**
> The student screen does not save by itself. Be sure to tell students to press “Save” at the end of the row after they write their self-evaluation.

Parents do not use this screen. They see results in the report card under “Documents” ([What parents see](parent.md)).

If a student sees “No evaluations to show.”, nothing is broken. It means the school has not opened any items to students.

## Find courses with evaluations left to write

With several courses, it is easy to lose track of how far you got. The “Evaluation” column in the **Courses › Courses I teach** list tells you.

| Label | Meaning | What to do |
|---|---|---|
| Evaluating | The evaluation period is open and some cells are empty. | Write them now. |
| Waiting | Some cells are empty, but it is not the evaluation period. | Write them when the period opens. |
| Done | No cells are empty. | Read it through once more. |
| None | The course has no students. | There is nothing to do. |

Press the course name and fill in the empty cells in the “Evaluation” tab. When “Save” on the row goes back to gray, it is saved.

A red dot on “Courses” in the left menu means that a course is being evaluated or is waiting for approval.

## Common questions

### I do not see the “Evaluation” tab.

You are not a teacher of that course. Even if you opened the course, you do not see the tab unless you are listed as one of its teachers. Check the teachers in the syllabus.

### I press a cell but cannot write in it.

Evaluation permission is closed, or students write that item. If the period has passed, ask a school admin to open permission. They can open it for one person only.

### What happens to the evaluation of a student who drops the course?

It is deleted along with the enrollment. Before an enrollment is canceled, check whether anything has been written.

### Is this the same as grading on a board?

No. Grading on a board gives a score to one activity. Evaluation in a course is the record of a whole season that goes on the report card. To move graded scores over, use “Import from activities” ([Activities](forms.md)).

## See also

- [Lesson: Write evaluations](../learn/grade.md#evaluate)
- [Lesson: Fill in many evaluations at once](../learn/grade.md#bulkeval)
- [Lesson: Get draft evaluation comments](../learn/alter.md#evaldraft)
- [Issue documents](docs.md)
