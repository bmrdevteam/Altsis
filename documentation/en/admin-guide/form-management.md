<!-- guide-source-ko: sha256-4db6d482570543b5 -->
# Form management

Your school decides what its timetable, syllabus, and evaluation items look like. An admin sets them up once, and from then on teachers only fill in the cells when they open a course or write evaluations. This document shows how to make timetable forms, syllabus forms, and evaluation forms, and what is hard to change once people start using them.

- **Who**: Academy admins, school admins
- **Where**: Academy admin › Forms for academy admins, Manage › Forms for school admins. For the evaluation form, school screen › Seasons › Details › Forms
- **First**: Agree with your teachers on the periods and times of a day, what to ask in a syllabus, and what goes on the report card. To make evaluation items, you need a season, which is what Altsis calls a term ([Season management](season-management.md))

## The Forms screen and the form list

The **Forms** screen in the left menu has tabs for timetables, syllabuses, and print forms. Evaluation forms and record forms are not here. Each kind of form is made in its own place.

| Form | Where you make it | How |
|---|---|---|
| Timetable form | “Forms” screen | [Draw a timetable form](#draw-a-timetable-form) |
| Syllabus form | “Forms” screen | [Make a syllabus form](#make-a-syllabus-form) |
| Print form | “Forms” screen | [Print forms, document numbers, and signatures](print-forms.md) |
| Evaluation form | School screen › Seasons › Details › Forms | [Make evaluation items](#make-evaluation-items) |
| Record form | School screen › Records | [Student record forms](record-forms.md) |

School admins open the school screen from **Manage**, and academy admins from **Academy admin › Schools › Details**.

This is what you can do in the form list.

![The Forms screen after you press “Add”](/guide-images/en/2-05-1.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Add | Makes a new form, or brings one in from a template or a file. |
| ② | Type | “Archived” holds the forms you have put away. |
| ③ | View | Switches between a list and a grid. |
| ④ | Copy | Makes a “Copy of (name)”. |
| ⑤ | Save template | Saves the form so you can share it with other schools ([Start from a template](templates.md)). |
| ⑥ | Archive | Takes the form off the list. You can restore it from “Archived”. |
| ⑦ | Download | Saves the form as a file. |

Forms belong to the academy, not to a school. If an academy has two schools, both see the same list. Put the school's name at the front of the title, and no one gets confused.

There is no delete button in the list. Archive the form first, and then press “Delete” under “Archived”. You cannot undo a delete. If a season already uses a timetable or a syllabus, it stays in that season even after you put the original away.

### Make a form

1. In the **Forms** screen, press “Add”.
2. Choose “Start blank”, “Template”, or “Import file (JSON)”.
3. If you chose “Start blank”, enter a title, choose “Timetable”, “Syllabus”, or “Print”, and press “Add”.
4. Press the title in the list to open the editor.
5. When you have finished, press the save button at the top.

It is quicker to bring in a similar template and adjust it than to draw everything yourself ([Start from a template](templates.md)).

## Draw a timetable form

You draw a timetable form as a table, in the editor of the **Forms** screen. It is not a fixed timetable where you only change the periods. You draw the table and tell Altsis what each cell is. There are only three things to tell it.

![The three kinds of cells in a timetable form. The colors here are only to tell them apart](/guide-images/en/2-05-2.webp)

| Place | Cell type | What you write |
|---|---|---|
| Top row | Text cell | The day of the week. “Mon”, “Monday”, and Korean day names all work. |
| First cell of each row | Time range cell | The start and end times of that row, and the text to show |
| Cells for courses | Checkbox cell | A name for the cell, such as “Mon 1”. Make each one different. |

A teacher who opens a course checks boxes in this table ([Open a course](../user-guide/courses.md)). The day and time of the checked cells become the time of the course. From there they carry on into students' timetables, the schedule, and the dates in attendance. The credits also start out as the number of cells checked. If many of your courses run for two hours in a row, decide first whether to draw two hours as one cell or as two.

### Drawing a timetable form, step by step

For five days a week with eight periods, it is quicker to bring in a template and change only the times. If you draw it yourself, do it like this.

1. In **Add › Start blank**, enter a title, choose “Timetable”, and press “Add”.
2. Press the title in the list to open the form. Press the table under “Block” on the right, and a table with two rows and three columns comes in.
3. Press a cell, and add rows and columns with the buttons under “Rows & columns” on the right. Make one more than the number of days and one more than the number of periods.
4. Write the days in the top row.
5. In each row, change the first cell to “Time range cell”, and enter the start time, the end time, and the “Display text”.
6. Drag across the cells for courses to choose them together, and change “Type” to “Checkbox cell”.
7. Now press them one at a time and enter a “Display name” for each.
8. Press the save button at the top.

![Set up each cell in the panel on the right](/guide-images/en/2-05-3.webp)

If classes are shorter only on Wednesdays, you do not need a separate row. Put different times in “Start time” and “End time” of the Wednesday cells, and only those cells use them. Cells you leave alone follow the times at the left end of their row. Do not worry if they show 00:00.

> [!WARNING]
> **If one of these three is wrong, you find out later**
> A course in a cell with no day or time does not appear in the schedule or in attendance. If there are cells like that, Altsis tells you when you select the timetable for a season. If two cells share a name, courses at different times are treated as overlapping. If a name is empty, a meaningless string shows where the class time should be. Before you open the season, open one course as a test.

## Make a syllabus form

A form you make as “Syllabus” in the **Forms** screen becomes the table teachers fill in when they open a course. Before you open the editor, take a piece of paper. What does a student need to know to choose this course? Your answers become the cells.

Leave out the subject, course name, teacher, classroom, time, credits, and capacity. Those boxes are always at the top of the screen where a course is opened. What you make is the table that goes below them. Put in only what a teacher answers in sentences: an introduction, the goals, a weekly plan, how students are evaluated.

![Editing a syllabus form](/guide-images/en/2-05-4.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Title | Press it to change it. |
| ② | Preview | Shows the form without the editing lines and buttons. Press it again to go back. |
| ③ | Save | Turns red when there are changes to save. |
| ④ | Form settings | Rename, copy, archive, or download the form. |
| ⑤ | Block | Adds text, a table, a divider, a page border, an image, or a chart. |
| ⑥ | Table / Cell | Switches between “Whole table” and “Selected cells”. |
| ⑦ | Cell type | Decides what the chosen cell is. |
| ⑧ | Required | When it is on, a course cannot be created with this cell empty. |

A block is a piece you lay on the paper. Use text for headings, and tables for questions and answers. A small toolbar floats beside the block you choose, and there you can move it up or down, duplicate it, or delete it. The buttons that add rows and columns, and the numbers that merge cells, are under “Rows & columns”. A photo over 1MB is made smaller as it goes in, to a size that still prints well.

### Cell types in a syllabus: input, select, and file cells

| Cell type | What the teacher does | Good to know |
|---|---|---|
| Input cell | Writes sentences. | The text you put in “Sample answer” shows in light gray. |
| Select cell | Picks from words you set. | Add them one by one with “Add option”. The cell is empty until someone picks. |
| Checkbox cell | Presses the box to check it. | Students see the checked box too. |
| File cell | Uploads photos or files. | Each file can be up to 20MB. |

Everything else is a text cell. Write a label such as “Course goals” and turn on “Header”, and it becomes bold on a pale background. Write the same words in “Display name” too. Later, when you add cells or when Alter writes a draft, this name is how the cell is recognized.

For a weekly plan, one row for each week works better than one big cell. The writer sees an empty week at a glance, and a student finds this week right away.

> [!WARNING]
> **Cells you do not use in a syllabus**
> Time range cells are for timetables. Data cells belong to print forms that bring in records, such as report cards, and in a syllabus they are always blank ([Print forms, document numbers, and signatures](print-forms.md)).

### Cells for photos and files

Choose a cell and change “Type” to “File cell”, and teachers can upload photos or files to the syllabus.

- “Allowed types”: Choose “Any file” or “Images only”.
- “Maximum count”: Set it from 1 to 20. It starts at 5.
- “Required”: When it is on, a course cannot be created without at least one file.

### Choose the required cells

On the teacher's screen, a cell with “Required” on has a thick line on its left. If it is empty when the teacher presses “Create”, it is marked in red. You may feel like making every cell required. Then you get back syllabuses with a single period typed in the cells no one had decided on yet. We suggest you turn it on only for the two or three cells students really need when they choose, such as the introduction and the goals. Select cells and checkbox cells cannot be required.

## Save, preview, and shortcuts in the form editor

The form editor does not save your changes by itself. When you see “Unsaved changes” at the top, press the save button and check that it turns to “Saved”. If you delete something by mistake, there is an undo button.

If another admin saved the same form first, saving stops and you see who saved it and when. “Overwrite” replaces their version with yours, and “Save a copy” keeps your changes as a new form. “Cancel” saves nothing and takes you back to the editor.

Then look at the preview. Read it from the top, not as an admin but as a busy teacher at the start of a season. If you come to a cell and do not know what to write, its name is too hard. Ask a colleague to fill it in, and you will see even more.

Make forms with many cells on a computer. The editor opens on a phone too, but the panel on the right covers the paper and it is hard to choose cells. You can also ask Alter for a first version. With the form open, write “Make this a syllabus that asks for an introduction, the goals, and a 10-week plan”. Alter shows you a draft, and it goes into the form when you confirm. Saving is up to you.

### Form editor shortcuts

| Key | What it does |
|---|---|
| Ctrl+S | Save |
| Ctrl+Z, Ctrl+Shift+Z | Undo, redo |
| Ctrl+D | Duplicate the chosen block |
| Ctrl+Shift+Up or Down arrow | Move the chosen block |
| Delete | Delete the chosen block |
| Esc | Leave the cell you are typing in, or let go of the chosen block |
| Ctrl+\ | Open or close the panel on the right |

On a Mac, press ⌘ instead of Ctrl. While you have cells of a table chosen, pressing Delete does not remove the table.

## Select the timetable and syllabus forms for a season

A form is not in use just because you made it. For each season, you select which timetable and which syllabus to use.

1. In **Seasons** on the school screen, press “Details” for the season.
2. Open the “Forms” tab.
3. Press the button under “Timetable form”, and press “Select” for the one you want in the list.
4. Select a “Syllabus form” in the same way.

The moment you select a form, a copy of it goes into the season. So when you edit the original, the season's form does not change. This keeps last year's syllabuses from falling apart because of a form you edited this year.

![A season uses a copy made when you select the form. Send cells you add to the original with “Add cells”](/guide-images/en/2-05-5.webp)

## Change a timetable or syllabus form in use

Can you change the timetable or syllabus form partway through a season? It depends on what people have begun to use.

| What the season has | Timetable form | Syllabus form |
|---|---|---|
| Nothing yet | Select again. | Select again. |
| At least one course with a time | Cannot be changed. | Select again. |
| At least one syllabus with something written | Cannot be changed if a time has been chosen. | You can only add cells. |

The timetable stays the same until the season ends. So check the times and the cell names all the way through before you open the course opening permission ([Permission settings](permission-settings.md)).

You can add cells to a syllabus. Open the original form, put in the new cell, and save. Then go to the “Forms” tab of the season. You will see the name of the cell you added and the “Add cells” button. Press it, and every syllabus of that season gets one empty cell. What teachers already wrote stays as it is.

![The “Forms” tab of a season whose syllabuses are already being written](/guide-images/en/2-05-6.webp)

If you deleted a cell that was in use or changed its type, this button does not appear, because the new form would erase what people wrote. The same goes for taking an option out of a select cell. If you changed only the text size or the order, you see “Apply” instead of “Add cells”.

When a form cannot be changed, you see “Cannot be changed: timetable data exists.” or “Cannot switch to another form: syllabus data exists.”

> [!NOTE]
> **For a big change, start with a copy**
> Use “Copy” to make a new version for the next season. When you create a season by copying the last one, the last season's forms come along, so remember to select the new one ([Season management](season-management.md#copy-a-season-to-make-the-next-one)).

## Make evaluation items

The evaluation form is at the bottom of the tab **school screen › Seasons › “Details” of the season › Forms**. It is not in the “Forms” screen. The items you set here become the columns of the teachers' evaluation table and the cells of the report card. Each season has its own, so last year's evaluations stay as they are when you change this year's items.

![The evaluation form, at the bottom of the season's “Forms” tab](/guide-images/en/2-06-1.webp)

| No. | Name | What it does |
|---|---|---|
| ① | New item row | Enter a name, choose the rest, and press “Add”. |
| ② | Type | One of text, number, select, or file. |
| ③ | Select + | Press it to open a window for the values to choose from. |
| ④ | Evaluator | Decides who writes it and whether students see it. |
| ⑤ | Evaluation unit | Decides whether it is written every season or once a year. |
| ⑥ | Delete | Removes an item no one has written in yet. |

1. Enter the item's name in the empty row at the top.
2. Choose the type, evaluator, and evaluation unit. If you leave them empty, they become text, teacher, and season.
3. Press “Add”. It is saved right away.
4. If the type is select, press “Select +” in that row and add the values one by one.

A season cannot have two items with the same name. If you see “The form has duplicate items.”, change the name.

A new item always goes to the bottom, and there is no button to change the order. This is also the order of the columns teachers see. Write the items down on paper, order and all, and add them from the top.

### Types of evaluation items: text, number, select, and file

[Evaluation](../user-guide/evaluation.md) shows how teachers use the four types. As an admin, you have something slightly different to think about.

| Type | Good for | Before you decide |
|---|---|---|
| Text | Comments, overall remarks, self-evaluation | Teachers write one for every student. Keep it to two at most. |
| Number | Scores, counts | Say what the full score is, in the name or in a notice. |
| Select | Level, pass or not | Settle the values first. You cannot add more once people start writing. |
| File | Photos of work, finished pieces | Up to 10 files for each student. The report card shows only the file names. |

## Choose the evaluator: what students can see

You choose an “Evaluator” for every evaluation item. This one cell decides who writes it and whether students see it.

| Evaluator | Who writes | Students | Good for |
|---|---|---|---|
| Teacher | Course teacher | Cannot see it | Notes for a meeting, opinions not yet settled |
| Teacher (visible to students) | Course teacher | Can see it | Levels, scores, words meant for the student |
| Student | The student | Write it themselves | Self-evaluation, goals they set for themselves |

What students can see also appears in their parents' documents. On a report card that students and parents open by themselves, items set to “Teacher” come out blank. An item meant for the report card has to be “Teacher (visible to students)”. It works the other way around too: an issued document prints every item you put in the form. If an item is only for teachers to see, do not put it in a print form ([Print forms, document numbers, and signatures](print-forms.md)).

Even when an item is set to “Teacher”, other teachers at your school can see it in documents. You cannot make an item that only the course teacher sees. Keep sensitive matters such as counseling in student records rather than evaluations, and choose who can see them there ([Student record forms](record-forms.md)).

> [!WARNING]
> **You cannot change who sees it partway through a season**
> Once even one teacher has written something, you can no longer change that item's evaluator. If you plan to show it at the end of the season, set it to “Teacher (visible to students)” from the start. Let your teachers know, too, that students see it as it is written.

## Evaluation unit: season or school year

The “Evaluation unit” of an item decides whether it is written every season or once a year. Scores need to be separate for season 1 and season 2, but many schools write their comments once for the whole year.

![The evaluation unit decides how many cells an item takes on the report card](/guide-images/en/2-06-2.webp)

The evaluation unit is also how far courses in the same subject share values. Set to season, they change together within one season. Set to school year, they change together across seasons 1 and 2. [Evaluation](../user-guide/evaluation.md) has a picture of how what a teacher writes in one place also goes into the other. Courses with no subject are not joined.

An item with the school year unit connects only if both seasons have it under the same name. Copy season 1 to create season 2, and the evaluation items come along, so they match by themselves ([Season management](season-management.md#copy-a-season-to-make-the-next-one)).

Remember, too, that the teacher in season 2 will be editing what the teacher in season 1 wrote. If you have not decided who gives it the final touch, the season unit is safer.

## Name your evaluation items

The name of an evaluation item is the text on the screen, and it is also the key that finds the data.

![The name of an evaluation item connects four places](/guide-images/en/2-06-3.webp)

So choose a good name at the start and use it for a long time. If “Self-evaluation” in season 1 becomes “Self evaluation” in season 2, it looks the same to a person, but the report card sees a different item. One small mark, and a whole line comes out empty.

A few habits help when you choose names.

- Keep them short. The columns of the evaluation table are narrow.
- Use the same name every year for the same meaning.
- Leave the season out. It is “Score”, not “Season 1 score”. Altsis knows the season.

If you started from a pack, the report card is already connected to its names. If you want to change them, fix the connections in the print form too ([Print forms, document numbers, and signatures](print-forms.md)).

## Change evaluation items in use

Once people start writing evaluations, the season's evaluation form is locked item by item. If even one student has a value in an item, you cannot edit or delete it. This keeps what was written from disappearing.

| What you want to do | An item no one has used | An item with even one value |
|---|---|---|
| Change the name, type, evaluator, or unit | Delete it and add it again. | Not possible. |
| Add or remove values to choose from | Possible. | Not possible. |
| Delete it | Possible. | Not possible. |

Pressing a name in the table does not let you edit it. To rename an item, you delete it and add it again. The item you add again goes to the bottom.

### Add an evaluation item partway through a season

You can add new items even during a season. Once evaluations have begun, the table looks a little different. The empty row at the top is gone, and the “+ Item” button appears.

![On the left, the window “Select +” opens. On the right, the one you use once evaluations have begun](/guide-images/en/2-06-4.webp)

1. Press “+ Item”.
2. Set the name and the type. For select, enter the values one per line.
3. Choose the evaluator and the evaluation unit, and press “Add”. The evaluation table of every course gets one empty column.

When a new column appears, courses that seemed finished go back to “Evaluating”. Tell your teachers before you add it.

> [!WARNING]
> **Take one last look before you open evaluations**
> There are four things to check: the spelling and spacing of the names, the values to choose from, whether students see it, and whether it is by season or by school year. Read them out loud, and then open the evaluation permission ([Permission settings](permission-settings.md)). After that, there is little you can change beyond adding new items.

## How many evaluation items are enough?

More items may seem to make a more detailed evaluation. But if a teacher meets twenty students in each of five courses, one item means a hundred cells, and six items mean six hundred.

Three or four are enough. If this is your first time, you could start like this.

| What you want to keep | Item | Type | Evaluator |
|---|---|---|---|
| How far the student has come | Level | Select | Teacher (visible to students) |
| What the student achieved | Comments | Text | Teacher (visible to students) |
| How the student sees it | Self-evaluation | Text | Student |

With a self-evaluation, what teachers write changes too, because the sentences the student wrote first show up in the teacher's evaluation table. Alter also looks at the self-evaluation when it writes a draft. If your school sets guidelines on how to write each item, Alter's drafts follow them as well ([AI and usage](ai-settings.md)).

It is not too late to change things after a season of use. If a column stayed empty, perhaps it was a question your school did not need.

## Issue info

A print form has places for a document number, a date, and the school's signature. Open the form in **Forms › Print** and choose them under “Issue info” on the right. Your choice goes in after the text of the chosen cell, or into a new cell if none is chosen. You can also choose them from “Issue info” in the “Connect data” window.

| Item | In an issued document | Before it is issued |
|---|---|---|
| Document no. | A number that follows your school's rules | Only the name shows, in light gray, and it prints blank. |
| School name | The school name on the day it was issued | The current school name |
| Date, year, month, day | The day it was issued | Today |
| Signature | The seal or signature picture you registered | Only the name shows, in light gray, and it prints blank. |

You set the number format and the signature pictures in **Documents › gear › Numbers and signatures** ([Print forms, document numbers, and signatures](print-forms.md#set-the-document-number-rule)).

## Subject items

Print forms can use items you added in the season's “Subjects” tab, such as an English name. Open the form in **Forms › Print**, press “Connect data” in a cell of the row that repeats, and choose “Subject/English” or “Area/English”. This is how you make an English report card.

A subject with no English name follows what you set in “Empty items”. You see this box when you choose evaluations under “Table repeat source” in the “Connect data” window. “Original name” prints the subject's own name from your list, and “Blank” leaves the cell empty. It starts as “Original name”.

[Season management](season-management.md#items-names-in-other-languages) shows how to create an item and enter its values.

## Common questions

### I am opening a course, and there are no cells to choose in the timetable.

Either no timetable form was selected for the season, or the cells are not checkbox cells. Look at the season's “Forms” tab first, then open the form and check the cell types.

### A course shows in the timetable, but not in the schedule or in attendance.

Check that the top row has the days, and that the first cell of each row has a start time and an end time. If courses are already open in the season, you cannot change the form, so fix it in the form for the next season. The schedule also needs the season to have a start date and an end date ([Season management](season-management.md)).

### I made a cell required, but it is empty in earlier syllabuses.

Altsis does not go back and fill in syllabuses made before. It asks the teacher the next time they edit that syllabus.

### We want to use two timetables.

A season can have only one. If the times differ by grade, draw separate rows in one table and give the cells different names, such as “Mon 1” and “Mon 1 lower grades”. Keep in mind that two cells with different names are not reported as overlapping, even when their times do overlap.

### A new item does not show in the teachers' evaluation table.

Check that you are looking at the season you added the item to. Each season has its own items. To use it in another season, add it there too.

### I chose the wrong type, and a few people have already written in it.

The safe way is to add a new item with the right type and copy the text over. If you empty every value written in the old item, down to the last student, the lock opens and you can delete it.

### We want to use last year's items again this year.

Copy last year's season when you create the new one, and they come along ([Season management](season-management.md#copy-a-season-to-make-the-next-one)). If the season already exists, turn last year's items into a pack and apply it before anyone writes evaluations ([Start from a template](templates.md)).

### Can each course have different items?

Every course in a season uses the same items. If something is only for a few courses, try collecting it with an activity on the course board instead of adding an item ([Activities](../user-guide/forms.md)).

## See also

- [Start from a template](templates.md): bring in ready-made timetables and syllabuses
- [Season management](season-management.md): connect forms to a season and activate it
- [Evaluation](../user-guide/evaluation.md): the screen where teachers write evaluations
- Lessons: [Make a timetable form](../learn/forms.md#timetable), [The syllabus form and the editor](../learn/forms.md#syllabusform), [Choose what to evaluate](../learn/forms.md#evalform)
