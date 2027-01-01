<!-- guide-source-ko: sha256-f9d4323dbfcac720 -->
# Admin guide

This guide is for the admins who set up Altsis and look after it. Three kinds of people share the work: the owner, academy admins, and school admins. Find out which one you are first, and then go straight to the document you need.

- **Who**: Owners, academy admins, and school admins
- **Where**: “Owner”, “Academy admin”, or “Manage” in the left menu. You see only the one that matches your role
- **First**: If this is your first time, follow the [Quick start for admins](quick-start.md)

## The admin documents in order

Read from the top, and you have the order for opening a school. If you are looking for something, go straight to that row.

| Document | What it covers | Who |
|---|---|---|
| [Quick start for admins](quick-start.md) | Six steps to your first season, and the names you cannot change later | Everyone |
| [Academy management](academy-management.md) | Creating an academy, plans and limits, email notifications, platform settings, keys | Owner, academy admins |
| [School management](school-management.md) | Creating a school, choosing school admins, turning features on and off, school notifications, logo and links | Academy admins, school admins |
| [User management](user-management.md) | Creating accounts, bulk registration with Excel, connecting parents, resetting passwords, deactivating | Academy admins |
| [Templates](templates.md) | Starting from ready-made forms and packs | Academy admins, school admins |
| [Form management](form-management.md) | Timetable and syllabus forms, evaluation items | School admins |
| [Student record forms](record-forms.md) | Items and permissions for records that carry on from year to year, such as counseling and reading | School admins |
| [Print forms, document numbers, and signatures](print-forms.md) | Report card and certificate forms, document numbers, the school signature | School admins |
| [Season management](season-management.md) | Creating a season, adding people, subjects, and classrooms, moving on to the next season | School admins |
| [Permission settings](permission-settings.md) | Opening and closing permissions for course opening, enrollment, and evaluation | School admins |
| [Approval lines and circulation](approval-lines.md) | Deciding whose approval is needed | School admins |
| [AI and usage](ai-settings.md) | Turning on Alter, who can use it and how much a day, your school's standards and agreements | Owner, academy admins, school admins |
| [Backup and restore](backup.md) | Making a copy of your academic data, and what to do if something is deleted by mistake | Academy admins |
| [Privacy and security](privacy.md) | Who sees what, the ways out of the school, what to do when something goes wrong | Academy admins, school admins |

If your school installs its own server, read [Getting started](../getting-started/README.md) and [Deployment and operation](../deployment/README.md) as well.

## What belongs to an academy, a school, and a season

Where do you add this subject, and where do you make that account? Altsis has three layers: the academy, the school, and the season. A season is one term of a school year.

![Schools sit inside an academy, and seasons build up inside a school](/guide-images/en/2-01-1.webp)

The academy is the fence around your schools. Accounts and forms belong to the academy. That is why one account can move between two schools in the same academy. People and data in different academies cannot see each other.

The school holds what stays the same from year to year: which student records to keep, whether to use chat and boards, and which links to put in the left menu.

The season holds what changes each time: who is a teacher and who is a student, which subjects are offered, and when enrollment opens. When a new season comes, the old one stays as it was.

## Kinds of admins: owner, academy admin, school admin

Your left menu tells you which kind of admin you are.

![The left menus of the three admins. The white row is where the managing happens](/guide-images/en/2-01-2.webp)

| Name | Who they are | Account |
|---|---|---|
| Owner | The side that runs the Altsis server. They create academies and decide the features and limits each one gets. | A separate account, outside any academy. |
| Academy admin | The person in overall charge on the school side. They create schools and accounts, turn on Alter features, and make backups. They manage every school in the academy. | The account's role is “Admin”. |
| School admin | They look after one school day to day. They prepare seasons, forms, and permissions. | “Admin of this school” is turned on. |

If your school did not install its own server, you will rarely meet the owner. You contact them to open an academy or to turn on a feature. In a school with its own server, the person who looks after the computers is also the owner.

![Who can do what. A school admin can do these only in their own school](/guide-images/en/2-01-3.webp)

The owner is not the highest person. The work is different. The owner's screen has no schedule, no courses, and no boards.

## School admins and account levels

School admin is not an account level. You set it with the “Admin of this school” switch, which every school has. One person can be a school admin in the high school and an ordinary member in the middle school.

