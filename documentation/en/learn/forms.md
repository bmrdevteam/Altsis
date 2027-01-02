<!-- guide-source-ko: sha256-0d59353af4f6d5f7 -->
# Make your school's forms

Every school has its own curriculum. Shape everything from timetables to report cards the way your school does them.

## Start from a template <!-- starter -->

A blank screen can be daunting. Pick a form another school uses and adjust it.

- **Who**: Admin
- **Group**: Timetables and syllabuses
- **Where**: Manage › Forms › Add › Template
- **Training**: 5

1. Press “Add” in “Manage › Forms”
2. Choose “Template”
3. Look through the previews for one close to your school's
4. Press “Apply”, open the new form from the list, and change its name and cells to fit

<!-- screen form-6: A form that has been changed and saved -->

**Done when**: The new form is in the list. Press its title to open it in the editor.

**Good to know**

- Changing your form does not change the original template.
- To share your own form with other schools, save it as a template and choose who can see it.

See also: [Templates](../features/shift.md#template), [Form management](../admin-guide/form-management.md)

## Make a timetable form <!-- timetable -->

How many periods are in your school day? Draw the days and periods just as your school runs them.

- **Who**: Admin
- **Group**: Timetables and syllabuses
- **Where**: Manage › Forms › Add
- **Training**: 5

1. Create a new timetable form from “Add”
2. Put a table in the editor and enter the days and periods
3. Turn the first cell of each row into a “Time range cell” with start and end times, and the cells for courses into “Checkbox cell”
4. Press “Save”

<!-- screen syl-1: Teachers choose from this timetable when they open a course -->

**Done when**: “Choose classroom and time” shows this table when you open a course.

**Good to know**

- Enter the days in the first row. Korean day names and “Mon” both work. Courses in cells with no day or time do not appear in attendance or on the calendar.
- You cannot change the season's timetable form once it holds timetable data. Settle it before you activate the season.

See also: [Form editor](../features/alt.md#form), [Form management](../admin-guide/form-management.md)

## The syllabus form and the editor <!-- syllabusform -->

The form takes care of what must be written, and teachers write the rest. Finish a syllabus form with blocks and tables.

- **Who**: Admin
- **Group**: Timetables and syllabuses
- **Where**: Manage › Forms › Syllabus
- **Training**: 6–8

1. Add a title with a text block <!-- form-0 k-text -->
2. Add a table block <!-- form-1 k-table -->
3. Choose a cell and connect course information <!-- form-2 c0 -->
4. Add a table for teachers to fill in <!-- form-3 k-table via:form-4 -->
5. Press “Save” <!-- form-5 save -->
6. The form is saved <!-- form-6 -->

**Done when**: “Saved” shows at the top right. Check the empty form in the preview.

**Good to know**

- Blue cells fill in by themselves. Teachers write in the “Enter” cells.
- A file cell takes up to 20 pictures or files.
- Once teachers start writing syllabuses, you can only add cells.

See also: [Form editor](../features/alt.md#form), [Form management](../admin-guide/form-management.md)

## Edit forms already in use <!-- editforms -->

A syllabus in use needs one more cell. Add the cell and keep everything already written.

- **Who**: Admin
- **Group**: Timetables and syllabuses
- **Where**: Manage › Forms, Seasons › Details › Forms

1. Add the new cell to the original syllabus form and save
2. Open the season's “Forms” tab
3. Press “Add cells”

![The “Forms” tab of a season whose syllabuses are already being written](/guide-images/en/2-05-6.webp)

**Done when**: Every syllabus in that season gets one empty cell.

**Good to know**

- Once any course has a time, you cannot change the timetable form.
- If you delete a cell in use or change its type, “Add cells” does not show.

See also: [Form editor](../features/alt.md#form), [Form management](../admin-guide/form-management.md)

## Choose what to evaluate <!-- evalform -->

A score alone cannot describe a student. Decide what teachers fill in, such as level, score, and comments.

- **Who**: Admin
- **Group**: Evaluation and record forms
- **Where**: Manage › School › Seasons › Details › Forms › Evaluation form
- **Training**: 11

1. Open the evaluation form from the “Forms” tab in the season window
2. Press “+ Item” and enter a name
3. Choose a type: text, number, choice, or file
4. Set the evaluation unit to season or school year
5. Decide who writes it and who sees it, then save

<!-- screen evt-4: The items you set become columns in the evaluation table -->

**Done when**: Your items show as columns in a course's “Evaluation” tab.

**Good to know**

- Items grouped by school year are shared by the same subject in both seasons.
- Choose “Teacher (visible to students)” to let students see the result.
- You cannot change items already in use, but you can add new ones at any time.

See also: [Evaluation](../features/alt.md#evaluation), [Form management](../admin-guide/form-management.md)

## Decide who evaluates and who sees it <!-- evaluators -->

Notes between teachers and comments for students are different. Set the “Evaluator” for each item.

- **Who**: Admin
- **Group**: Evaluation and record forms
- **Where**: Manage › Forms › Evaluation

1. Open an evaluation item
2. Choose who writes it in “Evaluator”
3. For items students should see, choose “Teacher (visible to students)”

![What each person sees, by evaluator setting](/guide-images/en/1-07-6.webp)

**Done when**: Students see only the “Teacher (visible to students)” items in their “Evaluation” tab.

**Good to know**

- You cannot change the evaluator once a teacher starts writing.
- An issued document prints every item in its form. Leave teacher-only items out of print forms.

See also: [Evaluation](../features/alt.md#evaluation), [Form management](../admin-guide/form-management.md)

## Create student record items <!-- recordform -->

Your school decides what to keep. Create records such as attendance, counseling, reading, and personal details.

- **Who**: Admin
- **Group**: Evaluation and record forms
- **Where**: Manage › School › Records › Add
- **Training**: 13–14

1. Open “Records” in the school screen
2. Add an item and enter its name
3. Choose “Cumulative” if rows keep adding up, or “Single” if there is only one
4. Add fields and choose their types. Number fields can show a total
5. Set what teachers and students can see

**Done when**: A new tab shows in “Records” on a teacher's screen.

**Good to know**

- Set a byte limit on a text field, and Altsis counts 3 for each Korean letter and 1 for each English letter, as NEIS does.
- For homeroom teachers only, choose a “my students” permission and set homeroom teachers when you register users in the season.
- Turn off “Send to AI” for items Alter should not read, such as counseling or health.
- Record items carry over from season to season.

See also: [Student records](../features/alt.md#record), [School management](../admin-guide/school-management.md)

## Decide who reads and writes records <!-- recordaccess -->

Counseling notes and reading records have different readers. Set the permissions for each item.

- **Who**: Admin
- **Group**: Evaluation and record forms
- **Where**: Manage › Records

1. Choose the “Teacher permission” for the item
2. Set the student, parent, and admin permissions in turn
3. Sign in as a teacher and check that it shows

![The permissions Starlight School chose](/guide-images/en/2-07-4.webp)

**Done when**: The item shows under “Records” in the teacher's left menu.

**Good to know**

- Every new item starts as “Not set”, so nobody sees it.
- If you choose a “my students” permission, only that season's homeroom and assistant homeroom teachers see it.

See also: [Student records](../features/alt.md#record), [Student record forms](../admin-guide/record-forms.md)

## Report card and student record forms <!-- printform -->

Did you copy the same content again at the end of every season? Make forms that fill themselves with student details, evaluations, and records.

- **Who**: Admin
- **Group**: Report cards and documents
- **Where**: Manage › Forms › Add › Print
- **Training**: 9

1. Create a new print form and enter a title
2. Add a table with cells for name and grade
3. Choose a cell and press “Connect data”
4. Choose the name and grade from the season registration
5. Press “Save”, then pick a student in “Documents” on the left to check it

<!-- screen out-1: A report card filled in with a student's details -->

**Done when**: Change the student, and the same form fills in with their details.

**Good to know**

- Add the document number, issue date, and school signature from “Issue info”.
- There are templates for report cards and student records. Adjusting one is quicker.

See also: [Issuing documents](../features/alt.md#print), [Form management](../admin-guide/form-management.md)

## Connect evaluations and records <!-- databind -->

Copying by hand leads to mistakes. Bring evaluations from many subjects and records from many years into one table.

- **Who**: Admin
- **Group**: Report cards and documents
- **Where**: Manage › Forms › Print form › Connect data
- **Training**: 15–16

1. Choose the table row to repeat
2. Choose evaluations in “Connect data”
3. Connect the subject, level, and comments, one to each cell
4. Filter by season or area if you need to
5. Connect a student record table in the same way

<!-- screen out-2: One row for each subject's evaluation -->

**Done when**: Pick a student in “Documents” and you see one row for each subject they took.

**Good to know**

- Records you do not have permission to see come out blank in the document too.
- For an English report card, choose “Subject/English” from the subject items.

See also: [Issuing documents](../features/alt.md#print), [Form management](../admin-guide/form-management.md)

## Make a report card that grows with the courses <!-- repeatrows -->

Students take different numbers of courses. Draw one row, and it repeats for each course.

- **Who**: Admin
- **Group**: Report cards and documents
- **Where**: Manage › Forms › Print

1. Open “Connect data” in a cell of the row to repeat
2. Choose the evaluation in “Table repeat source”
3. Change the student and check that the rows change

![Draw one row, and it grows to the number of subjects the student took](/guide-images/en/2-08-3.webp)

**Done when**: Students with more courses get more rows, and students with fewer get fewer.

**Good to know**

- One table repeats only one kind of data. Use separate tables for evaluations and volunteer work.
- Cumulative records show no rows until you set the repeat.

See also: [Issuing documents](../features/alt.md#print), [Print forms, document numbers, and signatures](../admin-guide/print-forms.md)

## Add document numbers and a seal <!-- docnumber -->

Every paper you issue needs a number so you can find it later. Your school has one number format.

- **Who**: Admin
- **Group**: Report cards and documents
- **Where**: Documents › gear › Numbers and signatures

1. Place “Year” and “No.” and type letters between them
2. Choose when the numbers start again
3. Enter the “Next no.” and check “Next document”

![The “Numbers and signatures” window](/guide-images/en/2-08-4.webp)

**Done when**: “Next document” shows your school's number correctly.

**Good to know**

- In “Next no.”, enter the number after the last one in your paper register.
- To start again each year, keep “Year” in the number.

See also: [Issuing documents](../features/alt.md#print), [Print forms, document numbers, and signatures](../admin-guide/print-forms.md)

## Decide who can issue documents <!-- issuing -->

Only teachers see a new print form. Decide who can view it and who can issue it.

- **Who**: Admin
- **Group**: Report cards and documents
- **Where**: Documents › gear › Issue settings

1. Choose who can see it in “Visible to”
2. Set “View” to “Issued only”
3. Turn on “Request” if you need it

![Issue settings for the certificate of enrollment. Turn on “Request”, and the approval line appears](/guide-images/en/2-08-5.webp)

**Done when**: The form shows in “Documents” for the people you chose.

**Good to know**

- With “Live”, a report card shows as it is, even while it is still being written.
- Turn on “Issue directly” to issue with the “Issue” button, without approval.

See also: [Issuing documents](../features/alt.md#print), [Print forms, document numbers, and signatures](../admin-guide/print-forms.md)

## Share your forms as templates <!-- sharetemplate -->

Use a good form again next year, or share it with other schools.

- **Who**: Admin
- **Group**: Report cards and documents
- **Where**: Manage › Forms

1. Press “Save template” in the form's row
2. Enter a name others will understand
3. In “Share”, choose “Only me”, “Academy”, or “All”
4. Press “Save”

![Who can see a template, by how it is shared](/guide-images/en/2-04-4.webp)

**Done when**: The name shows in the template list when you make a new form.

**Good to know**

- “All” is public right away with no approval, and people in other academies see the maker's name.
- Save it as “Only me” first and try it once.

See also: [Templates](../features/shift.md#template), [Start from a template](../admin-guide/templates.md)
