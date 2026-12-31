<!-- guide-source-ko: sha256-0eeba975715e2fdc -->
# Academy management

The academy is the fence around your schools. The owner creates the academy and decides its features and limits, and academy admins create schools and accounts inside it. You cannot change the names later, so we start with choosing them.

- **Who**: The owner for creating an academy, features, and limits. Academy admins for viewing the plan, the AI model and Alter features, and the mail server
- **Where**: Owner in the left menu for the owner. Academy admin › Plan and Email notifications for academy admins
- **First**: Write down the academy ID and name on paper

## Choose the academy ID and name

IDs become part of the address. The address for signing in has the academy ID in it, and the address after signing in has the school ID as well. Teachers and students see these letters every day.

![Two IDs that go into the address as they are](/guide-images/en/2-02-1.webp)

| Name | Characters you can use | Where it shows |
|---|---|---|
| Academy ID | 2 to 20 English letters and digits | The sign-in address. You are asked for it the first time you sign in. |
| Academy name | 2 to 20 Korean or English letters and digits. Spaces are fine. | The sign-in screen and admin menus |
| School ID | 2 to 20 lowercase English letters and digits | The address after you sign in |
| School name | 2 to 20 Korean or English letters and digits. Spaces are fine. | The left menu, the list of schools, and the settings screens |

> [!WARNING]
> **None of the four can be changed later**
> There is no field on screen to edit them. Before you create anything, read them over once more with someone else.

Three tips for choosing.

- Keep it short, in lowercase English letters. An academy ID treats capital and small letters as different. Use only small letters and fewer people will come to you with questions.
- Hyphens and underscores do not work.
- Leave out words that change with the years. A year or the name of a building soon grows old.

You cannot connect your school's own domain to Altsis. Instead, put a link to the sign-in address on your school's website.

## Create an academy (owner)

A school cannot create one by itself. If your school did not install its own server, ask whoever runs the server. Send them the academy ID and name you chose, and the ID and name of the first admin.

A school with its own server signs in as the owner and creates it. How to make the first owner is in [Initial setup](../getting-started/initial-setup.md). Open **Owner** in the left menu and press “Add”, and the “Create academy” window opens.

