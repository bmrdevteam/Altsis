<!-- guide-source-ko: sha256-7e19bbaadf43960c -->
# Set up your school

Fill an empty academy with a school, people, and a season.

## Know the four roles <!-- roles -->

Once you know who does what, you can decide where to start.

- **Who**: Everyone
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

Create every teacher and student account from one Excel file.

- **Who**: Admin
- **Where**: Academy admin › Users › Add
- **Training**: 2

1. Press “Add” <!-- usr-0 add -->
2. Choose “Create users in bulk” <!-- usr-1 bulk -->
3. Choose the Excel file you filled in <!-- usr-2 file -->
4. Look for “Validation passed”, then go to the schools <!-- usr-3 tab2 -->
5. Choose the school, then go to the last step <!-- usr-4 tab3 -->
6. Press “Create” <!-- usr-5 ok -->
7. Everyone is registered <!-- usr-6 -->

**Done when**: Your school's name shows in the “Schools” column.

**Good to know**

- Get the file from “Download template” on the first tab and fill it from cell A2. The order is ID, name, password, email, Google sign-in email, phone.
- Passwords need 8 to 26 characters with a special character. Ask everyone to change theirs after the first sign-in.
- Deactivate people who graduate or leave instead of deleting them. Their records stay.

See also: [Permissions and roles](../features/alt.md#permission), [User management](../admin-guide/user-management.md)

## Choose a school admin <!-- manager -->

Give school admin rights to the person who will look after seasons and forms.

- **Who**: Admin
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
- The account level does not change. Clear the check and they are a member again right away.

See also: [Permissions and roles](../features/alt.md#permission), [User management](../admin-guide/user-management.md)

## Create a season <!-- term -->

Set the school year and dates for your first season. Subjects and permissions all live inside a season.

- **Who**: Admin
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
- **Where**: Manage › School › Seasons › Details › Subjects
- **Training**: 3

1. Press “Subjects” to open a new row above the table <!-- sub-0 add -->
2. Enter the area and the subject <!-- sub-1 s2 -->
3. Press “Save” <!-- sub-2 sv -->
4. Use “Item” to add a column for English names <!-- sub-3 item -->
5. Every subject now has an English name <!-- sub-4 -->

**Done when**: The name you added shows in the subject list when you open a course.

**Good to know**

- For a long list, download it from “Excel”, edit it, and upload it again.
- Print forms can use an item with “Subject/English”, for example on an English report card.
- You cannot delete subjects after the season is first activated, so settle them first.

See also: [Opening courses](../features/alt.md#course), [Season management](../admin-guide/season-management.md)

## Add classrooms <!-- rooms -->

Register the places you teach in, and Altsis can stop two courses from using one at the same time.

- **Who**: Admin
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
