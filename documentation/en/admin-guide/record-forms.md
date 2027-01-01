<!-- guide-source-ko: sha256-3298c48dc9f965a8 -->
# Student record forms

Your school decides what to keep for each student, such as counseling, volunteering, reading, and personal details, and which fields each record has. This document covers the admin's part: making the places to write. For how teachers write records, see [Student records](../user-guide/archive.md).

- **Who**: School admins, academy admins
- **Where**: Manage › Records (academy admins: Academy admin › Schools › Details › Records)
- **First**: Write down on paper which records you need, who writes them, and who reads them

## Create a record item: cumulative or single

You create items in **Records** on the school screen. The first thing to choose is the “Data format”. Something that piles up many times a year, like counseling, is “Cumulative”. Something you need only one of, like a date of birth, is “Single”.

![The “Records” screen. Add a new item in the top row](/guide-images/en/2-07-1.webp)

| No. | Name | What it does |
|---|---|---|
| ① | New row | Enter a name, choose the permissions and data format, and press “Add”. |
| ② | Four permission columns | Set who can see and edit the item. Each choice is saved right away. |
| ③ | Data format | “Cumulative” keeps adding rows. “Single” is one sheet. |
| ④ | Details | Create the fields inside the item. |
| ⑤ | Order | Drag to move. The “Records” menu teachers see follows this order. |

When you edit a “Single” record, the new text takes the place of the old. For something that changes from year to year, like career goals, where you want to see the change, “Cumulative” is better. If you are not sure, choose “Cumulative”. A cumulative item with only one row does no harm, but a single item whose earlier text is gone is a loss.

> [!WARNING]
> **You cannot change the name or data format later**
> Once an item exists, this table does not let you change its name, or switch it between cumulative and single, because the students' text is attached to the item's name. It is quicker to delete the item and create it again while no one has used it yet.

An item belongs to the school, not to a season. Create it once, and it carries over to the next season and the next year. You do not make it again each season.

One school cannot have two items with the same name. Field names inside an item cannot repeat either.

## Create the fields of an item

Press “Details” next to an item on the **Records** screen, and a window with the item's name opens. Add the fields here one by one. This screen calls them “Field name”.

![The fields of Volunteering, opened with “Details”](/guide-images/en/2-07-2.webp)

| Type | What goes in it | Where you can use it |
|---|---|---|
| Text | Writing. Dates and phone numbers go here too. | Cumulative, single |
| Number | Values you count with, like hours or days. | Cumulative |
| Select | One choice from a set list. | Cumulative |
| File | One document or picture. | Cumulative, single |
| Photo | One photo. It appears as a picture in printed documents. | Cumulative, single |

After you add a “Select” field, press “Select +” in the table once more to enter the choices. Without them, teachers have nothing to choose from.

There is no separate field for dates. Write them in a “Text” field. That is why your school needs to agree on one way to write them, such as 2026-12-21. If everyone writes dates differently, you cannot put them in order.

The fewer fields, the better. For counseling, a date, a topic, and notes are enough. You can add a missing field later, but an empty one makes teachers feel guilty year after year.

### Max bytes: limit the length

Enter a number in “Max bytes”, and longer text is not saved. This is the same whether someone writes on the screen, uploads from Excel, or lets Alter write it. As in NEIS, the national school records system, each Korean letter counts as 3, and each English letter, digit, or line break counts as 1. To hold a field to about 200 Korean letters, enter 600. Leave it empty for no limit. Text that is already over the limit is not deleted. The limit starts to apply when someone edits that cell.

### Sum and running total

If you need all the volunteer hours added together, turn on “Sum” for the number field. If you need the total so far on every row, turn on “Running total”.

![Volunteer hours in a print form. The yellow cells are the totals](/guide-images/en/2-07-3.webp)

Turning them on does not change the teacher's record screen. The totals appear when a print form uses them ([Print forms, document numbers, and signatures](print-forms.md)).

## Record permissions: teachers, students, parents, and admins

You set record permissions item by item, in the table on the **Records** screen. The people who may see counseling notes are not the people who may see a reading log.

![The permissions Starlight School chose](/guide-images/en/2-07-4.webp)

