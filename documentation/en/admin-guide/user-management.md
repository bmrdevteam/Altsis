<!-- guide-source-ko: sha256-b97fce8425cdba0d -->
# User management

This is where you create and look after the accounts of teachers, students, and parents. Move the list you already have into the Excel template, and you can register hundreds of people at once. You will also find how to link parents to their children, set a new password for someone who forgot theirs, and deactivate people who have left.

- **Who**: Academy admins, for accounts. School admins can also register people in a season and link children
- **Where**: Academy admin › Users
- **First**: Create your school ([School management](school-management.md)). Gather your lists of teachers, students, and parents

## Four steps from an account to a season

The most common surprise is this: you made the account, but the student does not show up in any course. Having an account does not make someone a student this season. A season is what Altsis calls a term.

![The four steps that bring a person in](/guide-images/en/2-03-1.webp)

| Step | What you decide | When you do it again |
|---|---|---|
| Account | ID, name, password, contact details | Never. One account lasts until graduation. |
| School | Which school the person belongs to | When they move on or transfer to another school |
| Season | Teacher or student, grade, group, homeroom teacher | Every season. Copy the last season and it comes along. |
| Children | Which student this parent belongs to | Every season. Copy the last season and it comes along. |

One Excel file takes care of the first two steps. [Season management](season-management.md) covers season registration in detail.