![The “Create academy” window the owner opens](/guide-images/en/2-02-2.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Academy ID and academy name | Copy what you chose above. |
| ② | Admin ID and admin name | The account of the first academy admin is created at the same time. The ID is 4 to 20 English letters and digits. |
| ③ | Starter forms | To start empty, choose “Empty academy”. To start with forms, choose a pack of forms ([Templates](templates.md)). |
| ④ | Create | Creates the academy and opens the result window. |

The result window shows the admin's password. Altsis made it up, so this is the only place you can see it.

> [!WARNING]
> **Copy the password before you close the window**
> It means just what it says: “You cannot see the admin password again after closing this window.” Do not post it in a chat room many people read. Hand it to the admin in person.

### What a new academy admin should do first

An admin who has received the password signs in and opens **Settings › Profile**. Change the password and add an email address ([Notifications and mail](../user-guide/notifications.md)). Without an email address, there is no way back in if you forget the password. Then [create a school](school-management.md#create-a-school).

## Turn academy features on and off (owner)

The owner opens the academy in **Owner** and sets five things in “On and off”. Each one changes the moment you press it, and you can take it back with the “Undo” that pops up at the top.

| Feature | In a new academy | Good to know |
|---|---|---|
| Boards | On | SHIFT has to be on in “Plan”. |
| Chat | Off | SHIFT has to be on in “Plan”. |
| Drive | Off | SHIFT has to be on in “Plan”. |
| Email notifications | Off | When it is on, “Email notifications” appears in the academy admin's menu. |
| AI | Off | Turn on CTRL in “Plan” too. |

A school cannot turn on what the academy has turned off. What the academy turns on, each school can still turn off for itself ([Four layers that turn a feature on](school-management.md#four-layers-that-turn-a-feature-on)). Turning something off does not delete any data.

### Language, time zone, and main email

The owner sets these in the academy's “Basic info”. There you find the email address and phone number, “Time zone”, and “Language”. Turn on “Language switch” and each person can choose Korean or English for their own screen. The main email address is where replies go when people answer notifications sent from the owner's mail server.

### Close an academy for a while

Turn off “Academy access” in “Basic info” and no one in that academy can sign in. Screens already in use are cut off too. Outside sharing and web page addresses do not open either. When you turn it back on, people sign in again, and the addresses open as before. To keep out just one person, [deactivate the account](user-management.md#deactivate-or-delete-accounts).

## Plans and limits (ALT, SHIFT, CTRL)

What an academy uses is counted in three groups. Academy admins see the usage and limits in **Academy admin › Plan**, and the owner sets the limits.

| Group | What it counts | When you reach the limit |
|---|---|---|
| ALT | The number of active user accounts. The owner and inactive accounts are not counted. | You cannot create accounts or activate them again. |
| SHIFT | File storage for the whole academy. Boards, chat, and the drive all count. | You cannot upload any more files. |
| CTRL | How much Alter has been used this month with the owner default model | Alter stops until the 1st of next month. |

When you deactivate people who graduated or left, they no longer count toward ALT. Turn off SHIFT and boards, chat, and the drive are all blocked. Turning SHIFT on does not turn the three on by itself. Turn on each one in “On and off”.

### See the usage of every academy (owner)

In **Owner › Usage** in the left menu, you see how much each academy used in a month. The screen is only for looking. You can choose this month or either of the two months before it.

- **Limits**: Users, storage, file transfer, AI, and AI app calls stand in one row. A figure turns yellow when more than 80% of the limit is used, and red when it goes over. Where there is no limit, you see only the amount used. Press a name to open that academy's plan.
- **Visits**: See whether the academy's address was opened by a person, an AI bot, or a search bot. Only bots that give their name can be told apart.

“AI app calls” counts how many times outside AI apps such as Claude called Altsis. File transfer and visits show only after the people who run the server turn on access logs, and until then you see “-”. For users and storage there is only today's figure, so past months show “-”.

## AI settings

AI opens for an academy when the owner turns on CTRL in “Plan” and “AI” in “On and off”. An academy admin chooses which AI to use under “AI model to use” in **Academy admin › Plan**. You use the “Owner default model” or enter your “Own API key”. “Alter features”, such as scheduled runs, web search, and student mode, are turned on and off on the same screen. Only “External MCP servers” is turned on by the owner. After that, a school admin turns on AI for the school and decides which roles can use it.

The order for turning it on, the limits, and what to take care of before you open it to students are in [AI and usage](ai-settings.md).

## Send notifications by email

Notifications that only showed in the app can go out by email too. The owner turns this on first, and an academy admin chooses the server that sends them.

1. The owner turns on “Email notifications” in the academy's “On and off”.
2. An academy admin opens **Academy admin › Email notifications**.
3. Choose one under “Mail server”.
4. Under “Types to send by email”, turn on what you want to send. New posts and chat do not go out by email.
5. Use “Send test” to see whether it reaches your own inbox.

| Mail server | Good for | Sender |
|---|---|---|
| Owner's default mail server | Academies that want to use it right away with no setup. The owner needs to have registered a server. | It goes out in the academy's name, and replies go to the academy's main email address. |
| Own mail server (SMTP) | Academies that want to send from their school's own domain | The sender you entered |

When you save your own mail server, it switches to that one automatically. Press “Delete SMTP” and it goes back to the owner's default mail server. Emails for a forgotten password also go out through the server you choose here. What each person can set for themselves is in [Notification settings](../user-guide/notifications.md#notification-settings).

## Platform settings (owner)

The owner's left menu has “Platform settings”. Here you register, once, the things all academies share.

| Name | What it does |
|---|---|
| Default AI model | Academies without their own API key use Alter with this key and model. If you delete the key, those academies cannot use Alter. |
| Default mail server | Academies without their own mail server send email through this one. If you delete it, email notifications stop for those academies. |
| Altsis pages | Replaces the “Front page” and “Get Altsis” pages of the guide (/guide) with a web page from a board. Enter the web page's short address. |

To use “Altsis pages”, press “Download the defaults”, put the file on a board as a web page and edit it, and then enter its short address. If you close that web page, the original page shows again.

## Keys (owner)

**Owner › Keys** is where you see whether the keys for the outside services Altsis uses are working, and change them. When you open it, it checks each service.

| Group | What is in it | How to change it |
|---|---|---|
| Change here | Google connection, Pixabay, Default AI | Enter the new key and press “Save”. It changes right away, without deploying the server again. |
| Renewed automatically | AWS (only where an IAM role is attached to the server) | Nothing to do. |
| Kept in GitHub | AWS, MongoDB, Redis, and the keys for records, evaluations, and sign-in | The server needs these to start, so they stay in the deployment settings. If you change a key marked “Locked”, saved records and evaluations can no longer be read. |

A key that the company rejects is not saved, so the key in use stays. Saved secrets are never shown again. If you enter a “Change on” date, the owner gets a notification a month before, a week before, and on the day.

The client ID of the Google connection is separate from Google sign-in. Changing it here does not affect sign-in, but if you switch to a different client, people who have already connected must connect again.

## One academy or two when you have two schools

If you run a middle school and a high school together, you have to decide whether to use one academy or two. There is no way to merge or split them later, so decide at the start.

![Two ways to set up two schools](/guide-images/en/2-02-7.webp)

| What to compare | Two schools in one academy | Two academies |
|---|---|---|
| A teacher who works at both schools | One account, and they just switch schools. | Two accounts, and they sign in to each. |
| A student who moves up | You add the new school to the same account. | You create a new account. |
| Timetable, syllabus, and print forms | Both use one list. | Each has its own. |
| Student records, seasons, boards | Separate for each school. | Separate. |
| Academy admins | They manage both schools. | They cannot see each other. |

If teachers go back and forth and students move on from one to the other, one academy is easier. If different organizations run them, or they must not see each other's lists, use two. In one academy, admins of both schools can edit the same forms. Put “MS” or “HS” in front of the form names, and no one edits the wrong one by mistake.

## Common questions

### It says “The number of active users reached the ALT limit.”

The academy has filled the number of people it signed up for. Deactivate people who have left, or ask the owner to raise the limit.

### “Email notifications” is not in the academy admin's menu.

The owner has not turned it on yet. Ask them to turn on “Email notifications” in the academy's “On and off”. Then refresh the screen.

### I want an easy way to share the sign-in address.

Turn the sign-in address, with the academy ID in it, into a QR code and put it in your notice. Opened that way, it does not ask for the academy ID.

### Where do I go to back up the academy's data?

**Academy admin › Backup & restore**. Some things are included and some are not, so read [Backup and restore](backup.md) first.

## See also

- [School management](school-management.md)
- [User management](user-management.md)
- [AI and usage](ai-settings.md)
- [Lesson: Know the four roles](../learn/open.md#roles)
