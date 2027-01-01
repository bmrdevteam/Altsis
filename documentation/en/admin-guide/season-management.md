<!-- guide-source-ko: sha256-0b7375b5b486eca3 -->
# Season management

A season is one term of the school year, the place where people, subjects, classrooms, and forms meet. If even one of them is missing, the next person's work stops. This document covers preparing and activating your first season, and copying a past season to move on to the next.

- **Who**: School admins, academy admins. Only academy admins deactivate the accounts of graduates
- **Where**: School admins: Manage › Seasons. Academy admins: Academy admin › Schools › Details › Seasons
- **First**: Create accounts and assign them to the school ([User management](user-management.md)), and draw the timetable and syllabus forms ([Form management](form-management.md))

## The order for preparing a season

Create the season in **Seasons** on the school screen, then fill in the tabs of the season window one by one from the left. When all of them are filled in, activate it. This work should be finished in February, not on the first day of school.

![The order of the tabs is the order of the work](/guide-images/en/2-09-1.webp)

If you have a past season, you do not need to fill in everything from the beginning. Start with [Copy a season to make the next one](#copy-a-season-to-make-the-next-one).

## Add a season

You create a new season in **Seasons** on the school screen. First decide when the season begins and ends.

1. Press “Add” at the top of the “Seasons” screen.
2. Enter the “School year” and “Season”. Both are required.
3. Choose the dates for “Season start” and “Season end”.
4. Press “Create”. The season window opens next.

![The “Add season” window. The first time, you do not choose a season to copy](/guide-images/en/2-09-2.webp)

The dates have no asterisk, but do not leave them empty. The class dates in attendance and the course times in the schedule come from this period. A season does not close by itself when its last day passes, though. Closing it is a person's job ([Deactivate a past season](#deactivate-a-past-season)).

You can create only one season with the same name in the same school year. If you try another, you see “A season with the same name already exists in that school year.” The end date cannot come before the start date either.

> [!WARNING]
> **Always write the school year the same way**
> You can write anything as the school year and season name. That is a reason to be more careful. If you write “2027 school year” for the first season and “2027” for the second, Altsis sees two different years. Evaluations grouped by school year do not carry over ([School years and evaluation item names](#school-years-and-evaluation-item-names)).

### Basic info and credit limits

The first tab of the season window is “Basic info”. Here you change the school year, the season name, the dates, and the limits on credits. Press “Edit” at the right of each row you change, or it is not saved.

![The “Basic info” tab of the season window](/guide-images/en/2-09-3.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Tabs | Fill them in from the left. “Delete” is where you delete the season. |
| ② | School year and season name | When you change them, the new names go into courses and registrations that already exist. |
| ③ | Minimum and maximum credits | Left empty, they mean “No limit”. |
| ④ | Activate | Press it last of all, when everything is ready. |

Enter credits as a whole number of 0 or more. The minimum cannot be larger than the maximum. Enrollment over the maximum is blocked. The minimum only shows on the student's screen and blocks nothing. Finding students who are short remains the homeroom teacher's job.

## Register users in the season

Even with an account, someone who is not registered in the season does not see “Courses”, “Records”, or “Documents”. In the **Users** tab of the season window, register the teachers, students, and parents who will be part of this season.

Register teachers first. You choose a student's homeroom teacher from the teachers already registered in this season.

1. Press “Register users” in the “Users” tab.
2. In the list on the left, check the people who share the same role, grade, and homeroom teacher.
3. On the right, choose the “Role” and fill in the other fields.
4. Press “+ Register users in the season”.
5. When the progress bar is full, press “OK”.

![“Register users”. Four students in the same class are added at once](/guide-images/en/2-09-4.webp)

What you enter on the right goes to everyone you checked. Register one group at a time, such as Haram Kim's Grade 10 class and then Eunho Lee's Grade 11 class, and you will not have to fix anything twice.

| Role | Fields to fill in | Good to know |
|---|---|---|
| Teacher | “Role” only | Add every teacher, including those without a homeroom. |
| Student | Grade, group, homeroom and assistant homeroom teacher | Settle on one way to write grades, “10” or “Grade 10”. |
| Parent | “Role” only | Link their children from the student's row after you register them. |

If a name is not in the list on the left, that person's account is not assigned to your school yet or has been deactivated ([User management](user-management.md)).

A person can be registered only once in a season, with one role. Register someone who is both a teacher and a parent as “Teacher”.

### Link parents to their children

When the parents are registered too, press “Edit” in a student's row in the **Users** tab and choose the guardians in the “Parent” field. You can link up to six people to one student. Teachers at your school who are also parents appear in the list too.

For siblings, select their rows together and press “Edit” above the table to link them at once. The guardians you choose are added, and guardians already linked stay. To remove a link, use the row of that student.

When you have linked everyone, press “To clean up” above the table. It gathers the parents who are not linked to any child. You are done when it is empty.

> [!NOTE]
> **If you chose the wrong role**
> If you added a teacher as “Student” by mistake, press “Edit” in that row and change the role to “Teacher”. The permissions change to a teacher's along with it. If the person should not be there at all, “Delete” the row. Only the season registration is deleted. The account stays.

## Build the subject list

You add subjects in the **Subjects** tab of the season window. Teachers choose from this list when they open a course. If one person writes “Literature” and another writes “Exploring literature” for the same course, the report card shows two subjects. That is why the names are kept in one place.

Set the header first. Divide the columns with a slash, as in “Area/Subject”, and press “Save”. A table with two columns appears. Then press “+ Subject” to add rows one by one.

![A subject list with the item “English” added](/guide-images/en/2-09-5.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Subject and area | Choose whether to see the subjects, or only the names of the areas, the first column. |
| ② | Header | Changes the names and number of columns. |
| ③ | Excel | Adds many subjects at once. |
| ④ | + Item | Adds a value that goes with each subject, such as an English name. |
| ⑤ | Order | Drag to move. This becomes the order of the list teachers choose from. |

If you reduce the number of columns in the header, the values in those columns are erased. You are asked first, with the number of values that will go. On a phone, press a subject to open a window where you can edit it.

### Add subjects with Excel

1. Press “Excel”, then “Download” to get the file. The first row is the header.
2. Fill in the file, save it, and choose it in “Choose file”.
3. Check whether the label on each column reads “Subject” or “Item”. If it is wrong, press it to change it.
4. Press “Save”, and check the number in the window that asks how many subjects will replace the list.

![Choose a file, and each column shows what it will be added as](/guide-images/en/2-09-6.webp)

> [!WARNING]
> **Excel replaces the list. It does not add to it**
> When you save, the list in the file takes the place of the whole current list. Subjects that are not in the file disappear. Items are different. Values of items that are not in the file stay. To add just a few subjects, use “+ Subject”, or download the current list and write below it.

## Items (names in other languages)

Next to a subject's name, you can attach items such as its English or Chinese name or a course code. You do this in the **Subjects** tab of the season window. Enter them ahead of time, and you will not have to translate subject names one by one when you issue English report cards.

1. Press “+ Item”, enter the name “English”, and save it. One more column appears.
2. Press “Edit” in a subject's row and enter its English name.
3. Choose “Area” at the top, and you can enter the same item for the names of areas too.

Print forms use these values through “Connect data”, as “Subject/English” and “Area/English” ([Form management](form-management.md#subject-items)). Courses, enrollment, and evaluations keep using the original name.

The values of an item are kept with the school, not the season. If a subject has the same name next season, you do not have to enter them again.

If you rename an item, you need to choose it again in the print forms that used it. If you delete an item, the values you entered are deleted with it.

## Build the classroom list

In the **Classrooms** tab of the season window, enter not only classrooms but also the greenhouse, the workshop, and the sports field. Any place two courses cannot use at the same time is a classroom. When a place is in the list, Altsis can stop clashes as teachers choose their times ([Opening a course](../user-guide/courses.md)).

Enter a name in the empty row at the top of the table and press “Add”. It is saved right away. If you have many, use “Set in bulk from file” to add them with Excel. Download the template, enter the classroom names from cell A2 down, and upload it. This too replaces the whole current list, and the same name cannot be entered twice.

> [!WARNING]
> **Do not change names during the season**
> When you change a name in the subject or classroom list, courses that are already open do not change with it. If you rename “Workshop” to “Craft room”, old courses stay in the Workshop and new ones go into the Craft room. It is the same room, but Altsis cannot stop the clash.

## Choose the season's forms

A season does not pick up the forms you have drawn on its own. Choose this season's timetable and syllabus in the **Forms** tab of the season window.

![The “Forms” tab. The syllabus form is not chosen yet](/guide-images/en/2-09-7.webp)

Press “Select” under “Timetable form” or “Syllabus form”, then press “Select” next to the form you want in the list. Once you choose, the button shows the form's name. The “Evaluation form” is not something you choose. You create its items right here ([Form management](form-management.md#make-evaluation-items)).

What the season holds is not the original but a copy from the moment you chose it. If you edit the original later, the season's form stays as it was. To use the edited form, you have to choose it again.

## Activation, and when forms lock

Activating a season does not lock its forms right away. When you press “Activate”, you are warned that the forms cannot be changed later, but what locks a form is the first thing someone writes in it.

| Form | When it locks | What you can still do |
|---|---|---|
| Timetable form | As soon as one course has a time | It cannot be changed. |
| Syllabus form | As soon as one syllabus has content | Add cells to the original, then bring them in with “Add cells”. |
| Evaluation form | One item at a time, once it has a value | Add new items, and delete items not used yet. |

Be most careful with the timetable form. Before the first course opens, look once more with the teachers at how many periods there are and when lunch is. To go back, you would have to delete every course that has a time.

You can change everything else whenever you like. Dates, credits, registrations, subjects, classrooms, and permissions can all be changed after activation.

## Check before you activate

Before you activate the season, go through the tabs of the season window from the left once more.

| Where to look | This is right | What happens if it is missing |
|---|---|---|
| Basic info | There is a start date and an end date. | Attendance has no class dates. |
| Users | The numbers of “Teacher” and “Student” are right, and every student has a grade and a homeroom teacher. | People do not see the menus, or homeroom teachers cannot write records. |
| Subjects | Every subject teachers will open is there. | Courses cannot be created. |
| Classrooms | Every shared room is there. | Clashes cannot be stopped. |
| Forms | The timetable and syllabus show the name of a form. | There are no cells for choosing a time or writing a plan. |
| Permissions | Only what you want to open now is “Y” ([Permission settings](permission-settings.md)). | The menu has no “Open a course”. |

If your school uses AI, an admin can also ask Alter. Ask “Is anything missing for 2027 Season 1?”, and it counts the empty places for you. It cannot tell whether the names are right, so have a person look through it once.

### Activate the season

Press “Activate” at the bottom of the “Basic info” tab, then press “OK”. When the status in the list changes to “Enabled”, the season appears at the top of the screen for everyone registered in it. People who were already signed in need to refresh to see it.

When is a good time to press it? The first day of school is too late. Teachers see “Courses” only after the season is activated, and only then can they write their syllabuses. The day teachers begin to open courses, some day in February, is about right.

## Copy a season to make the next one

Use “Choose a season to copy” in **Seasons › Add** on the school screen to model a new season on a past one. Subjects, classrooms, forms, permissions, and registrations come along.

![The order for moving to the next season](/guide-images/en/2-11-1.webp)

First finish last season's evaluations and close its three permissions ([Permission settings](permission-settings.md)). The window for creating the new season is the same as in [Add a season](#add-a-season).

1. Press “Add” and enter the new school year and season, and the start and end dates.
2. Press “Choose season”, then “Select” in the row of the season you want to copy.
3. To bring the events too, check the two boxes that appear below.
4. Press “Create”.
5. Press “Details” next to the new season in the list to open it. When you copy a season, the window does not open by itself.

![Choose a season to copy, and two boxes ask whether to bring its events](/guide-images/en/2-11-2.webp)

Courses, enrollments, and evaluations do not come along. Teachers open the new season's courses themselves. They can load a past syllabus and edit it ([Opening a course](../user-guide/courses.md)).

![What comes along from last season, and what does not](/guide-images/en/2-11-3.webp)

### Copy the season's events too

| Box | What is copied | What to check afterward |
|---|---|---|
| Copy recurring events too | The school's recurring events, and the personal recurring events of everyone registered | Whether a meeting you no longer hold is still there |
| Copy school calendar too | One-time school events you added last season | Whether the weekdays and holidays are right |

Recurring events keep their weekday and time, and run to the end of the new season. One-time events are different. They move by the number of days between the start dates of the two seasons. An event that was on a Monday can land on a Tuesday, so look at them one by one. Events are copied only when both seasons have start and end dates.

## What to check again in a copied season

A copied season holds last season as it was on its final day. Look through it again before you activate the new season.

| What came along | Why look again | What to do |
|---|---|---|
| Three permissions | If they were open when you copied, they are open in the new season too. | Change them all to “N” before you activate. |
| Permission exceptions | Last season's “Allowed” and “Not allowed” are still there. | Press “Set” in each row and clear them. |
| Timetable and syllabus forms | They are copies from the moment you chose them last season. | If you edited the originals over the break, choose them again in “Forms”. |
| Evaluation items | They have the same names as last season's. | Adjust the names only when the school year changes. |
| Subjects and classrooms | Subjects and rooms you no longer have are there too. | Delete and add. |
| Registrations | Grades, homeroom teachers, and parent links are last year's. | [Move students up a grade](#move-students-up-a-grade-and-change-homeroom-teachers) and change homeroom teachers. |

Permissions are missed most often. If you copy a season while evaluations are being written, the evaluation permission is open in the new season from the first day. That is why it is better to close last season's permissions first and then copy.

> [!NOTE]
> **Moving from the first season to the second**
> This is much easier. Write the school year exactly as in the first season, and leave grades and homeroom teachers as they are. Update only the students who transferred or took leave, and the teachers who changed.

## Clean up graduates and transfers

If you copied the season, the Grade 12 students who graduated are still on the new season's list. If you move everyone up a grade with them there, they mix with next year's Grade 12, so take them out first.

In the “Users” tab of the new season, press “Student”, check the Grade 12 students, and press “Delete”. Only their registration in the new season is deleted. Last season's registration, grades, and student records stay as they are.

Accounts are closed separately. What to do depends on why the person is leaving.

| Who is leaving | In the new season | The account |
|---|---|---|
| Graduates | Delete the registration. | Deactivate it once they have all their report cards. |
| Students who transfer during a season | Do not register them. | Deactivate it after you issue their last document. |
| Teachers who leave | Change the homeroom teacher first, then delete the registration. | Deactivate it when their evaluations are finished. |
| Parents of graduates | Find them in “To clean up” and delete them. | Deactivate it if they have no other children here. |

You deactivate accounts in **Academy admin › Users**. Check the people and press “Deactivate selected”. They can no longer sign in, but their records stay ([User management](user-management.md)). Deactivated accounts are left out by themselves when you copy a season. If you are creating the new season after graduation, the quickest way is to close the accounts first and then copy.

> [!WARNING]
> **Do not delete registrations from past seasons**
> Even if a student transferred during a season, keep their registration in that season. If you delete it, the student disappears from the season's list, and you cannot choose them later when you need their records or report card.

## Move students up a grade and change homeroom teachers

You change the grades of students who move up in the **Users** tab of the season window, one whole grade at a time. If you change 10 to 11 first and then 11 to 12, the Grade 10 students you just moved also end up in Grade 12. So start from the highest grade.

![Start from the highest grade. The other way around, two grades mix](/guide-images/en/2-11-4.webp)

1. Press “Student” in the “Users” tab.
2. Press the “Grade” header to sort the table by grade, and enter “11” in the search box.
3. Press the box at the very top to check every student found. The search also looks in names and IDs. If students from other grades with 11 in their ID are mixed in, uncheck those rows.
4. Press “Edit” above the table and enter “12” in “Grade”.
5. Press “Edit” at the bottom of the window. When the bar is full, press “OK”.
6. Find “10” and change it to “11”. When you finish, register the new students.

![Find and check only Grade 11, then move them up to 12 in “Edit users in bulk”](/guide-images/en/2-11-5.webp)

In the “Edit users in bulk” window, only the fields you touch change. Fields you leave empty keep each person's own value. If the students share a group and a homeroom teacher, you can enter those at the same time.

> [!WARNING]
> **Choose one role at a time**
> “Role” is the one exception. Everyone you checked changes to the role shown in the window. If students and teachers are checked together when you press “Edit”, a teacher can become a student. Press “Student” or “Teacher” above the table before you begin.

### What changes with the homeroom teacher

When the homeroom teacher changes, who can see the records changes too. Record items set to “my students” open to the teachers listed as homeroom or assistant homeroom teacher in that season ([Student records](../user-guide/archive.md)). Last year's homeroom teacher does not lose access right away. While the past season stays open, they can choose it and keep opening the records of the students they had last year ([Student record forms](record-forms.md)).

Finish all of this before you open enrollment. The grade shown on a course's student list is the grade at the moment the student enrolled.

## School years and evaluation item names

Change the names of evaluation items whose “Evaluation unit” is “School year” only when the school year changes. If you change a name in the second season, it no longer connects to what was written in the first.

![Items grouped by school year connect only within the same school year](/guide-images/en/2-11-6.webp)

When a student continues in the second season with a subject from the first, items whose “Evaluation unit” is “School year” bring what was written in the first season into the second season's course ([Evaluation](../user-guide/evaluation.md)). The connection is made by text. Three things have to match exactly.

| What has to match | This breaks it |
|---|---|
| School year | “2026 school year” and “2026” |
| Subject, both the area and the subject | “Korean/Exploring literature” and “Humanities/Exploring literature” |
| Name of the evaluation item | “Comments” and “Detailed comments” |

When the school year changes, the connection starts over. Last year's writing does not fill the new year's empty cells. That is why February is a good time to tidy up subjects and polish item names. The English names attached to subjects are kept with the school, so if the subject names stay the same, you do not have to enter them again.

## Deactivate a past season

Activating a new season does not close the past one by itself. Both seasons stay “Enabled”.

![The season list. Only the last season before this one is still active. At the top right is where everyone chooses a season](/guide-images/en/2-11-7.webp)

People choose a season at the top of the screen and move between them. Whether to close the past season is your decision.

| | Keep it active | Deactivate it |
|---|---|---|
| People's screens | They choose the past season and look back at its courses and evaluations. | It disappears from the list at the top. Not even admins can choose it. |
| Moving to the new season | Each person has to choose the new season at the top. | They are moved to the new season the next time they open Altsis. |
| Dashboard | Counts each student and teacher in the two seasons once. Courses and enrollments are added together. | Only this season is counted. |

This is what we suggest. Close all the permissions, and keep only the one season just before this one active, because new homeroom teachers will need to read last year's evaluations. Deactivate the older ones. Press “Deactivate” in “Basic info” in the season window, and if you need the season again, bring it back at any time with “Activate”. Nothing is deleted.

> [!NOTE]
> **What to say on the first day of a new season**
> Altsis remembers the season each person chose last. If two seasons are open, tell everyone this on the first day: “Please choose 2027 Season 1 at the top of your screen.” That halves the questions about not seeing the new season's courses.

## What to set up again: boards, scheduled runs, and AI app connections

When a new season opens, something that worked yesterday may seem to have stopped. It is not broken. It is tied to last season. An admin cannot move everything for everyone, so tell people in the first week what each of them needs to do.

| What | In the new season | Who does it |
|---|---|---|
| “All seasons” boards | They carry on as they are. | Nothing to do. |
| “This season only” boards | They stay in last season. To keep using one, save it as a template and create a new board ([Boards](../user-guide/boards.md)). | Board managers |
| Course boards | Create a new one in the new course. | Course teachers |
| Scheduled runs | They keep reading last season's data. Delete them and create new ones ([Scheduled runs and memory](../user-guide/alter-schedule.md)). | The teacher who made them |
| AI app connections | They see only the season chosen when they were connected. Disconnect and connect again ([Connect an outside AI app](../user-guide/alter-external-ai.md)). | The person who connected them |
| Links between parents and children | They come along when you copy a season. Link the guardians of new students. | School admins |
| Student records | They belong to the student, so they carry on as they are. | Nothing to do. |

The scope you chose when you made a board proves its worth on the day the year changes. For a board that goes on year after year, such as teachers' meetings, tell people ahead of time to choose “All seasons”. The scope cannot be changed later.

## Delete a season

Press “Delete” in the **Delete** tab of the season window, then press “OK”, and the season is deleted. Its registrations, courses, enrollments, and evaluations disappear with it, and you cannot bring them back. Events that came from its courses are deleted too. Student records stay. Use this only for a season no one has used.

## Common questions

### I activated the season, but someone says they do not see “Courses”.

Check that the person is registered in this season. If they are, ask them to refresh and choose the new season at the top. If they see “Courses” but not “Open a course”, the permission is closed ([Permission settings](permission-settings.md)).

### I am an admin. Do I need to register in the season too?

You can prepare a season without being registered. To open a course or see the evaluation table, you need to be registered as “Teacher”. Even admins get the “Courses” menu through registration.

### I made the season wrong.

If only the name or dates are wrong, fix them in “Basic info”. To remove it completely, see [Delete a season](#delete-a-season).

### Can I bring in settings from another school?

Get the file with “Download” in the season list. Then add it with “Upload files”, under “Choose season” in “Add season”. Subjects, classrooms, forms, and permissions come in. People do not. The file does not hold anyone's name or ID either.

### I copied the wrong season.

If no one has opened a course in the new season yet, delete it in its “Delete” tab and create it again. The season you copied from is not harmed. But if you brought the events too, they stay on the calendar even after you delete the season. Copying again would give you two sets, so delete them from the calendar first.

### Can I bring in only the people from a past season?

Yes. The “Users” tab of an empty season has “Load registrations from a previous season”. Choose a season, and the people come in right away, with no question asked. If even one person is registered, this button does not appear. Permissions follow the settings of the season you bring them into ([Permission settings](permission-settings.md)).

### I want to correct a wrong evaluation from last season.

If last season is active, a school admin can choose it at the top and correct it. If you deactivated it, activate it for a while. Documents already issued do not change, so issue them again if you need to ([Issuing documents](../user-guide/docs.md)).

### Should I delete old seasons?

No. If you only want them out of sight, [deactivating them](#deactivate-a-past-season) is enough.

## See also

- [Permission settings](permission-settings.md): Open and close course opening, enrollment, and evaluation permissions
- [Form management](form-management.md): Timetable, syllabus, and evaluation forms
- [User management](user-management.md): Create and deactivate accounts
- Lessons: [Create a season](../learn/open.md#term), [Add subjects](../learn/open.md#subjects), [Register people in the season](../learn/season.md#register), [Copy it for the next season](../learn/season.md#nextterm)
