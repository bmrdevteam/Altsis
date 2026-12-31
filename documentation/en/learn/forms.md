<!-- guide-source-ko: sha256-08e368ece0ca281f -->
# Make your school's forms

Shape timetables, syllabuses, evaluations, records, and printed documents the way your school does them.

## Start from a template <!-- starter -->

Pick a form another school uses and adjust it, instead of starting from nothing.

- **Who**: Admin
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

Draw the days and periods just as your school runs them.

- **Who**: Admin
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

Learn the editor's blocks and tables while you finish a syllabus form.

- **Who**: Admin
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

- Blue cells fill in by themselves. Teachers write in the “Input” cells.
- A file cell takes up to 20 pictures or files.
- Once teachers start writing syllabuses, you can only add cells.

See also: [Form editor](../features/alt.md#form), [Form management](../admin-guide/form-management.md)

## Choose what to evaluate <!-- evalform -->

Decide what teachers fill in, such as level, score, and comments.

- **Who**: Admin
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

## Create student record items <!-- recordform -->

Create the records your school keeps, such as attendance, counseling, reading, and personal details.

- **Who**: Admin
- **Where**: Manage › School › Records › Add
- **Training**: 13–14

1. Open “Records” in the school screen
2. Add an item and enter its name
3. Choose cumulative if rows keep adding up, or single if there is only one
4. Add fields and choose their types. Number fields can show a total
5. Set what teachers and students can see

**Done when**: A new tab shows in “Records” on a teacher's screen.

**Good to know**

- Set a byte limit on a text field, and Altsis counts 3 for each Korean letter and 1 for each English letter, as NEIS does.
- For homeroom teachers only, choose the assigned students permission and set homeroom teachers when you register users in the season.
- Turn off “Send to AI” for items Alter should not read, such as counseling or health.
- Record items carry over from season to season.

See also: [Student records](../features/alt.md#record), [School management](../admin-guide/school-management.md)

## Report cards and student records <!-- printform -->

Make document forms that fill themselves with student details, evaluations, and records.

- **Who**: Admin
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

Bring evaluations from many subjects and records from many years into one table.

- **Who**: Admin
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
