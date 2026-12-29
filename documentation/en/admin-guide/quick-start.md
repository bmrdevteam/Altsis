<!-- guide-source-ko: sha256-9ee2c3128e4643ef -->
# Quick start for admins

Here, in order, is only what you need to take a new academy to its first season, which is one school term. Six steps are enough. The document linked in each step has the details.

- **Who**: Step 1 is for the owner, 2 and 3 for an academy admin, and 4 to 6 for a school admin. An academy admin can do 4 to 6 as well
- **Where**: “Owner” in the left menu for the owner, “Academy admin” for an academy admin, “Manage” for a school admin
- **First**: Write down on paper the names you cannot change later. If your school is already running, copy the previous season in [Season management](season-management.md)

## Six steps to open a school

You can choose the next thing only when the one before it exists. Without subjects, no one can open a course. Without accounts, there is no one to register in a season.

![The order for opening a school. Green is done once, yellow is for forms and seasons](/guide-images/en/2-01-5.webp)

You go back and forth between the fourth and the fifth. Make the timetable and syllabus forms before the season, and write the evaluation items inside the season after you create it.

You do not have to finish in one sitting. Teachers and students cannot see a season until you activate it. Fill it in slowly, while mistakes still cost nothing.

## Names you cannot change later

Some things about an academy, a school, an account, or a form cannot be changed once you set them. Write them on paper first and read them over with someone else.

| What you cannot change | Why | Where |
|---|---|---|
| Academy ID and name | They are used in the sign-in address and on screen. | [Academy management](academy-management.md) |
| School ID and name | They are used in the address and on every screen. | [School management](school-management.md) |
| User ID | It is that person's name tag for life. You can still change the person's name. | [User management](user-management.md) |
| Name of a student record item | What is written about students is attached to the name. | [Student record forms](record-forms.md) |
| Cells of a form already in use | The values already entered would have nowhere to go. | [Form management](form-management.md) |

## 1. Create an academy

This is for the owner. If your school did not install its own server, ask whoever runs the server.

1. Sign in with the academy ID **root** and the owner account.
2. In the left menu, open **Owner** and press “Add”.
3. Enter the academy ID and name and the first admin's ID and name, and press “Create”.
4. Copy the admin password from the result window and hand it to the admin in person. You cannot see it again after you close the window.
5. Open the academy, set the limits in “Plan”, and turn on the features you want in “On and off”.

Details are in [Academy management](academy-management.md).

## 2. Create a school

This is for an academy admin.

1. Sign in with the academy ID and the admin account you received, and change the password first.
2. In **Academy admin › Schools**, press “Add” and choose “Start blank” or “Template”.
3. Enter the school ID and name and press “Add”.
4. In **Academy admin › Users**, press “Details” next to your own name and register the new school in “Schools”. The person who creates a school is not added to it automatically.

Details are in [School management](school-management.md). If this is your first time, we suggest a [template](templates.md) that comes with forms.

## 3. Register users

This is for an academy admin. You create accounts for teachers, students, and parents from one Excel file.

1. In **Academy admin › Users**, press “Add” and choose “+ Create users in bulk”.
2. Download the template and fill in the ID, name, and password, starting from cell A2.
3. Upload the file and look for “Validation passed”.
4. Choose the school and press “Create”.
5. For anyone who will be a school admin, open “Details”, go to “Schools”, and turn on “Admin of this school”.

Give each person a different first password, and ask them to change it in **Settings › Profile** after they sign in. Details are in [User management](user-management.md).

## 4. Prepare your forms

This is for a school admin. The timetable and syllabus forms have to be there before the season.

1. In the left menu, open **Forms** and press “Add”.
2. Make the timetable and syllabus forms, or bring them in from “Template” ([Form management](form-management.md), [Templates](templates.md)).
3. On the school's settings screen, open “Records” and decide the student record items ([Student record forms](record-forms.md)).
4. If you have documents to print, such as a report card, make a print form ([Print forms, document numbers, and signatures](print-forms.md)). You can do this during the season.

## 5. Create a season and fill it in

This is for a school admin. Open “Seasons” on the school's settings screen.

1. Press “Add”, enter the school year, the season name, and the first and last day, and press “Create”.
2. In the “Users” tab, register teachers first and then students. Parents are connected in the student's row.
3. Fill in the “Subjects” and “Classrooms” tabs. You can add everything at once with Excel.
4. In the “Forms” tab, choose the timetable and syllabus forms for this season and make the evaluation items.

> [!WARNING]
> **Settle your forms before the first course opens**
> Once even one course has a set time, you cannot change the timetable form. A syllabus form with content in it and an evaluation item with values in it are locked too.

Details are in [Season management](season-management.md).

## 6. Open permissions and activate the season

This is for a school admin. The “Permissions” tab of the season has six buttons, and at first they all say “N”. Change only the ones you need now to “Y”.

| When | Permission to open |
|---|---|
| Preparing the season | “Course opening permission” for teachers |
| Enrollment period | “Enrollment permission” for students, and for teachers if needed |
| Evaluation period | “Evaluation permission” for teachers, and for students if you use self-evaluations |

When you are ready, press “Activate” at the bottom of the “Basic info” tab, and then “OK”. People who were already signed in need to refresh the screen to see the new season. Details are in [Permission settings](permission-settings.md).

## Check that it worked

Sign in once with a teacher account and once with a student account.

- If a teacher sees **Courses › Open a course**, it works.
- If you opened enrollment, a student sees **Courses › Enrollment**.
- If a menu does not show, see whether that person is in the “Users” tab of the season, and whether their role is set to “Y” in the “Permissions” tab.

If you are not ready to move your courses here yet, you can stop after the third step. The schedule and boards work without a season ([Use Altsis without a season](school-management.md#use-altsis-without-a-season)).

## See also

- [Lesson: Create a school](../learn/open.md#school)
- [Lesson: Register many users at once](../learn/open.md#users)
- [Lesson: Open permissions and start](../learn/season.md#activate)
- [Admin guide](README.md)
