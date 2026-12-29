<!-- guide-source-ko: sha256-76893f9c0507b520 -->
# Permission settings

A season is what Altsis calls a term, and each season has three permissions: opening courses, enrolling in them, and writing evaluations. An admin opens and closes them as the time comes. You can also open one for a single person.

- **Who**: School admins, academy admins
- **Where**: Manage › Seasons › Details › Permissions
- **First**: Register people in the season and activate it ([Season management](season-management.md))

## Turn course opening, enrollment, and evaluation on and off

The “Permissions” tab in the season window has three rows and six buttons. A green “Y” means the permission is open. A red “N” means it is closed. In a new season, everything starts at “N”.

![The “Permissions” tab during enrollment. Students enroll. Teachers edit their courses and invite students](/guide-images/en/2-10-1.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Teacher | Sets it for everyone registered as “Teacher” this season. |
| ② | Student | Sets it for everyone registered as a student. |
| ③ | Set | Makes a different choice for one person. |

To change one, press the “Y” or the “N”. It looks like a label, but it is a button. Altsis asks whether you really mean it, and when you press “OK” it changes on the spot. There is no separate save button.

The same row opens different things for teachers and for students.

| Permission | Open for teachers | Open for students |
|---|---|---|
| Course opening permission | They open, edit, and delete courses. | They open courses of their own. |
| Enrollment permission | They invite students to their courses or remove them. | They enroll in courses and cancel. |
| Evaluation permission | They write evaluations for the courses they teach. | They write self-evaluations. |

The middle row is the one people mix up. Students are the ones who enroll, so it seems fine to leave the teacher column closed. But teachers need this permission too, to add a transfer student to a course or take out someone who enrolled by mistake ([Courses](../user-guide/courses.md)).

### Menus that appear when a permission opens

When a permission opens, people see new items in their left menu. Anyone already signed in has to refresh the page first. Always add that one line when you announce that it is open.

![When the door opens, a new menu shows under “Courses”](/guide-images/en/2-10-2.webp)

Attendance, student records, and boards have nothing to do with these three permissions. Course teachers can take attendance at any time ([Attendance register](../user-guide/attendance.md)), and each record item has permissions of its own ([Student record forms](record-forms.md)).

Who can use Alter is decided by the school, not by the season ([AI and usage](ai-settings.md)).

### Evaluation permission and evaluators

To write an evaluation, a person has to pass two gates. One is the “Evaluation permission” in this table. The other is the “Evaluator” chosen for each evaluation item. Only a school admin can write while the evaluation permission is closed.

| Evaluation permission | Evaluator for the item | Who can write |
|---|---|---|
| Teacher “Y” | Teacher, Teacher (visible to students) | The course teachers write. |
| Student “Y” | Student | The students write for themselves. |
| Teacher “Y”, Student “N” | Student | Teachers cannot write, and students cannot write yet either. |
| Teacher “N” | Teacher | Teachers cannot write. |

If you are collecting self-evaluations and students cannot write, check whether the student column is still at “N”. You choose evaluators in the “Forms” tab of the season ([Form management](form-management.md#choose-the-evaluator-what-students-can-see)).

## A season's calendar of permissions

Course opening, enrollment, and evaluation each have a time to open and a time to close. If everything is open from the start, courses appear and class lists change at any moment. Work can only be finished if there is a day when the permission closes.

![A calendar of permissions for Season 1. Keep each one at “Y” only while its bar is colored. Approval needs no permission](/guide-images/en/2-10-3.webp)

| When | What to do with permissions | What to check before moving on |
|---|---|---|
| Two or three weeks before school starts | Open “Course opening permission” for teachers. | Subjects, classrooms, and forms are all in place ([Season management](season-management.md)). |
| The day before enrollment | Change nothing. | Every course teacher has approved. A course that is not approved does not show in the enrollment list. |
| Enrollment day | Open “Enrollment permission” for students and teachers. | You have set the maximum credits. |
| The day the change period ends | Close “Enrollment permission” and “Course opening permission”. | Homeroom teachers have checked that no student is below the minimum credits. |
| End of the season | Open “Evaluation permission” for teachers and students. | The evaluation items are all there ([Form management](form-management.md#make-evaluation-items)). |
| Before report cards go out | Close “Evaluation permission”. | No course has empty cells. |

Course opening and enrollment can overlap for a few days. Even after enrollment starts, someone will need to fix a capacity or a line in a syllabus. But once even one student has enrolled, the time of that course cannot change, even with the permission open ([Courses](../user-guide/courses.md)).

If you want self-evaluations first, open the evaluation permission for students a week earlier. Teachers can then read what students wrote before they write their own.

> [!WARNING]
> **It does not open by itself at a set time**
> You cannot schedule a permission to open. If you told everyone that enrollment opens at eight in the evening, someone has to press “N” at eight. Decide ahead who will open it and who will close it, and tell people that “Enrollment” shows up when they refresh the page.

## What stops when a permission closes

When you change a permission to “N” in the “Permissions” tab of the season window, writing stops. Reading goes on as before.

![What stops and what goes on when permissions are closed](/guide-images/en/2-10-4.webp)

### Do school admins need permission too?

Of the three, only evaluation is different. A school admin can open the evaluation table and edit it even while the permission is closed. To fix one typo just before report cards go out, you do not have to reopen the permission for the whole school.

Course opening and enrollment do not work that way. For these two, an admin follows the permission on their own registration. If they are registered as “Teacher” and the teacher permission is closed, even an admin cannot edit a course or add a student. If someone will step in for urgent work, [open it for that one person as an exception](#open-a-permission-for-one-person-exceptions).

Approving a syllabus is the one thing in this picture that only the course teachers do. They can do it while permissions are closed, and not even an admin can press it for them. If a teacher has left and a course is stuck without approval, it moves again only when you change its teacher.

## Open a permission for one person: exceptions

Sometimes one person needs something different, like a student who transfers in after enrollment is over. Add an exception with “Set” in the “Permissions” tab.

1. In the “Permissions” tab, press “Set” in the “Enrollment permission” row.
2. Under “Add exception”, find the name and choose it. Only people registered this season show up.
3. Check that the next box says “Allowed”. To block someone, choose “Not allowed”.
4. Press “Add”. When the name shows under “Exceptions”, the permission is open.
5. When the work is done, press “Delete” in that row. The person is back to the same as everyone else.

The switches under “By role” in the same window are the permissions for all teachers and all students. They change right away without asking, so take care not to touch them when you only meant to add an exception.

![Closed for everyone, open for two people](/guide-images/en/2-10-5.webp)

An exception comes before what you set for everyone.

| That person's exception | When everyone is “Y” | When everyone is “N” |
|---|---|---|
| None | Open | Closed |
| Allowed | Open | Open |
| Not allowed | Closed | Closed |

Even after you close a permission for the whole school, it stays open for anyone listed as “Allowed”. The table shows only “N” and gives no sign that there are exceptions. On the day you close a permission, press “Set” in every row and clear the “Exceptions” list.

> [!NOTE]
> **When to use this**
> Use it for one person with a reason: a teacher who needs one more day for evaluations, an admin who will handle enrollments for others, a student who wants to try opening a course. If you have more than five exceptions, ask yourself whether the open period is too short.

## If you opened the wrong permission

If you pressed the wrong cell in the “Permissions” tab, change it back to “N”. The permission closes right away. But what people did while it was open does not undo itself.

| Opened by mistake | Where to look | How to put it back |
|---|---|---|
| Course opening for students | Courses › All courses | A course that is not approved takes no enrollments. Its teacher deletes it. |
| Enrollment for students | “Enrolled/Capacity” for each course | The enrollments stay. A teacher takes students off the list with “Remove from course”. |
| Evaluation for teachers | Let the teachers who started writing know | What they wrote is still there. They carry on when the time comes. |

Deleting a course and removing a student need permission too. While you put things back, open it as an exception for the one person who will do the work.

Closing too early is easier to fix. Open it again. But if a teacher was writing evaluations at that moment, the last row may not have been saved. Before you close it, it is better to say once, “Evaluations close at six today.”

## Common questions

### I opened the permission, but people say they do not see the menu.

Ask them to refresh the page. If it is still missing, check three things in order: whether the season chosen at the top is this season, whether the person is registered, and whether they are on the exceptions list as “Not allowed”.

### It will not open for just one person.

When you change someone's role, their permissions change to those of the new role. But a person whose role was changed long ago, or who was loaded from a past season, may still have old permissions. Change the permission for everyone to “N” and then back to “Y”, and it lines up again.

### What about someone I register after opening a permission?

They follow the permissions as they are at that moment. It works the same whether you add them with “Register users” or all at once with “Load registrations from a previous season”.

### I am an admin, but I cannot add a student to a course.

The enrollment permission on your own registration is closed. Add yourself as “Allowed” in “Set”. If you are not registered, register yourself as “Teacher” first.

### Is there a permission to open for parents?

Not in this table. You decide what parents see with the feature switches ([School management](school-management.md)), the record items ([Student record forms](record-forms.md)), and the document forms ([Print forms, document numbers, and signatures](print-forms.md)).

## See also

- [Season management](season-management.md): registering and activating a season
- [Form management](form-management.md): choosing an evaluator for each evaluation item
- [Courses](../user-guide/courses.md): what teachers do once the permission is open
- Lessons: [Open permissions and start](../learn/season.md#activate), [Enroll in courses](../learn/class.md#enroll)
