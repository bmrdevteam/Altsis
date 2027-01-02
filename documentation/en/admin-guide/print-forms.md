<!-- guide-source-ko: sha256-b66fb1f9dc73fa0f -->
# Print forms, document numbers, and signatures

Report cards, student record books, and certificates of enrollment are papers that go out in your school's name. You make them with print forms. This document covers drawing a form, setting the number and signature, and choosing who can issue it. For how to issue a document from a finished form, see [Issuing documents](../user-guide/docs.md).

- **Who**: School admins, academy admins
- **Where**: Manage › Forms › Print, Documents › gear icon › Numbers and signatures, Issue settings
- **First**: Set up your evaluation items ([Form management](form-management.md#make-evaluation-items)) and record items ([Student record forms](record-forms.md)). The text on the paper comes from there

## Create a print form

You make report cards and certificates in the “Print” tab of **Manage › Forms**. If a template looks close to what you need, it is quicker to bring it in and adjust it ([Start from a template](templates.md)). For a paper only your school has, make a new one.

1. Open the “Print” tab in **Manage › Forms** and press “Add”.
2. Choose “Start blank”.
3. Enter a title, choose “Print”, and press “Add”.
4. Press the title in the list to open the editor. Use a PC with a wide screen.

![The print form editor. The faint parts are filled in when you issue](/guide-images/en/2-08-1.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Block | Puts text, tables, dividers, a page border, images, and charts on the paper. |
| ② | Issue info | Press one to put a number, school name, date, or signature in the cell you chose. |
| ③ | Table / Cell | Sets the font, borders, background, and width of tables and cells. |
| ④ | Cell type | Chooses what goes into the cell. |
| ⑤ | Save | Changes color when something is not saved. |

Tables are the frame of a document. All text that differs from student to student, such as names and scores, goes into table cells. A table without borders does not look like a table on paper, so even for a single name in the middle of the page, use a table with one cell. Text that is always the same, such as a title or “This is to certify that the student named above is enrolled at this school”, goes into a text block.

For a certificate or an award, add one “Page border” block. It puts a double line around one sheet of paper and spreads the blocks evenly from the number down to the principal's name. Press the block to change the line and the color. A larger “Row height” gives a table more room. Enter 4 in “Level boxes” on a data cell, and a score of 3 also shows as three filled boxes out of four.

In print, a row is never cut in half. When a table runs onto the next page, its header row prints again.

The editor does not save by itself. When you see “Unsaved changes” at the top, press the save button. If someone else saved the same form first, you are told at that point. Press “Preview”, the eye icon, to hide the editing lines and see the page as it will look on paper. The editor's keyboard shortcuts are in [Form management](form-management.md#form-editor-shortcuts).

## Connect data: names, records, and evaluations

You connect the text that differs from student to student with “Connect data” in the print form editor. The name, ID, grade, group, and homeroom teacher are easier. Press a cell, choose one under “Student info” on the right, and it goes in right away.

A document takes text from four places: student info, issue info, records, and evaluations. Student info is what was registered for that season. The date of birth and the English name are not in it, so keep fields for them in a single record such as “Personal details”, and fill them in for every student ([Student record forms](record-forms.md)). You can add them all at once with Excel.

1. Press a cell in the table and change “Type” under “Cell type” to “Data cell”.
2. Press “Connect data”.
3. On the left, open your school's name and press **Archive › Personal details › Full name**. Records are called “Archive” here.
4. When “Full name” appears in the box on the right, press “Save” in the window.
5. Press the save button in the editor too.

![The “Connect data” window. Choose on the left, and it goes into the box on the right](/guide-images/en/2-08-2.webp)

| Branch | What is in it |
|---|---|
| Student info | Name, ID, grade, group, homeroom teacher |
| Issue info | Document number, school name, date, and the signatures you registered |
| Archive | Record items and their fields. Sums and running totals show here too if they are on |
| Evaluation | School year, grade, area and subject, and the evaluation items and credits of each season |

You can mix your own text into the box on the right. Write “Dear” in front of “Full name”, and it comes out as “Dear Doyun Kang”. Photo fields can be connected too. File fields do not appear in the list.

Evaluations are listed season by season. To print the level for both seasons, put “Season 1/Level” and “Season 2/Level” in different cells. If you entered English names for your subjects ([Season management](season-management.md)), you can also choose “Subject/English”. English report cards use this one.

> [!WARNING]
> **Connections look for names**
> A cell finds its text by the names of the school, the item, and the field. If you delete a record item or evaluation item and make it again under another name, the cell goes blank. When you change an item, open the forms that use it and connect them again.

## Repeat a table row: a report card that grows with the subjects

Students take different numbers of subjects, but you draw only one row in the print form. Then you make that row repeat.

![Draw one row, and it grows to the number of subjects the student took](/guide-images/en/2-08-3.webp)

Open “Connect data” in a cell of the row you want to repeat, and choose “Starlight School-Evaluation” in “Table repeat source”. Records that pile up, like counseling or volunteering, are chosen the same way. A cumulative record shows no rows at all until you set a repeat. One table can repeat only one kind of data, so make separate tables for evaluations and volunteering. A total row you draw below the repeating row appears once, after all the repeated rows.

| Setting | What it does | When to use it |
|---|---|---|
| Repeat start row | Chooses which row of the table repeats. | Tables with a two-row header |
| Maximum table rows | Shows rows only up to the number you set. You can go up to 100, and 0 shows them all. | When you want it to fit on one page |
| AND filter | Shows only rows that meet every condition. | Only this school year |
| OR filter | Shows rows that meet at least one condition. | Only Korean and English |
| CELL filter | If the condition is not met, keeps the row and empties one cell. | Hiding the score of a subject not completed |
| Sort | Sets the order. If there are several rules, they apply from the top down. You can list what comes first, divided by “/”. | In the order Korean/Math/English |

> [!WARNING]
> **Report cards show subjects from past years too**
> When you repeat evaluations, every subject the student took at your school, in every school year, comes out. To print only this school year, choose “School year” and “Equals” in the AND filter and enter the school year exactly as you wrote it when you created the season. When the year changes, you have to change this value yourself.

For a condition, choose “Equals”, “Not equal”, “Is empty”, or “Is not empty”.

### Show it as a chart

Add a “Chart” from “Block”, and numbers from evaluations or records are shown as a picture. The types are bar, line, area, pie, donut, and radar. A radar chart needs at least three items. The numbers you see in the editor are examples. The document draws them from the student's own data.

### Cells you fill in when you issue

Some text changes each time you issue, like a sentence in a letter of recommendation. Set the cell's type to “Input cell” or “Select cell”, and the teacher fills it in on the “Live” screen before issuing. What they write stays only in that issued copy.

This also works for documents that a teacher requests and an approver signs off. The approver sees what was written before the request, and it goes into the issued copy as is. Do not use these cells in documents that students request. Students cannot write in them on their screens, so they would go out blank. The “Purpose” that the requester writes does not appear on the paper either.

## Set the document number rule

Every paper you issue needs a document number, so that you can find that paper later. A school has one number format. Report cards and certificates of enrollment stand in the same line and take their numbers in turn.

Press the gear icon in **Documents** and choose “Numbers and signatures”. Only school admins see it.

![The “Numbers and signatures” window](/guide-images/en/2-08-4.webp)

| Setting | How to choose |
|---|---|
| Document no. | Place the “Year”, “No.”, and “Form name” pieces and write text between them. Take one out with “×” and put it back with the buttons below. |
| Leading zeros | Choose how the seventh document is written: “7”, “007”, or “0007”. |
| Restart | Choose “January”, “March”, or “Never”. |
| Next no. | Enter the number after the last one used in your paper register. |

Write your school's abbreviation as text, not as a piece. Put “SL” and a space in the front box, and the number comes out as “SL 2026-0031”. It shows right away next to “Next document”, so you can match it by eye.

If you choose “March”, the year in the number follows the school year too. The number on a graduation certificate issued in February 2027 begins with 2026. To restart every year, the number must contain the “Year”. Without it, number 1 next year would be the same as number 1 this year.

If a school has not set a rule, its numbers look like 2026-0001. A number whose document was revoked is not used again.

When you are done, press “Save”. You can change the rule at any time, but numbers already given out do not change. If a new rule runs into a number already used, it skips that number. Even so, a change in the middle of the year leaves your register in two styles. It is better to change it when the school year changes.

## Register the school signature and seal

The lower part of the **Documents › gear icon › Numbers and signatures** window is “Signatures”. Upload pictures of the school seal or the principal's signature here.

1. Stamp the seal on white paper, photograph it straight on or scan it, and crop it close to the edge.
2. Press “Add” and choose the file. It can be PNG, JPG, or WebP, up to 2MB.
3. Give it a name such as “School seal” and press “Add”. It is saved right away.
4. Press the picture you uploaded and choose “Small”, “Medium”, or “Large”. On paper it is 12, 18, or 27 millimeters high.

Uploading a picture does not stamp it on every document. In the form editor, choose the cell that reads “Principal, Starlight School” and press the seal in “Issue info”. It is then stamped so that it slightly overlaps the end of the text. The white background does not cover the letters, so you do not need to make it transparent.

### Put a date on the document

Dates go in from the same place. If you type a date by hand, the same date comes out next year too. Put in a date from “Issue info”, and the day of issue is printed. You can choose a Korean date, a date divided by dots, or an English date, or add the year, month, and day separately. The date, number, and signature are fixed only when you press “Issue”. Under “Live”, the places for the number and signature show only their names in faint text, and they are empty when you print.

### Replace or delete a signature

When the principal changes, press the picture and then “Replace”. Documents already issued keep the signature they had. You cannot delete a signature that a form is using. Take it out of the form first.

## Issue settings: who sees it, how, and printing

A new print form is visible only to teachers, and only under “Live”. Students and parents do not see it, and there is no “Issue” button. When you have finished drawing, press “Issuing” in **Manage › Forms › Print**, or open “Issue settings” from the gear icon in **Documents**.

![Issue settings for the certificate of enrollment. Turn on “Request”, and the approval line appears](/guide-images/en/2-08-5.webp)

| Setting | At first | What it means |
|---|---|---|
| Visible to | Teachers only | Who can see this form. Students see only their own, and parents only their children's. If a form is not open to parents, they do not see documents already issued from it either. |
| View | Live | The tab students and parents see. Teachers always see both. |
| Student/parent printing | On | Turn it off, and the “Print” button disappears for students and parents. |
| Request | Off | Students and teachers request a document. It goes through approval. |
| Issue directly | Off | A document goes out with the “Issue” button, without approval. |

The “View” schools use most is “Issued only”. If you leave it at “Live” or “Both”, students see their own report cards even while teachers are still writing evaluations. They read sentences that are not finished yet. Set report cards to “Issued only”, and show them by issuing when everything is written.

Turning printing off does not stop anyone from taking a photo of the screen. If a document must not go outside, do not open it in the first place.

### Allow or block a few people

To set things differently for just a few people, press “Permissions” in the form list. Find the name under “Exception users” and set it to “Allowed” or “Blocked”. Exception users come before what you set in “Visible to”.

## Issue directly, or request and approve

Who can issue a document is set form by form, with “Issue directly” and “Request” in **Issue settings**. Some documents weigh more than others, so set each one on its own.

| Example | Visible to | View | How it goes out |
|---|---|---|---|
| Report card | Teacher, student, parent | Issued only | Issue directly |
| Certificate of enrollment | Teacher, student | Issued only | Request, then approval by the homeroom teacher and academic affairs |
| Student record book | Teacher | Does not apply | Request, then approval by academic affairs |

When “Issue directly” is on, any teacher in that season can issue documents for every student, even without being their homeroom teacher. If you want only a few people to issue it, turn off “Teacher” in “Visible to” and add those people as “Allowed” under the exception users in “Permissions”.

When you turn on “Request”, the “Approval line” appears. It can have up to ten steps. For each step, “Fixed” means a person the admin sets, and “Pick” means the requester chooses. At first there is one “Pick” step named “Homeroom teacher”. This is only a name, so the student's homeroom teacher is not filled in by itself. Teachers in this season and school admins can be approvers. When the last person approves, the document is issued on the spot, with its number and signature. For someone who does not approve but should know, use “Circulation” below the approval line.

> [!WARNING]
> **Every item in the form goes out**
> Even if a record's permission is “Not set”, it appears in the issued copy once it is connected to the form. If the form is open to students, students read it too. When the form is finished, go through the connected cells one by one and ask, “Is it all right for students and parents to read this?” If not, split it into two forms.

Before you open a form to others, choose one student and issue it once from start to finish. Print it and check the number, the date, the seal, and where the pages break. The number you used for the test is not used again. When you finish, press “Revoke” on that copy and leave “Next no.” as it is.

## Reissue and archive after you change a print form

Changing a print form does not change the report card you issued yesterday. An issued copy keeps the form as it was at the moment of issue. Only “Live” takes on the new look.

To give a document you already issued the new look, press “Reissue” on the issued copy. It gets a new number, and the one before becomes a “Previous edition”. School admins can reissue, and so can teachers when the form has “Issue directly” on. Only school admins can “Revoke”, and they must always give a reason.

> [!NOTE]
> **Issued copies stay when you archive a form**
> Once you have a new form, press “Archive” on the old one. It leaves the form list in “Documents” and can no longer be issued. When you choose a student who received a document from that form, it shows at the end of the list, as “Report card (archived)”, and you can see only the issued copies. To use it again, press “Restore” in the “Archived” tab.

## Common questions

### I connected a cell, but the document is blank.

Check that the record has text in it, and if it is a cumulative record, that you set a repeat. Under “Live”, records you cannot see come out blank too. Check the record permissions first ([Student record forms](record-forms.md)).

### I press “Issue”, and it says a signature is not registered.

The school does not have a signature with the name used in the form. This often happens with a form brought from another school. Upload a picture with the same name in “Numbers and signatures”.

### It says “Add the year to restart every year.”

When “Restart” is set to “January” or “March”, the document number needs the “Year” piece. Add it, or change the setting to “Never”.

### A signature cannot be deleted.

A form is using it. Open the form named in the message, take out the signature, save, and delete it again.

### It says the number is already used.

A document already went out with the number you entered in “Next no.” Enter a larger one.

### Our academy has two schools.

The two schools share one list of forms. But a data connection holds the school's name, so a form made for one school cannot load text for the other school's students. Keep a form for each school and put the school's name in the title. Numbers and signatures are separate for each school.

### Can I issue report cards for a whole class at once?

For now, you issue them one student at a time. It is easier to share the work among homeroom teachers ([Issuing documents](../user-guide/docs.md)).

## See also

- [Issuing documents](../user-guide/docs.md): Choose a student, issue, and print
- [Student record forms](record-forms.md): Record items that hold names and personal details
- [Approval lines and circulation](approval-lines.md): Approval for request forms you receive on a board
- Lessons: [Report cards and student records](../learn/forms.md#printform), [Connect evaluations and records](../learn/forms.md#databind), [Issue a report card](../learn/grade.md#print)
