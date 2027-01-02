<!-- guide-source-ko: sha256-a39afe5bfb548903 -->
# Privacy and security

What is in Altsis was entrusted to the school by students and their families. An admin does not own it. An admin looks after it. This document gathers in one place who sees what, where it can leak out, and what to do first when something happens.

- **Who**: Academy admins and school admins. Academy admins turn AI apps and Google connections on and off
- **Where**: Academy admin › Users, and On and off on the school's Manage screen
- **First**: Find out who your school's privacy officer is. Make decisions about the law with that person, not with this document

## What each role can see

When a parent asks, “Do other teachers see my child's records too?”, an admin should be able to answer without digging through the screens.

![What each role can see. An academy admin has the same view as a school admin, in every school](/guide-images/en/2-16-1.webp)

Only student records have no one-word answer. Each item has its own permissions for teachers, students, parents, and admins ([Student record forms](record-forms.md)). For a sensitive item such as counseling, you can keep it closed even to admins.

Two things are easy to miss. The first is personal events. People at your school can look up the personal calendar that everyone starts with. If a teacher writes student names in counseling appointments, show them the “Only visible to me” calendar ([Schedule](../user-guide/calendar.md)).

The second is documents. On the course screen, teachers see only the evaluations of the courses they teach. But if they have permission to view a print form, they also see the evaluations from other courses gathered in that document. An issued document shows every item you put in the form, even evaluations you keep closed to students. Look again at what your print forms contain and who can open them ([Print forms, document numbers, and signatures](print-forms.md)).

## What admins do not see

Being an admin does not open every door. That is why teachers can leave half-written drafts in peace, and why students can talk with their friends.

