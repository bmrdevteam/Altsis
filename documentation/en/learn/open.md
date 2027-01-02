<!-- guide-source-ko: sha256-c1a693f8adf2bc19 -->
# Set up your school

Fill an empty academy with a school, people, and a season.

## Know the four roles <!-- roles -->

Once you know who does what, you can decide where to start.

- **Who**: Admin
- **Group**: School and people
- **Training**: 1

1. The owner creates the academy and sets its features and limits
2. An academy admin creates schools and users
3. A school admin looks after seasons, forms, and permissions
4. Members are teachers and students. They use courses and boards

**Done when**: The menu on the left tells you your role. “Manage” means you are a school admin, and “Academy admin” means you are an academy admin.

**Good to know**

- School admins are chosen school by school. One person can be an admin in one school and a member in another.
- Schools on the AEG server receive an academy with an admin account. You can skip the owner's part.

See also: [Permissions and roles](../features/alt.md#permission), [Admin guide](../admin-guide/README.md)

## Create a school <!-- school -->

Create the first school in your academy. You can have several, such as a middle school and a high school.

- **Who**: Admin
- **Group**: School and people
- **Where**: Academy admin › Schools › Add
- **Training**: 1

1. Press “Add” <!-- sch-0 add -->
2. Choose “Start blank” <!-- sch-1 nw -->
3. Enter a school ID in lowercase letters <!-- sch-2 sid -->
4. Enter the school name <!-- sch-3 snm -->
5. Press “Add” <!-- sch-4 ok -->
6. The school is now in the list <!-- sch-5 -->

**Done when**: The list shows the school name, and “Details” opens the school.

**Good to know**

- You cannot change the school ID or name later.
- Choose “Template” to begin with a school that already has a set of forms.

See also: [Templates](../features/shift.md#template), [School management](../admin-guide/school-management.md)

## Register many users at once <!-- users -->

Do you have to enter hundreds of people one by one? Create every teacher and student account from one Excel file.

- **Who**: Admin
- **Group**: School and people
- **Where**: Academy admin › Users › Add
- **Training**: 2

1. Press “Add” <!-- usr-0 add -->
2. Choose “Create users in bulk” <!-- usr-1 bulk -->
3. Choose the Excel file you filled in <!-- usr-2 file -->
4. Look for “Validation passed”, then go on to choose schools <!-- usr-3 tab2 -->
5. Choose the school, then go on to create <!-- usr-4 tab3 -->
6. Press “Create” <!-- usr-5 ok -->
7. Everyone is registered <!-- usr-6 -->

**Done when**: Your school's name shows in the “Schools” column.

**Good to know**

- Get the file from “Download template” on the first tab and fill it from cell A2. The order is ID, name, password, email, Google sign-in email, phone.
- Passwords need 8 to 26 characters with a special character. Ask everyone to change theirs after the first sign-in.
- Deactivate people who graduate or leave instead of deleting them. Their records stay.

See also: [Permissions and roles](../features/alt.md#permission), [User management](../admin-guide/user-management.md)

## Create one user <!-- oneuser -->

One student transfers in partway through the season. Create just that person, without Excel.

- **Who**: Admin
- **Group**: School and people
- **Where**: Academy admin › Users

1. Press “Add” and choose “+ Create one user”
2. Choose the school in “Schools” and press “Register” next to it
3. Choose a “Role”. Teachers and students are “Member”
4. Enter the ID, name, and password
5. Press “Create”

![“Users” in the academy admin menu](/guide-images/en/2-03-4.webp)

**Done when**: That person's window opens next.

**Good to know**

- After you create the account, register the person in this season too. Then the student can enroll and shows in the register.

See also: [Permissions and roles](../features/alt.md#permission), [User management](../admin-guide/user-management.md)

## Choose a school admin <!-- manager -->

You cannot do it all alone. Give school admin rights to the person who will look after seasons and forms.

- **Who**: Admin
- **Group**: School and people
- **Where**: Academy admin › Users › Details › Schools
- **Training**: 2

1. In the user list, press “Details” for that person
2. Open the “Schools” tab
3. Turn on “Admin of this school” in the row for your school and press “OK”
4. When they sign in again, “Manage” shows on the left

<!-- screen usr-6: Start from “Details” in the user list -->

**Done when**: “Manage” is now on the left of their screen.

**Good to know**

- On the AEG server, admins are people who finished the admin training.
- The account role does not change. Clear the check and they are a member again right away.

See also: [Permissions and roles](../features/alt.md#permission), [User management](../admin-guide/user-management.md)

## Create a season <!-- term -->

Courses and evaluations all happen inside a season. Set the school year and dates to create your first season.

- **Who**: Admin
- **Group**: Season basics
- **Where**: Manage › School › Seasons › Add
- **Training**: 10

1. Press “Add” <!-- sea-0 add -->
2. Enter the school year <!-- sea-1 yr -->
3. Enter the season name <!-- sea-2 tm -->
4. Choose the first and last day <!-- sea-3 per -->
5. Press “Create” <!-- sea-4 ok -->
6. The season window opens. Fill in the tabs from the left <!-- sea-5 -->

**Done when**: The season window shows tabs for basic info, users, subjects, classrooms, forms, and permissions.

**Good to know**

- A season starts inactive. Teachers and students cannot see it until you are ready.
- Set the minimum and maximum credits in the basic info tab.

See also: [Opening courses](../features/alt.md#course), [Season management](../admin-guide/season-management.md)

## Add subjects <!-- subjects -->

Add the subjects teachers choose from when they open a course. You can attach items such as an English name.

- **Who**: Admin
- **Group**: Season basics
- **Where**: Manage › School › Seasons › Details › Subjects
- **Training**: 3

1. Press “Subjects” to open a new row above the table <!-- sub-0 add -->
2. Enter the area and the subject <!-- sub-1 s2 -->
3. Press “Save” <!-- sub-2 sv -->
4. Use “Item” to add a column for English names <!-- sub-3 item -->
5. Every subject now has an English name <!-- sub-4 -->

**Done when**: The name you added shows in the area list on the “Open a course” screen.

**Good to know**

- For a long list, download it from “Excel”, edit it, and upload it again.
- Print forms can use an item with “Subject/English”, for example on an English report card.
- You cannot delete subjects after the season is first activated, so settle them first.

See also: [Opening courses](../features/alt.md#course), [Season management](../admin-guide/season-management.md)

## Add subject names in other languages <!-- subjectnames -->

Enter English names once, and you do not have to type them again for an English report card.

- **Who**: Admin
- **Group**: Season basics
- **Where**: Manage › Seasons › Details › Subjects

1. Press “+ Item”, name it “English”, and save
2. Press “Edit” in a subject's row and enter its English name
3. Choose “Area” at the top to add the same item to subject areas

![A subject list with the item “English” added](/guide-images/en/2-09-5.webp)

**Done when**: The subject table has an “English” column with the names you entered.

**Good to know**

- In a print form, choose “Subject/English” in “Connect data”.
- Item values are saved for the school. You do not enter them again next season for a subject with the same name.

See also: [Issuing documents](../features/alt.md#print), [Season management](../admin-guide/season-management.md)

## Add classrooms <!-- rooms -->

What if two courses want the same classroom? Add your classrooms, and clashing times show first.

- **Who**: Admin
- **Group**: Season basics
- **Where**: Manage › School › Seasons › Details › Classrooms
- **Training**: 4

1. Open the “Classrooms” tab in the season window
2. Enter a classroom name and add it
3. For many classrooms, use “Set in bulk from file”
4. You can now choose a classroom when you open a course

<!-- screen sea-5: The “Classrooms” tab in the season window -->

**Done when**: The classrooms show under “Courses › Classrooms” in the left menu.

**Good to know**

- Setting in bulk replaces the current list with the one in the file.
- You can edit classrooms at any time, even after the season starts.

See also: [Opening courses](../features/alt.md#course), [Season management](../admin-guide/season-management.md)

## Connect parents to their children <!-- parents -->

You made a parent account, but the parent sees nothing. Connect it to the child first.

- **Who**: Admin
- **Group**: Account help
- **Where**: Manage › Seasons › Details › Users

1. In the season's “Users” tab, press “Register users”
2. Choose the parents, change “Role” to “Parent”, and press “+ Register users in the season”
3. Press “Edit” in the child's row
4. Under “Parents” at the bottom of the window, press “Add” and choose the name
5. Press “Edit” next to the title

![On the left, the season's “Edit” window for a student. On the right, the ways you can link people](/guide-images/en/2-03-5.webp)

**Done when**: If “To clean up” above the list is empty, every parent is connected.

**Good to know**

- Connect from the student's row, not from the parent's row.
- Make one parent account even for two children. One student can have up to six parents.

See also: [Permissions and roles](../features/alt.md#permission), [User management](../admin-guide/user-management.md)

## Help someone who cannot sign in <!-- loginhelp -->

In the first week of school, many people forget their password. You cannot see it, but you can set a new one.

- **Who**: Admin
- **Group**: Account help
- **Where**: Academy admin › Users › Details

1. Press “Details” for that person and open the “Sign-in” tab
2. Press “Reset” next to the password
3. Enter a new password and press “Edit”
4. Tell the person directly, and ask them to change it after signing in

![The “Sign-in” tab after you press “Reset”](/guide-images/en/2-03-6.webp)

**Done when**: The person signs in with the new password.

**Good to know**

- Pressing “Reset” alone does not change it. Press “Edit” too.
- People who entered an email can use “Forgot password” on the sign-in screen.

See also: [Permissions and roles](../features/alt.md#permission), [User management](../admin-guide/user-management.md)

## Add a school logo and links <!-- logo -->

Put your school logo and the places everyone opens often in the left menu.

- **Who**: Admin
- **Group**: School touches
- **Where**: Manage › Logo, Manage › Links

1. Upload a square image in “Logo”
2. Check the preview in light and dark
3. In “Links”, enter a title and address in the empty row and press “Add”

![The school's Manage screen. The menu is on the left, with “Logo” and “Links” open on the right](/guide-images/en/2-02-6.webp)

**Done when**: The logo shows before the school name in the left menu, and a “Links” menu appears.

**Good to know**

- Everyone sees the links, parents included.
- In a wide logo, the text looks small. Choose an image with only the symbol.

See also: [Permissions and roles](../features/alt.md#permission), [School management](../admin-guide/school-management.md)

## Choose which features to turn on first <!-- firstfeatures -->

If you turn everything on at once, nobody uses it. Start with what people open every day.

- **Who**: Admin
- **Group**: School touches
- **Where**: Manage › On and off

1. Turn on boards and notifications
2. Turn on the drive when files pile up, and chat when urgent talk becomes frequent
3. Turn on “Share outside” when you have documents to send outside the school
4. Leave AI for last

![Add features one at a time, not all at once](/guide-images/en/2-12-3.webp)

**Done when**: Only the features you turned on show in the left menu.

**Good to know**

- If your school already uses another chat well, leave chat off. One place for one job is enough.

See also: [Permissions and roles](../features/alt.md#permission), [School management](../admin-guide/school-management.md)