An account does not hold a grade or a class, because those change every year. Write names for a class or a club under “Group” when you register people in the season. For what account levels such as member, manager, and admin mean, see the [Admin guide](README.md#school-admins-and-account-levels).

## Fill in the Excel template

You cannot upload a list just as it comes from NEIS, the national school records system, or from another program. Move it into the Altsis template first.

1. In **Academy admin › Users**, press “Add”.
2. Choose “+ Create users in bulk”.
3. Under “1. Download template”, press “Download template”.
4. Open the file in Excel and delete the two sample rows.
5. Leave the headings in the first row as they are, and fill in from cell A2.

![The template, filled in: one person per row, from row 2. The headings are shown here in English](/guide-images/en/2-03-2.webp)

The headings in the file are in Korean. From column A to column G, they follow the order of this table.

| Column | Rule | Common mistakes |
|---|---|---|
| ID | Required. 4 to 20 English letters and digits | Hyphens, underscores, and Korean letters do not work. |
| Name | Required. 2 to 20 Korean or English letters and digits | No spaces. |
| Password | Required. 8 to 26 characters | It must include at least one of `!@#$%^&*()`. |
| Email | Fill it in if there is one. | It is what people use when they forget their password. |
| Google sign-in email | Only for people who will sign in with Google. | Two people cannot use the same address. |
| Phone | 3, 4, and 4 digits, like 010-0000-0000 | Numbers that start with 02 are not accepted. |
| Parent | Y, for parents only | Leave it empty for an ordinary account. |

Altsis finds each column by its heading, so it cannot read a file whose headings have been changed. It reads every sheet in the file. If a practice sheet is still there, delete it. If you make an ID only of digits that start with 0, Excel drops the zeros at the front.

### Choose user IDs

You can change a name later, but you cannot change an ID. Student numbers, though, change as students move up. You could end up with a student in grade 11 who signs in with a grade 10 number.

Put the year of entry and a running number together, and the ID still fits on graduation day. The first student to enter in 2026 is s26001, and that student's parent is p26001. Anyone can tell the student from the parent, and the two are easy to find when you link them. Other members can see IDs, so do not build them from birthdays or phone numbers.

> [!WARNING]
> **Do not give everyone the same password**
> If every first password is the same, a student can get into a classmate's account before the classmate does. Make each one different, and ask people to change theirs after they first sign in. No screen appears by itself to tell them. Once you have handed out the passwords, delete the Excel file that holds them.

## Upload the Excel file to create accounts

Upload the finished template in the “Create users in bulk” window. Follow the tabs at the top in order. Nothing is created until you press the last “Create”, so you can upload as many times as you like.

1. Under “2. Upload file”, press “Choose file” and choose your file. Only Excel files ending in xlsx work.
2. Look for “Validation passed” next to the file name.
3. If a row needs fixing, the “Validity” column says why. Fix it in Excel, then upload it again with “Change file”.
4. Under “3. Choose schools”, choose the school to register people in.
5. Under “4. Create”, press “Create” and wait until the bar is full.

![Doyun Kang's ID has a hyphen in it, so “Validity” says ID](/guide-images/en/2-03-3.webp)

If some people could not be created, their IDs and the reasons appear once the bar is full. Put only those people in a new file and upload it. If you include people who already have accounts, they are stopped as “Duplicate ID”.

Everyone in one file goes into the same school, so keep separate files for a middle school and a high school. You can skip choosing a school and still create the accounts. In that case, [register them in a school](#register-users-in-a-school) later.

> [!NOTE]
> **Passwords show on the screen**
> The uploaded table shows passwords as they are. Do not do this on the big screen in a classroom.

## Create one user

You do not need to open Excel for one student who transfers in partway through the season. In **Academy admin › Users**, press “Add” and choose “+ Create one user”.

1. Under “Schools”, choose a school and press “Register” next to it. The person is in only when the school shows in the table below.
2. Choose the “Grade”, which here means the account level. Teachers and students are “Member”, and parents are “Parent”.
3. Enter an ID, a name, and a password. The rules are the same as in Excel.
4. Press “Create”. That person's window opens next.

After you create the account, register it in this season too ([Season management](season-management.md)). Only then can the student enroll in courses and appear in attendance.

## Register users in a school

An account has to belong to a school before you can register it in that school's seasons. One person can belong to several schools.

For one person, press “Details” in **Academy admin › Users** and open “Schools”. Choose a school and press “Register” to add it. To take it away, press “Delete” in that school's row. “Admin of this school”, which sets a school admin for each school, is here too ([Choose school admins](school-management.md#add-people-to-a-school-and-choose-a-school-admin)).

For several people, do it all at once.

1. Choose the people in the user list and press “Set school”.
2. Choose the schools in the “Set schools in bulk” window.
3. Press “Register in selected schools” to add them, or “Remove from selected schools” to take them out.
4. Close the window, and check in the “School” column of the list that everyone has changed.

Taking someone out of a school does not take them off the list of a season they are already registered in. To remove them there too, delete them in the season's “Users” tab.

## The user list and editing details

Phone numbers change. Names have typos. People move between schools. You take care of all of it from the list in **Academy admin › Users**.

![“Users” in the academy admin menu](/guide-images/en/2-03-4.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Add, Set school, Delete | For the last two, choose people in the table first. |
| ② | All, Active, Inactive | Shows accounts in use and accounts on hold separately. |
| ③ | Deactivate selected, Activate selected | Stops the chosen people from signing in, or lets them in again. |
| ④ | Details | Opens one person's window. |

Type anything shown in the table, such as a name, an ID, a phone number, or a school, in the search box above it, and only the matching people stay. Anyone you made a school admin shows as “Manager” under “Grade”. On a phone, the table turns into one card for each person. Use a computer to choose several people or to upload Excel.

When you correct a name, the old one stays on the lists of seasons where the person is already registered. Look through the names once before a season begins.

### See one user's details

Press “Details” in the user list, and a window opens with three tabs. Each box is saved only when you press the button beside it.

| Tab | What you do there |
|---|---|
| Basic info | Change the account level, name, email, and phone number. |
| Schools | Add or remove schools, and choose school admins. |
| Sign-in | Change the password and the Google sign-in address. |

A new account level takes effect right away. An “Admin” manages every school in the academy, so give it with care. You cannot change your own level.

## Link parent accounts to their children

You made an account for a parent, and then the phone rings: “I cannot see anything.” An account alone does not say whose parent this is. The screens fill in only after you register the parent in the season and link them to their child.

1. Write Y in the “Parent” column in Excel, or choose “Parent” as the level when you create one person.
2. In the school's admin screen, open **Seasons › Details › Users**.
3. Press “Register users”, choose the parents, change “Role” to “Parent”, and press “+ Register users in the season”.
4. In the child's row, press “Edit”.
5. At the bottom of the window, choose the name in “Add” under ① “Parent”, and press ② “Edit” next to the title.

![On the left, the season's “Edit” window for a student. On the right, the ways you can link people](/guide-images/en/2-03-5.webp)

You link people from the student's row, not from the parent's. When you have finished, press “To clean up” above the list. Parents who are not linked to a child gather here. If it is empty, everyone is linked.

- **Families with two or more children**: Make only one parent account, and link that person to each child.
- **Families with several guardians**: Make an account for each. You can link up to six people to one student.
- **Children of your own teachers**: Do not make a new account. People registered as teachers also show in the “Add” list.

If you make the next season by copying the last one, the links come along. If you make a season from scratch, you link people again. When you deactivate a graduate's account, that student's parents also show up in “To clean up”, so take care of them together. [What parents see](../user-guide/parent.md) shows their screens. Read it before you write your letter to families.

## Help people sign in

In the first week of March, people who forgot their password line up at your door. An academy admin cannot see anyone's current password. You can only set a new one.

### Reset a password

![The “Sign-in” tab after you press “Reset”](/guide-images/en/2-03-6.webp)

1. In **Academy admin › Users**, press “Details” for that person and open the **Sign-in** tab.
2. Press **Reset** next to **Local sign-in password**. A box for the new password opens.
3. Type the new password and press ① “Edit”. Pressing “Reset” alone does not change anything.
4. Tell the person directly, and ask them to change it after they sign in.

A password has 8 to 26 characters and must include at least one of `!@#$%^&*()`. When you set a new one, that person is also signed out on every other device. If the request came by phone, first make sure you are talking to the right person.

People who have an email on their account can solve this alone with “Forgot password” on the sign-in screen. The email goes out only if your academy has a mail server set up ([Send email notifications](academy-management.md#send-notifications-by-email)). To keep the line short, have everyone add an email on the first day.

### Register a Google sign-in

If your school uses Google accounts, that is one less password to remember. In the same window, write the person's Google address under ② “Google sign-in” and press “Register”. You can also fill it in beforehand in Excel. It is a separate box from the contact email, so write the address in both places even if it is the same. To change the address, press “Delete” and then register the new one.

## Deactivate or delete accounts

When people graduate or leave their job, deactivate their accounts instead of deleting them. Years from now they may come back for a transcript. You do this in **Academy admin › Users**.

1. Choose the people who have left in the user list.
2. Press “Deactivate selected”.
3. Check how many people it says, and press “OK”.

| What | Deactivate | Delete |
|---|---|---|
| Signing in | Blocked. Screens already open are cut off too. | Not possible. |
| New seasons | Cannot be registered, and is left out when you copy a season. | Cannot be chosen. |
| Number of users you pay for | No longer counted. | No longer counted. |
| Alter's scheduled runs, AI app connections | Stop. | Stop. |
| Courses, evaluations, student records, board posts | Stay as they are. | Not erased, but they lose their owner. |
| Notes, Alter's memory, the person's own skills | Stay as they are. | Erased. |
| My drive | Stays as it is. | Goes to the trash and is erased after 30 days. |
| Undo | Any time, with “Activate selected”. | Cannot be undone. |

You cannot deactivate the owner's account or your own. An account you activate again counts as a user again, so you cannot activate it when the ALT limit is full.

Delete only to clear away an account made by mistake. Choose the person in the table and press “Delete” at the top, and a window asks you to confirm. Even if you make a new account with the same ID, it is not connected to the old records. You cannot delete someone whose level is “Admin”.

When a teacher leaves, there is one more step. Check whether their name is still on courses, homerooms, boards, or approval lines. Put in the person who takes over, and then deactivate the account ([Close the accounts of people who left](privacy.md#close-the-accounts-of-people-who-leave)).

## Common questions

### It says “The number of active users reached the ALT limit.”

The number of people your academy signed up for is full. Deactivate people who have left, or ask the owner to raise the limit.

### There is no add button under “Users” in the school's admin screen.

That list is only for looking. Academy admins create accounts. If you are a school admin, ask one of them.

### I am registering people in a season, and a name does not show up.

The account has no school, or it is inactive. Look at the “School” and “Status” columns in the user list. People already registered in the season do not show up either.

### I made a parent account as a “Member” by mistake.

You do not have to delete it and start again. Register the person in the season only as “Parent”, and it becomes a parent account. Until then, they may see boards that are open to members, so register them right away.

### The name has a space in it, as many names in other languages do.

The name box does not take spaces. Write the name as one word, up to 20 letters. If your documents need the full official name, add a name field to the student records ([Student record forms](record-forms.md)).

## See also

- [Season management](season-management.md)
- [Privacy and security](privacy.md)
- [Lesson: Register many users at once](../learn/open.md#users)
- [Lesson: Register people in the season](../learn/season.md#register)
