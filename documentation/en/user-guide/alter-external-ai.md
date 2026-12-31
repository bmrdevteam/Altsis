<!-- guide-source-ko: sha256-c630e2953631c376 -->
# Connect an outside AI app (MCP)

If you already have an AI app you are used to, you can connect it to Altsis. As far as you allow, the connected app reads your schedule and boards, drafts posts and activities, and sends the drafts to Altsis. In Settings this is called “AI apps”. If you change your password, all connections are cut and you connect them again. If Alter is enough for you, you do not need this.

- **Who**: Teachers and school admins. Students do not use it
- **Where**: Settings › Alter › AI apps
- **First**: This is off at first. An academy admin turns it on under “Alter features”, in “Plan” ([AI and usage](../admin-guide/ai-settings.md)). The AI app you want to use also has to be able to connect to outside services

## Connect an AI app

You start from the app. You never type your password into it. You sign in only on the Altsis screen.

1. Open **Settings › Alter › AI apps** and copy the address under “Connect by signing in from an app”.
2. In your AI app's settings, find the place to add an outside service and paste the address. Some apps call it a “connector”.
3. Sign in on the Altsis screen that the app opens.
4. Read the consent screen and press “Allow”.

![The consent screen you see when you sign in to Altsis from an app](/guide-images/en/1-19-1.webp)

| No. | Name | What to check |
|---|---|---|
| ① | Where you return | Make sure this is the address of the app you use. If you do not know it, press “Decline”. |
| ② | School and season | The app reads only the season you choose. When the season changes, connect again. |
| ③ | What it can do | The kinds of data the app can see. |

> [!WARNING]
> **If you did not start this**
> If the consent screen appears when you were not trying to connect anything, press “Decline”. Do the same if it opened from a link someone sent you.

## What a connected app reads

A connected app is a service outside your school. What it reads goes to the company that runs it. So there is a line between what goes out and what does not.

| Does not go out | Goes out |
|---|---|
| Student records, evaluations, student lists | Your to-dos, events, courses, and goals |
| Responses submitted to activities | Activities, posts, and comments on boards |
| Personal notes on events | School events, classroom usage, credit rules |
| The names of people who asked for approval | The titles in your pending approvals |

Posts and comments on a board include what students wrote. The names of students registered this season are changed to “Student” before they go out. But only the names are hidden. If a post has a nickname or a story about someone's family, it goes out as it is. Even without a name, some writing makes it easy to guess who wrote it.

So if there is a board where students share what is on their minds, do not ask an app to read it. A connected app cannot see what you cannot see. Put the other way around, the app can read any board you can.

## Make a draft in the app, save it in Altsis

Once your AI app is connected, ask it the way you usually do.

- “Look at this week's school events and find when I am free”
- “Read the posts on the Winter camp board, then draft a post about what to bring”
- “Make a draft quiz activity from this worksheet for the Exploring literature board at Starlight School”

![A post made by another AI app is also saved only after you confirm it in Altsis](/guide-images/en/1-19-2.webp)

An app can make drafts of only two things: board posts and activities. It cannot publish them directly. When a draft is made, the app gives you an Altsis address. Press it, and a confirmation card opens in the Alter window. It is all right if you lose the address. The same card is in your list of Alter conversations.

![A draft card that arrived in the list of Alter conversations](/guide-images/en/1-19-3.webp)

Read the text to the end and choose the “Audience”. At first it is “Only me (private)”. Press “Run”, and it is saved as it is. You will feel easier if you save it as private, edit it on the board, and then publish it. The card closes after one day.

Outside apps cannot add events, write evaluations, or send messages. Ask Alter for those ([Talk to Alter](alter.md)).

## Disconnect an app, and how long a connection lasts

The apps you connected are under “Connected apps” in **Settings › Alter › AI apps**. Look at “Last used”, and press “Disconnect” for any app you do not use.

![“Settings › Alter › AI apps”](/guide-images/en/1-19-4.webp)

A connection ends by itself after 90 days. It also ends if you do not use it for 30 days. To keep using it, allow it again. Each person can connect up to 10 apps. If you connect the same app again, the new connection takes the place of the old one. If you lose your phone or computer, open this screen first and disconnect.

After you disconnect, the app can read nothing more. What it has already read is not erased. For that, delete the conversation in the app itself.

## Connect with a token

For a program that cannot show a sign-in screen, use “Connect with a token” at the bottom of **Settings › Alter › AI apps**. A token is like a password. If you are not sure what it is, you do not need to make one.

1. Choose a season at the top of the screen. The token reads only that season.
2. Under “New token”, enter a name that tells you what it is for, and press “Create token”.
3. Press “Copy token” and put it into your program right away. The token is shown only this once.

Each person can keep up to 5 tokens on, and each ends 90 days after it was made. You cannot see a lost token again, so make a new one and press “Turn off” on the old one. Do not show a token to anyone or paste it into a messenger.

## Outside MCP servers

There is also a feature that works the other way around. When the owner registers an outside service, a teacher's Alter calls that service's tools during a conversation. Teachers have nothing to set up. It is off at first. Only the owner can turn it on, under “Alter features” in the academy's “AI”. The academy admin's “Plan” does not have this switch.

- Only tools that the outside service declares as read-only can be allowed.
- Text with a student's name in it is not sent.
- Each person can make up to 50 calls a day. It is not used in scheduled runs or student accounts.

## Common questions

### I pasted the address, but it does not connect.

If the consent screen says “External AI connections are off for this academy”, the academy has to turn them on. If you do not see that message and it still fails, check the app's own help to see whether your app and plan can connect to outside services.

### The app says it cannot see the list of students.

That is as it should be. Student lists, evaluations, and records do not go outside. For work that needs student information, ask Alter.

### The app talks about events from the wrong season.

It is still looking at the season you chose when you connected. Disconnect it in the app, connect again, and choose the current season.

### Can I connect Google Calendar too?

Yes, in **Settings › Alter › Google**. There, Alter reads your Google events and the files you picked ([Connect Alter to Google](alter-connections.md)). Google events do not show on the Altsis schedule screen.

## See also

- [Talk to Alter](alter.md): confirmation cards and the list of conversations
- [Connect Alter to Google](alter-connections.md): connect Google Calendar and Google Drive
- [AI and usage](../admin-guide/ai-settings.md): turn it on or off for the academy
- [Privacy and security](../admin-guide/privacy.md): look over what goes outside