![One person can hold a different key in each school](/guide-images/en/2-01-4.webp)

Turn on the switch and “Manage” appears in that person's left menu. Press it and the settings of the current school open right away, with no list in between. The steps are in [Choose a school admin](school-management.md#add-people-to-a-school-and-choose-a-school-admin).

Every account has a level of its own. On screen it is called “Role”, but it is not the teacher or student role of a season. Most new accounts are “Member”. Teachers and students are both members.

| Role | What it means | For whom |
|---|---|---|
| Member | An ordinary account with no rights to manage. | Teachers, students, school admins |
| Parent | An account that sees only the children connected to it. You choose this when you create it. | Parents |
| Manager | A role that turns on “Admin of this school” by itself when you register the person in a school. Without a school to manage, the person does not see “Manage”. | If you are just starting, you do not need it. |
| Admin | An academy admin. They are an admin in every school. | The two people in overall charge |

When you choose a school admin, leave the role as “Member” and only turn on the switch. Then you can see at a glance who looks after which school.

## Teachers and students are set in the season

When you create an account, there is no field that says teacher or student. You set the role when you register the person in a season. Someone who is a student this year can come back as a teacher a few years later, and one account is still enough.

| Role | What they do | What they see |
|---|---|---|
| Teacher | Opens courses and writes attendance, evaluations, and records. | The courses they teach, and the student records the school opened |
| Student | Enrolls in courses and hands in activities. | Their own courses, and the evaluations and records opened to them |
| Parent | Reads school posts and hands in forms. | The records and documents of their children, as far as the school opened them |

The same goes for admins. If a school admin also teaches, register them as a teacher in that season so that “Courses” shows. The key for managing and the role of teaching are two separate things.

## What a school admin can see

A school admin can see the evaluations of every course in the school. If they are registered in the season, they can also edit them after the evaluation period has closed. For student records, admin permission is turned on item by item ([Student record forms](record-forms.md)). The board list shows only the boards they were invited to, but with the address they can open the school's other boards too.

So this is not a role to hand out for convenience. If your school keeps counseling records, let everyone know who holds the key. A table of what each role can see is in [Privacy and security](privacy.md).

## How many admins should you have?

Many is a worry, and just one is a risk. We suggest two academy admins, for two reasons.

- Only an academy admin can set a new password for someone else. If the only admin forgets their own password, they have to recover it by email or ask the owner for a new admin account.
- You cannot change your own role. When an admin moves to another school, there has to be another admin to lower it.

| Role | A good number | How to share it |
|---|---|---|
| Academy admin | Two people | One in overall charge, and one for when that person is away |
| School admin | Two or three in each school | People with their own area, such as seasons and enrollment, evaluation and records, or the school office |

> [!WARNING]
> **Do not share one ID**
> If you make an account called something like “Staff room” and several people use it, there is no trace of who changed what. You also have to change the password for everyone each time one person leaves. Give admins an account in their own name too.

When someone's work is finished, take back the key that same day. So that you do not forget, add an admin column to your list of staff duties.

## Common questions

### I was told I am a school admin, but I do not see “Manage”.

Refresh the screen or sign in again. If it is still not there, you may be looking at another school. Try changing the school at the very top of the left menu.

### I am an academy admin, but I do not see “Courses”.

You are not registered in an active season. Register yourself as a teacher in the season and it appears. If you only manage, you can do without it.

### Does the principal need to be an admin too?

If the work is approving and reading, registering them as a teacher is enough. Approval lines are set by role and by name ([Approval lines and circulation](approval-lines.md)).

### An admin suddenly has to leave the school.

The remaining academy admin first raises the role of the new person. Then they lower the role of the person who left to “Member” and deactivate the account ([User management](user-management.md#deactivate-or-delete-accounts)).

### I do not know who our school's owner is.

It is whoever first gave you the academy ID and the admin password. Write down how to reach them somewhere all the admins can see.

### Can we use only the schedule and boards, without courses for now?

Yes. An academy, a school, and accounts are all you need ([Use Altsis without a season](school-management.md#use-altsis-without-a-season)).

## See also

- [Lesson: Know the four roles](../learn/open.md#roles)
- [Quick start for admins](quick-start.md)
- [User guide](../user-guide/README.md)