All four permissions of a new item are “Not set”. Left like this, no one sees it. If you made an item and teachers say it is not there, look here first.

| Column | What you can choose | What to remember |
|---|---|---|
| Teacher permission | All students or my students, view and edit or view only | The table below shows how the four differ. |
| Student permission | View, View and edit | Students only ever see their own records. |
| Parent permission | View | Parents can only look at their children's records. |
| Admin permission | View and edit | Even school admins can see and edit only when this is on. |

The four teacher permissions differ like this.

| Teacher permission | Students they can see | Editing |
|---|---|---|
| View and edit all students | All students | Yes |
| View and edit my students | Students they are homeroom or assistant homeroom teacher for | Yes |
| View all students only | All students | No |
| View my students only | Students they are homeroom or assistant homeroom teacher for | No |

Documents follow these permissions too. An item you cannot see comes out blank under “Live” in “Documents”.

Being an admin does not mean seeing everything. If you leave the admin permission for counseling records at “Not set”, they do not appear in the school admin's menu either. You also cannot move them with Excel then, so one way is to turn the permission on only while you move the data and turn it off again. Still, an admin can change this table at any time. Who may touch these permissions is something people have to agree on among themselves.

You cannot open the fields inside one item differently. If text for students and text for teachers would mix, split it into two items.

> [!WARNING]
> **Opening an item shows past writing too**
> When you open an item to students or parents, they do not see only what is written from today. Every row from past years opens with it. Before you open an item, tell the teachers first and read through what is already there.

### Send to AI: keep counseling and health records out

Turn off “Send to AI” on the **Records** screen and Alter does not read that item. It does not answer questions about it, does not count how many students have an entry, and does not draft or save entries for you. Teachers still view and write the records on the records screen as before.

The same goes for Documents. When you open a print form that contains such an item and ask Alter, it reads the form without that item. If an issued document or a document waiting for your approval contains the item, Alter does not read that document.

Turn it off for items that must not leave the school for an AI company, such as counseling, health, or family circumstances. Every item starts turned on, so look through the list once before you open Alter to teachers. It cannot stop what a teacher types into the chat.

## The “my students” permission and homeroom teachers

When a new season starts, record items with a “my students” permission open to the new homeroom teachers by themselves. This permission looks at the “Homeroom teacher” and “Assistant homeroom teacher” in the season registration.

Last season's homeroom teacher cannot see those students in the new season. But if they choose the past season at the top, they can still open and edit the records of the students they had then. Records are not divided by season, so this year's writing shows there too. For an item that holds sensitive writing, decide with this in mind.

The other way around, if you leave the homeroom teacher empty in the season registration, no one can open that student's records. Before the season starts, always check for students with no homeroom teacher. You set homeroom teachers in **Manage › Seasons › Details › Users** ([Season management](season-management.md)).

If someone who is not a homeroom teacher, such as a subject teacher or a counselor, meets many students, choose one of the “all students” permissions. There is no way to open an item to one particular teacher.

## Add student record book items with a pack

A student record book needs more than ten record items. You do not have to create personal details, attendance, awards, volunteering, reading, and overall comments one by one. A “Pack” from the templates adds them all at once.

