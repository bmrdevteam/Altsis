<!-- guide-source-ko: sha256-ece84719fc157e5c -->
# Alter direct messages, web search, and image generation

Alter can send a message for you, read the messages you received, look things up outside the school, and draw a picture. All four are off at first, and each academy turns them on one by one.

- **Who**: Teachers and school admins. Students do not use them
- **Where**: The star button at the top of the screen › Agent. You can also send a message from Chatbot. For pictures, “Image” under “Skills”
- **First**: An academy admin turns on “Direct messages”, “Read direct messages”, “Web search”, and “Image generation” under “Alter features”, in “Plan” ([AI and usage](../admin-guide/ai-settings.md))

## Send a direct message with Alter

The meeting time has changed, and someone needs to know. Leave that one line to Alter. The message goes out in your name, to your direct chat with that person.

1. Write to Alter, “Send Eunho Lee a message that tomorrow's meeting has moved to 10”.
2. On the card, check who will receive it and read the message to the end.
3. If it is right, press “Send”. Press “Cancel”, and nothing is sent.

| Good to know | Details |
|---|---|
| Who can receive it | People registered this season. You cannot send one to yourself. |
| Several people | Up to 20 at a time. They are not put in one chat. Each person gets their own message. |
| Length | Up to 200 characters. For anything longer, write it yourself in chat. |
| People with the same name | Alter first asks which one you mean. Look at the ID and choose. |

> [!WARNING]
> **You cannot take back a sent message from the card**
> Look at the recipient first. It may be someone else with a similar name. Do not leave grades or counseling matters to Alter. Talk in person, or write with care in chat yourself.

You can remind people who have not submitted an activity even when this feature is off. Ask “Remind the students who have not sent in the sign-up form”, and they get a notification, not a message.

## Read the direct messages you received

Messages piled up while you were away for a few days. Ask Alter instead of opening them one by one.

- “Sum up my unread direct messages”
- “When did Eunho Lee mention the meeting room?”
- “Read Eunho Lee's message and write a reply”

Alter reads only your own one-to-one chats. It does not read group chats or board chats. For attached files it sees only the name. It reads up to the latest 40 messages at a time and tells you how many are left. The other person does not see the message as read when Alter reads it. Alter writes the reply as text, and if you ask it to send, it checks with you on a card.

If you ask for a reason, such as “See why these students have not turned in the report”, Alter also looks for that assignment in the messages those students sent you and includes what it finds.

> [!WARNING]
> **What the other person wrote also goes to the AI company**
> They sent the message only to you. Do not ask Alter about chats on counseling or health. Read those yourself.

Scheduled runs do not use this feature. To have messages summed up as they come in, set up an event schedule separately ([Scheduled runs](alter-schedule.md)).

## Web search

When you need public information from outside the school, Alter finds it on the web and answers. Ask, for example, “Find safety rules for winter hiking”. The sources are listed under the answer.

- Press a source to check the original text. If no source was found, the answer says that its source could not be confirmed.
- Alter leaves students' names and contact details out of the search words. Even so, it is safer not to write them in the first place.
- There is no limit on how many times you search. Each search uses some of your daily amount.
- School data such as grades and events is looked up in Altsis, not on the web.

Event schedules do not search the web ([Scheduled runs](alter-schedule.md)).

## Image generation

When a notice or slides need a picture, describe it to Alter.

1. In the Alter window, choose “Image” under “Skills”. You can also just write “Draw a picture of…”.
2. Pick the art style (photo-like, illustration, watercolor, icon), the shape, and where you will use it. If you leave them as they are, Alter decides from your request.
3. Send a short request such as “a snowy mountain for the winter camp notice”. Alter turns it into a detailed description.
4. On the card, read the picture description and the cost of one picture, then press “Run”. If the description is off, press “Cancel” and write what to change.
5. The picture appears in the conversation after a minute or two. Press it to see it larger. You can close the window while you wait.

The buttons above the picture move it where you need it.

- **Add to slides**: appears when you have slides open in the post editor. The picture goes on the current page.
- **Save to Drive**: puts it in the “Alter pictures” folder in My drive. Schools that do not use Drive do not see this button.
- **Draw again**: gives you a new card with the same description. To change something, write “brighter” or “make it portrait”.

One picture uses about 50 to 80 Alt. Drawing again costs the same as a new picture.

Each person can make up to ten pictures a day. Alter does not make the faces of real students or other real people. Scheduled runs do not make pictures either.

Letters and numbers inside a picture easily come out wrong. Leave dates and places out of the picture and write them as text.

## Common questions

### Alter says it cannot send messages.

Either the academy has not turned on “Direct messages”, or chat is off. If it is urgent, send it yourself in chat ([Chat](chat.md)).

### It says it cannot read my messages.

“Read direct messages” is a separate switch from “Direct messages”. An academy admin turns it on under “Alter features”, in “Plan”.

### It answers that web search is off.

It has to be turned on under “Alter features”, in “Plan”. Ask an academy admin.

### It says this school cannot make pictures yet.

“Image generation” is on, but no AI that draws pictures has been registered. The academy admin registers one under the plan ([Academy management](../admin-guide/academy-management.md)).

### I am not sure whether I can trust the source of an answer.

See who wrote it and when. Before you copy a number or a date into a notice, check it once more in something the organization itself published.

## See also

- [Talk to Alter](alter.md): confirmation cards and undoing
- [Chat](chat.md): direct messages you write yourself, person to person
- [Alter skills](alter-skills.md): drafts of notices and slides
- [AI and usage](../admin-guide/ai-settings.md): Turn the four features on and off