![What is on an admin's screen and what is not](/guide-images/en/2-16-2.webp)

That does not make it a vault. Chats and notes stay on the server the school uses. The admin screen has no button to open them, but that does not stop a person who works on the server. So settle two things. Have no more admins and server staff than you truly need. And promise that nobody looks into someone else's things out of curiosity.

> [!NOTE]
> **What is locked once more when it is saved**
> Passwords are stored in a form that cannot be turned back into the original letters. Even an admin cannot see someone's password, only set a new one. Student records, evaluations, and notes in attendance registers are stored locked.

## How student information leaves the school

However high the wall is, it does no good if the door is open. There are ten ways out of Altsis.

![The ways student information leaves the school](/guide-images/en/2-16-3.webp)

Not all of them are bad. To send a notice to parents you need to share outside, and report cards have to go out on paper. Close the doors you do not use, and decide who watches the ones you do.

| Way out | Why to take care | How to narrow or close it |
|---|---|---|
| Share outside | Anyone who knows the address can open it. | Turn off “Share outside” in **Manage › On and off**, and every link people made closes. |
| Accept without an account | It gathers names and contacts of people outside the school. Anyone who knows the address of a receipt can see that response. | Ask only for what you need and keep it for a short time. Responses are deleted by themselves when the time is up, but delete downloaded files by hand. |
| Web page | It stays open on its own even when you turn off sharing outside. | Teachers can publish one. Keep a list of what is published, and turn it off in the post itself. |
| Photos in posts | Anyone who knows the photo's address can see it without signing in. | Keep faces and rosters out of posts and put them in Drive. |
| Downloaded files | Permissions no longer apply the moment a roster, attendance register, or backup is downloaded. | Take only the columns you need, and set a date to delete it. |
| Printouts | They get left on the copier. | Decide who will pick them up before you print, and shred misprints. |
| AI | What you ask and what it reads goes to the AI company. | Decide who uses it and how long chats are kept, and turn it off for schools that do not use it ([AI and usage](ai-settings.md)). For record items such as counseling, turn off “Send to AI” ([Student record forms](record-forms.md)). |
| AI apps | Board posts by students can go out too, with only the names hidden. | An academy admin turns it off, or each person disconnects. |
| Google | Alter reads the Google files and events people pick. | An academy admin turns it off, or each person disconnects. |
| Notifications | Titles show in inboxes and on lock screens. | Send fewer types by email, and keep sensitive words out of activity names. |

The address of a photo in a post still opens after the post is made private or deleted. This surprises teachers the most, so be sure to talk about it at the start of the season. Time limits for sharing outside and how to turn it off are in [Drive and sharing outside](../user-guide/drive.md), and AI apps are in [Connect an outside AI app](../user-guide/alter-external-ai.md).

## Protect passwords and sign-ins

If you make a hundred accounts at once in Excel and give them all the same password, everyone knows it by the end of the first day. Altsis does not make people change their password when they first sign in. Telling them is up to the school.

| Good to know | How it works |
|---|---|
| Length and characters | 8 to 26 characters, with at least one special character. |
| Passwords that are easy to guess | Do not use a name, a birthday, or an ID. Avoid passwords used somewhere else too. |
| When you step away | You are signed out after a day (24 hours) without use. Until then it stays open. |
| When you change your password | Sign-ins on other devices and connected AI apps are all cut off. |
| Sign-in history | No screen shows who signed in, when, or from where. |

So on a shared computer, closing the window is not enough. Sign out. Give each person a different first password, hand it over separately, and have them change it in **Settings › Profile** within the first week.

With Google sign-in connected, there is one password less to remember. If your school manages the Google accounts, you can use two-step verification with them, which is stronger still. In return, whoever holds that Google account can get into Altsis. Check the address letter by letter when you enter it.

![“Sign-in”, opened from a user's “Details”](/guide-images/en/2-16-4.webp)

When someone forgets a password, an academy admin sets a new one in this window ([Reset a password](user-management.md#reset-a-password)). If the request came by phone, first make sure it is really that person. One call from someone posing as a student or a parent is enough to lose an account.

## Close the accounts of people who leave

After graduation and the farewell party, nobody brings up accounts. Left alone, those people can still sign in the next year. When people leave, do not delete them. Deactivate them.

![Choose the people who are leaving and press “Deactivate selected”](/guide-images/en/2-16-5.webp)

Deactivating blocks sign-in at once and keeps the records, evaluations, board posts, and My drive. If you need the person back, use “Activate selected”. Deleting cannot be undone. A table in [Deactivating and deleting accounts](user-management.md#deactivate-or-delete-accounts) shows how the two differ.

When a teacher leaves, there is work to do before you deactivate the account. Only the owner of My drive can open it, so once the account is closed, nobody can get the files out.

1. Have them move the files others will take over from My drive to a board drive.
2. Put someone else in their approval lines, homeroom, and courses ([Season management](season-management.md), [Approval lines and circulation](approval-lines.md)).
3. If they were an admin, lower their role and turn off “Admin of this school”.
4. On the last day, check the box in front of their name in **Academy admin › Users** and press “Deactivate selected”.

When a student graduates or transfers, look at the guardian's account too. If a younger sibling is still at the school, leave it as it is. How long to keep what remains, and when to destroy it, is for you and the privacy officer to decide under your school's rules.

## When a phone is lost

When someone calls to say they lost their phone, do four things in order. They can do these themselves on another device.

1. Change the password in **Settings › Profile**. The lost phone is signed out.
2. Lock the phone with its lost-device feature. Even when it is signed out, lock screen notifications can keep showing on that phone, and you cannot turn them off from another device.
3. If they sign in with Google, sign that device out in the Google account. Otherwise someone can get back in with the Google button.
4. Look in **Settings › Alter › AI apps** for any app still connected on that phone. Changing the password disconnects them all. If they could not change it, disconnect them one by one here.

If they cannot sign in themselves, an academy admin sets a new password. If it is urgent, you can deactivate the account for a while. That blocks sign-in, connected apps, and lock screen notifications all at once. Altsis cannot delete files downloaded to the phone. Ask what was on it and write it down.

## The first hour after a privacy incident

If a link with a roster in it went up in a group chat, the first impulse is to delete it all. But once everything is deleted, there is no way to know what leaked. Split the hour into four parts and move.

![The first hour, in order](/guide-images/en/2-16-6.webp)

**Keep it.** Before you delete anything, take a photo of the screen and write down the address and the time. That photo is personal information too, so do not post it in another chat.

**Stop it.** For a link, “Turn off”. For a post, make it private. For an account, reset the password or deactivate it. If you do not know which link it was, turn off “Share outside” altogether in **Manage › On and off**. If a photo in a post leaked, ask the person who runs the server to delete the photo file itself.

**Tell someone.** Tell the privacy officer and the principal. The hour you put it off for fear of a scolding is the most expensive one.

**Write it down.** Write whose information it was, what it was, from when until when, and who could see it. No screen tells you how many times a link was opened, so where you do not know, write that you do not know.

The privacy officer decides when and how to tell students and guardians, and whether it has to be reported. There may be a deadline, so do not leave it until the next day. Finding the person who made the mistake and blaming them can wait. A person who gets scolded hides it the next time.

## Consent and notices to families

Altsis has no separate feature for collecting and keeping privacy consent from students and guardians. The school decides which consent it needs and what to tell people. The notice you send home at the start of the season should answer at least these questions.

- What information about students do you keep, and where?
- How much can teachers, parents, and students each see?
- Do you use AI? If so, who uses it, and for what?
- Do you show photos or student work outside the school?
- What happens to the records after graduation or a transfer?

If students use AI at your school, open “What the academy must do to protect minors” in **Manage › AI** and read it ([Open Alter to students](ai-settings.md#open-alter-to-students)). Depending on age, some things need a guardian's consent. Neither the text on that screen nor this document is legal advice. Check with your school's privacy officer before you turn it on.

You can collect consent forms with a board activity ([Activities](../user-guide/forms.md)). Those responses are not included in backups, so when they are all in, download them and keep them where your school has decided ([Backup and restore](backup.md)).

## A security check every season

Security is never finished in one go, because people come and go and more things get turned on. Once a season, two people sit down together and go through the list below one by one. You are welcome to copy it.

![A checklist two people fill in together each season](/guide-images/en/2-16-7.webp)

## Common questions

### Can a parent see another child's records?

Parents see records and documents only for the children the school has linked to them. If a link is wrong, they see someone else's child, so have two people check the links together every season ([Link a parent account to a child](user-management.md#link-parent-accounts-to-their-children)). Board posts show to every parent invited to that board.

### A teacher sees counseling records of students in another class.

The teacher permission for that item is open to all students. To let only homeroom and assistant homeroom teachers see it, change it to one of the “my students” permissions ([Student record forms](record-forms.md)).

### An investigator or a parent asks for the contents of a chat.

The admin screen has no way to open other people's conversations. Do not answer on the spot. Pass it on to the principal and the privacy officer.

### How many admins should we have?

We suggest two. With one, the school stops when that person is sick. With many, you cannot tell who opened what. If someone looks after only one school, make them a school admin rather than an academy admin ([Admin guide](README.md#how-many-admins-should-you-have)).

### Can several people share one admin account?

We do not recommend it. Whoever makes a change, the same name is left behind. And every time one of them leaves, you have to change the password and hand it out again.

## See also

- [Backup and restore](backup.md)
- [AI and usage](ai-settings.md)
- [Drive and sharing outside](../user-guide/drive.md)
- [Lesson: Send files outside the school](../learn/files.md#external)
