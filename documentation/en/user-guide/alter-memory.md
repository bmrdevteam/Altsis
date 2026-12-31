<!-- guide-source-ko: sha256-e83fc6033b4746ea -->
# Alter memory, events, and reminders

There are things you add to every request: “Keep it short”, “Put the weekday with the date”. Have Alter remember them once, and it follows them in new conversations too. This page also shows how to add events and reminders by asking Alter.

- **Who**: Teachers and school admins. Students do not use memory. They can add events and reminders when the school allows it
- **Where**: Settings › Alter › Memory, or the star button at the top of the screen
- **First**: AI has to be on for the academy and the school ([AI and usage](../admin-guide/ai-settings.md))

## Save a memory

Alter does not listen in on conversations and remember things by itself. Only what you tell it to keep stays. There are two ways to save something.

- In a conversation, say “Remember to put tables in weekday order”. A confirmation card appears. Press it to save.
- In **Settings › Alter › Memory**, choose a type, write the content, and press “Save”.

![“Settings › Alter › Memory”](/guide-images/en/1-18-5.webp)

| Type | What to write |
|---|---|
| Preference | The shape and tone of answers. Within three lines, tables in weekday order |
| Context | What you do. I teach Exploring literature and I am a grade 10 homeroom teacher |

Alter uses its memories in both conversations and scheduled runs. Only you can see them.

> [!WARNING]
> **What not to write**
> A memory is not saved if it has a student's name, counseling or guidance details, contact details, or a password. Keep things about a student in the student records, not in memory ([Student records](archive.md)).

## Edit and delete memories, and how many you can keep

Alter keeps up to 50 memories of up to 500 characters each. It does not read all of them for every answer, though. A few short, clear ones work better than many long ones.

When your work changes, press “Edit” in **Settings › Alter › Memory** to change a memory, or “Delete” if you no longer need it. “Delete all” cannot be undone. Memories are deleted by themselves after the next school year ends. Each one shows the date it is kept until.

## School context

At the bottom of **Settings › Alter › Memory** is “School context”. Here a school admin writes down what everyone's Alter at the school should know, for example “This week is midterm exam week”. An answer that used it is marked “School context”. If an answer does not match how things are at your school, ask an admin whether what is written here is out of date.

## Add events by asking

You can add an event by asking Alter, without opening the calendar.

1. Press the star button. Either mode works, “Chatbot” or “Agent”.
2. Say something like “Add a parent meeting on March 2 at 3 PM”.
3. On the card, check the name, date, and time, then press “Add”.

If you do not say when it ends, Alter sets aside one hour. If you do not give a time, it becomes an all-day event. Look at the card, and if something is off, keep talking and ask for a change.

| What you want | What to say |
|---|---|
| A repeating event | Add a subject meeting every Monday at 4 |
| An event over several days | Add winter camp from December 28 to 30 |
| A reminder beforehand | Add a meeting at 2 tomorrow and remind me 30 minutes before |
| A certain calendar | Put it in my work calendar |
| Move or delete | Move only this week's subject meeting to 5 |

If you do not say when a repeating event ends, it repeats until the last day of this season. If you want to change just one of them, say which day. Without a date, the whole series may change, so read the card. For a reminder beforehand, choose from when it starts, 15 minutes, 30 minutes, one hour, or one day before.

If an event with the same name is already there at the same time, the card says so. Unless you mean to add it again, press “Cancel”.

### Add a school event

You can add events only for yourself. You cannot create them for other people. A school admin can add an event for the whole school by saying “Add it as a school event”. The people at the school are not notified. To notify them as well, add the event on the schedule screen and turn on “Notify whole school” ([Schedule](calendar.md)).

## Add reminders by asking

A reminder is a note that goes off at a set time. Tell Alter “Remind me at 8 tomorrow morning to bring the field trip list”, and a card appears. Check the time and press “Add”.

- It needs a time. You cannot make one for a time that has already passed.
- If you already have a reminder with the same content, the card tells you. To change only the time, say “Change the time of that reminder”.
- When something is done, say “I am done with the list reminder”, and it is finished.

You can ask for several at once. One card holds up to eight events and reminders. You can see your reminders on the schedule screen ([Schedule](calendar.md)).

## Common questions

### It answers differently from what it remembered.

What you say on the spot comes before memory. See whether any memories contradict each other, and delete the old ones.

### Can a scheduled run add events?

No. Scheduled runs only read. Open the conversation a scheduled run left behind and ask from there. Then you can add the event through a card ([Scheduled runs](alter-schedule.md)).

### I want to add it to Google Calendar.

First connect Google Calendar. Then name it outright: “Add it to Google Calendar” ([Connect Alter to Google](alter-connections.md)). If you only say “Add an event”, it goes into your Altsis schedule.

## See also

- [Add events by asking](../learn/alter.md#agent): a lesson you follow step by step
- [Talk to Alter](alter.md): confirmation cards and undoing
- [Schedule](calendar.md): work with events and reminders on the screen
- [Alter for students](alter-student-mode.md): when students add events by asking
