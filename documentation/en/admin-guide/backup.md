<!-- guide-source-ko: sha256-b25640780cb79f0f -->
# Backup and restore

This is where you keep a copy of your academic data and get data back when it was deleted by mistake. Some things are in the copy and some are not, and restoring wipes out whatever was written since. For a small mistake, look at [the other ways](#undo-without-restoring) before you press the restore button.

- **Who**: Academy admins. The owner (of the platform) does the same in “Backup” on the academy screen. School admins do not have this menu
- **Where**: Academy admin › Backup & restore
- **First**: Decide where the downloaded files will go. They hold student information, so they cannot go just anywhere

## What a backup includes and leaves out

A backup made in “Backup & restore” is not a copy of everything in the school. It is a **copy of your academic data**: who is registered, courses, evaluations, and records.

![What a backup in “Backup & restore” includes, and what it does not](/guide-images/en/2-15-1.webp)

Look hardest at the right side of the picture. Board posts, responses to activities, chats, and events are never included, no matter how often you back up. For photos and files attached to records and evaluations, only the names are kept, not the contents. If there are responses you must keep, download them from the activity as a file that opens in Excel ([Activities](../user-guide/forms.md)).

Protecting everything beyond that is the job of a [full server backup](#ask-about-a-full-server-backup).

## Good times to back up

Backups do not make themselves. A person has to press the button. Nobody can press it every day, so choose the moments you might want to go back to.

![Three good times to make a backup](/guide-images/en/2-15-2.webp)

If you choose only one of the three, choose **after evaluations close**. That is the day when the most writing by teachers over a season is in one place. Keep one of these for every season.

Make one on days of big changes too. Before you delete a season or users, press “Delete permanently” on a record item, or add hundreds of rows from Excel, make a backup right before you do it.

## Make a backup and download it

1. Open **Academy admin › Backup & restore** and press “Back up”.
2. Press the box at the top of the table to select everything. If you select nothing, no backup is made.
3. Press “+ Backup” and wait until the window closes. With a lot of data it takes a while.
4. Press “Details” in the new row of the list.
5. Check that there is a file for every type you chose, and press “Download” for each one.

The first nine rows of the table are schools, users, records, seasons, registrations, syllabuses, enrollments, forms, and notifications. The last row, “drive”, is the files people uploaded to Drive. With many files it takes a few minutes, but it goes on even if you close the page. When it is done, the number of files saved shows above the list. From the second time on, only new files are copied. Files that were in the trash are not included.

### Check that every backup file is there

If a type could not be saved, you see its name when the backup ends. Even so, a backup is not finished until you open “Details” and see that all the files are there.

![A backup opened with “Details”](/guide-images/en/2-15-3.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Title | The date and time of the backup. Use the same name for the folder where you put the files. |
| ② | One file for each type | If a type you chose is missing, back up just that type again. “Restore” at the end of a row puts that file back right away. |
| ③ | log.txt | Says what was saved and what was not. If you see the word “failed”, that type did not work. |
| ④ | Size | Compare it with the last backup. If it is much smaller, find out why first. |
| ⑤ | Drive files | Shows how many were saved. You cannot download them. You can only restore them here. |

The backup is right there in the list, so why download it? Because the backup files sit in the same storage as the school's other files. If something happens to that storage, you lose the original and the backup together. At least for the backup after evaluations close, keep one more copy outside.

## Keep downloaded backup files safe

On the screen, only certain people can see evaluations and records. A downloaded backup file has no such door. Anyone who opens the file can read every student's records, evaluations, and contact details in plain text.

![Where to keep a downloaded backup file](/guide-images/en/2-15-4.webp)

Follow your school's rules about where to store it. Two people should know the place and the password. A backup that only one admin knows about is as good as gone on the day that admin leaves.

Each time you make a new backup, delete the old ones. One for each season and the latest one are plenty. Decide with your school's privacy officer how long to keep them ([Privacy and security](privacy.md)).

## What happens when you restore

“Restore” does not just fill in what is missing. It replaces **everything** of the type you chose with what is in the backup file. It reads the file to the end and then replaces it all at once, so if it stops partway, your current data stays as it is.

![What happens when you restore “Records” from a backup two weeks old](/guide-images/en/2-15-5.webp)

In the picture, Haneul Jung is a record written after the backup. The record of Doyun Kang, deleted by mistake, comes back, but the one of Haneul Jung is lost. Everything people at school wrote between the backup and today ends up like Haneul's.

If you take just one type back in time, it may no longer match the others. Registrations, syllabuses, and enrollments point to one another. If you restore only enrollments, the courses opened since then remain, but with no students in them.

> [!WARNING]
> **When you restore “Users”**
> A backup does not include passwords. People who are there now keep theirs, but an account that was deleted and came back has no password. You are told how many when it ends, so set a new password for those people. Restoring does not change the owner's account. If something is wrong with accounts, talk to the person who runs the server first.

## Undo without restoring

You cannot send the whole school's records back to last week to bring back one student's. Before you press “Restore”, look for a shorter way.

| What happened | What to do first |
|---|---|
| A student record was edited or deleted by mistake | Press “Undo” or “Restore” in the record's “History” ([Student records](../user-guide/archive.md)). |
| A whole record item was deleted | Bring it back from the record items' “Trash” ([Student record forms](record-forms.md)). |
| A form is gone from the list | Press “Restore” in “Archived” under forms. |
| A Drive file was deleted | Within 30 days, bring it back from “Trash”. If it was edited by mistake, use “Versions” ([Drive and sharing outside](../user-guide/drive.md)). |
| A report card was issued with a mistake | Fix the evaluation and press “Reissue” ([Issuing documents](../user-guide/docs.md)). |
| A course or an evaluation comment was deleted | Open the course again, and copy just that text from the backup file. |

### Find a deleted evaluation in a backup file

Evaluations have no history. But if you open the downloaded enrollments file (enrollments.json) in a program like Notepad, the evaluations are there in plain text. Search for the student's name and copy only what you need. You do not have to press the restore button, and other students' evaluations stay as they are. When you are done, delete any copies you made along the way.

## Restore from a backup file

Do this only when a lot went wrong at once and there is no other way. The more urgent it is, the more you keep to the order.

1. Ask everyone to stop saving for a while. Anything written during the restore is lost.
2. Back up the current state once more and download it. This is the place you come back to if the restore goes wrong.
3. Tell the person who runs the server, and ask how recent the latest full server backup is.
4. In **Academy admin › Backup & restore**, press “Restore” and pick the type under “Choose model”. At first it is always set to schools (Schools).
5. Press “Choose file” and pick the file for that type. If the file still has its original name, the type sets itself. Read the file name and the number next to it.
6. Press “+ Restore”, read what will change, and press “OK”. When it ends, open a few people's data on the screen and check.

![Just before restoring “Records”. Check that the type and the file name match](/guide-images/en/2-15-6.webp)

If the backup is in the list, you do not need to download it. Press “Restore” for that type in “Details”, and even a large file is put back right away.

Use the file exactly as you downloaded it. If it does not have the shape of a backup file, you see “Upload a JSON array.” and it does not go up.

> [!WARNING]
> **Read the question to the end**
> Altsis does not take a file that is empty or looks like another type. But it does not stop an old file of the right type. When you press “OK”, everything written since the backup is lost. Have one more person sit beside you, read the type and the backup date out loud, and then press.

### Restore missing Drive files

Restoring Drive files is different. Press “Restore missing files” in the backup's “Details”, and only the missing files are put back where they were. Files that are there now do not change, and what is in the trash stays there. If there is a file with the same name, “(2)” is added to the end. If the old folder is gone, the file goes to the top level.

Remember one thing: files that someone permanently deleted on purpose come back too. Files from a deleted account or board have nowhere to go, so they are not restored.

## Ask about a full server backup

An admin screen cannot take boards and chats back to yesterday. For that, you need a full server backup, where the person who runs the server copies the whole store of data.

![Three layers that protect your data. Use them in order from the top](/guide-images/en/2-15-7.webp)

Who runs the server differs from school to school. If your school installed Altsis itself, it is the teacher or company in charge of that. If you use an Altsis that someone else runs, it is them. Meet them, ask four things, and write down the answers.

- How often do you make a full backup, and how many days do you keep it?
- Do you also back up the storage that holds uploaded files?
- Have you ever actually restored from one?
- Where do you keep the key that locks records and evaluations?

The fourth question matters. Student records and evaluations are stored locked. If the key is lost, the data is there but nobody can read it. What a school that installed Altsis itself should do is in [Server backup and restore](../deployment/backup.md).

## Common questions

### I do not have a “Backup & restore” menu.

You are signed in as a school admin. Only academy admins do this. Tell them when you need it and ask.

### I pressed restore and got an error.

Do not worry, your current data is still there. If you picked a file yourself and it is large (over about 10MB), it is not accepted. Press “Restore” for that type in the backup's “Details” instead. For any other error, write down what the message says and tell the person who runs the server.

### After I restored “Users”, some people cannot sign in.

Their accounts were deleted and came back, so they have no password. Set a new one in **Academy admin › Users**. People who connected Google sign-in can get in as before, and people with an email address on file can use “Forgot password” on the sign-in screen.

### Can I make a deleted user again with the same ID?

The name is the same, but it is a different person to Altsis. Old records and enrollments do not connect to the new account. Before you make a new one, ask the person who runs the server. When people leave, do not delete them. Deactivate them ([User management](user-management.md#deactivate-or-delete-accounts)).

### If I delete a backup, is my current data deleted too?

No. When you press “Delete” for a backup in the list, only that backup is deleted. But you cannot undo it, so first check that you have a downloaded copy.

### Does backing up Drive files use up the academy's storage?

No. Backed-up Drive files do not count toward the academy's storage. Even admins see only the number and size of the files, not their names.

## See also

- [Privacy and security](privacy.md)
- [User management](user-management.md)
- [Student records](../user-guide/archive.md)
- [Server backup and restore](../deployment/backup.md)