A pack brings in record items, evaluation items, and print forms as one bundle. Their names fit together, so what you write in the records goes to the right place in the student record book. The steps for adding one are in [Start from a template](templates.md#apply-a-pack). After you add it, do three things.

1. **Open the permissions.** In the ready-made student record book pack, the teacher, parent, and admin permissions are all “Not set”, and only some student permissions are “View”.
2. **Take out the items you do not use.** If your school does not keep an item, delete it. Remove the table that used it from the print form as well.
3. **Leave the names as they are.** Print forms find the text by the names of items and fields. If you delete an item and make a new one to change its name, that part of the student record book goes blank.

If you already have an item with the same name, the pack skips it. It does not overwrite your items or their text, so there is no need to worry.

## Add many student records with Excel

If you have records in Excel, such as last year's list of volunteering, bring them in with “Excel” in **Records**. This is an admin's job. The “Excel” button appears only for items whose admin permission is “View and edit”.

1. Open the item under **Records** in the left menu, and choose every student you want to bring in with “Choose students”.
2. Press “Excel”, then “Download template”.
3. Make a copy of the file you received and keep it. You will need it if you have to go back.
4. In the file you received, fill in from the third row and save it. Do not close the window.
5. Choose that file in “Choose file”. What was read appears in the table below.
6. Look through the table and press “Edit”. It is saved right away.

![The file from “Download template” with one row added](/guide-images/en/2-07-5.webp)

The first row holds the field names, and the second says how to fill them in. Leave both rows alone. To add a row to a cumulative record, copy that student's four cells from “#_id” to “#ID” and leave “#_row” empty. For a student who has no rows yet, take the four cells from the second sheet, the student list. File and photo fields cannot be filled in with Excel.

> [!WARNING]
> **A row deleted in Excel is deleted from the records too**
> If you delete a row in the file and upload it, that record is deleted, and a cell you empty in a single record becomes blank. Anything other teachers wrote after you received the file stays as it is. The file remembers how the records looked when you downloaded it, so only your own changes are carried over. That is also why you can upload only a file you got here. Do not paste the contents into another file. Edit the file you received.

Look at the dates once more. Excel sometimes turns 2026-12-21 into a date on its own and passes it on as a number such as 46377. Set the date column to the text format first, then write. If you see an unfamiliar number in the table at the bottom of the window, do not press “Edit”. Fix the file.

### When you see “Bulk upload in progress”

While the “Excel” window is open, no one else can save that item. Their screens say “Bulk upload in progress”. Avoid the hours when teachers are busy writing, and close the window when you finish. If you shut the browser without closing the window, the lock clears by itself after about ten minutes.

### Undo a wrong Excel upload

No button undoes the whole upload at once. Uploading the first copy you kept does nothing either, because it is a file with no changes in it. Get a new file with “Download template”, open the first copy beside it, move the text across, and upload the new file. If only a few rows are wrong, or a deleted row had files and photos attached, press “Undo” or “Restore” in “History” ([Student records](../user-guide/archive.md)).

## Delete, restore, and permanently delete an item

You can delete items you no longer use on the **Records** screen. But an item holds years of writing. First look at what stays and what goes.

| What you did | The students' text | To bring it back |
|---|---|---|
| Deleted a field | It stays but does not show. | Add a field with the same name again. |
| Deleted a choice of a select field | Choices already made stay as they are. | Add the choice again. |
| Deleted an item | It goes into the “Trash” with the item. | Press “Restore”. |
| Deleted it permanently from the trash | Every student's text and history is erased. | You cannot bring it back. |

When you delete an item, the “Trash” appears below the table. You cannot create a new item with a name that is in the trash. “Restore” it or press “Delete permanently” first. The records of graduates are in this item too. Use “Delete permanently” only for items you made for practice.

If you only want to stop taking new records, there is no need to delete the item. Change the teacher permission to “View all students only”. Teachers can still read it, and nothing more is written.

## Common questions

### Teachers do not see the new item.

First check whether the teacher permission is “Not set”. If you have opened it and nothing changes, the teacher needs to refresh the screen.

### I press “Excel” and the window does not open.

It cannot be pressed while there is unsaved text. Press “Save” first. It also does not open when another admin is already doing a bulk upload.

### I uploaded the Excel file, but no rows show in the table.

The “#_id” cell is empty, or the row belongs to a student you have not chosen. Only the first sheet of the file is read, so check that you did not write on another sheet.

### It says “3 cells are over the limit. Nothing was saved.”

If even one cell is over the maximum length, nothing is saved. Shorten the text for the students and fields in the message and upload the file again.

### We have two schools. Do I have to create the items twice?

Each school has its own items. If you bundle the items of one school into a “Pack” and add it to the other, you do not have to make them again ([Start from a template](templates.md)).

## See also

- [Student records](../user-guide/archive.md): Where teachers write records and look at the history
- [Print forms, document numbers, and signatures](print-forms.md): Connect records to the student record book
- [Start from a template](templates.md): The ready-made pack for the student record book
- Lessons: [Create student record items](../learn/forms.md#recordform), [Keep student records](../learn/grade.md#record)
