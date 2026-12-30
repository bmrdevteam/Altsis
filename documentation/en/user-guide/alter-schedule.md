<!-- guide-source-ko: sha256-32778f4cdbb30940 -->
# Scheduled runs

Every Monday morning you ask the same things: papers due this week, meetings, approvals that have piled up. Put it on a schedule instead. With scheduled runs, Alter looks things over and sums them up by itself, at a set time or when something happens. The result comes as a notification and stays in your Alter conversations.

- **Who**: Teachers and school admins. Students do not use it
- **Where**: Settings › Alter › Scheduled runs
- **First**: Scheduled runs are off at first. The owner turns them on under “Alter features”, in the academy's “AI” ([AI and usage](../admin-guide/ai-settings.md))

## Schedule by time

A schedule needs only three things: what, when, and how often.

1. Open **Settings › Alter › Scheduled runs**.
2. Fill in “Name” and “What to run”. Write it the way you usually ask Alter.
3. Leave “Trigger” on “Time”. Under “Repeat”, choose “Weekly”, “Daily”, or “Once”.
4. Set the time and days, then press “Save”.

![A new schedule in “Settings › Alter › Scheduled runs”](/guide-images/en/1-18-1.webp)

### Ask Alter to schedule it

You do not have to go to Settings. You can say it. Ask the agent “Every Monday at 8, sum up this week's to-dos and school events”, and a schedule card appears. Check the day and time, then press “Save”. This card too creates nothing until you press it.

![Asking Alter makes the same schedule](/guide-images/en/1-18-2.webp)

If you cannot think of what to ask for first, start with one of these.

| When | What to run |
|---|---|
| Every day at 8 AM | Sum up today's courses, meetings, and anything due today at a glance |
| Every Friday at 3 PM | Find the days next week when a school event clashes with my courses |
| Every Monday at the end of the season | Tell me how many students in my courses have empty evaluations |
| Once, the day before camp | List the students who have not signed up for winter camp yet |

## Schedule by event

Sometimes what happens matters more than what time it is, as with approval requests. In that case, change “Trigger” to “Event” in **Settings › Alter › Scheduled runs**. An event here means something that happened at school. Event schedules can be saved only where the academy admin has turned them on separately.

![Change “Trigger” to “Event” and choose what should set it off](/guide-images/en/1-18-3.webp)

| What you choose | When it runs |
|---|---|
| Approval request | An approval request notification comes to you |
| Form submitted | Someone submits an activity where you can see every response |
| Form posted | A new activity goes up on a board you belong to |
| School event | A new school event is added. Personal events do not count |
| Direct message | A message comes to you. Board chats do not count |

“Batching window” is how long Alter waits after something happens before it sums everything up in one go. Choose 5, 15, or 60 minutes. Even on a day when submissions pour in, you do not get one notification after another. You can narrow it down by board, form, or sender. If you do not, it watches them all. Things you do yourself do not set it off.

Think twice before you choose direct messages. The content of the messages is sent to an AI company, so you have to check a consent box before you can save. But that consent is yours, not the other person's. If delicate things pass between you, as in counseling, it is better not to use it.

## What scheduled runs read, and what they cannot do

Scheduled runs work while no one is watching, so they only read. They do not add events, publish posts, or send messages. If your request has words that change something, such as “Submit it” or “Approve it”, it is not saved. Change it to “Look it over and sum it up”.

The two kinds of schedule do not read equally far.

| | Schedule by time | Schedule by event |
|---|---|---|
| Reads | To-dos, events, your courses, and the list, evaluations, and records of your students | What happened, your to-dos, and the guide to using Altsis |
| Why | It acts only on words you wrote. | It reads and acts on words other people wrote. |

Event schedules do not read student information. It is a fence, in case someone has slipped something strange into a text.

## See the results

The result of a scheduled run stays in two places. A short notification comes to you, and the full answer is added to your list of Alter conversations as a new conversation. Press the notification to open it.

If the run read student information, the notification does not show the content. It only asks you to look in your Alter conversation. That way no student's name lights up on a phone lying on your desk.

## Edit, turn off, and delete schedules

The schedules you made are in “My schedules” in **Settings › Alter › Scheduled runs**.

![The schedules you made are listed under “My schedules”](/guide-images/en/1-18-4.webp)

- “Turn off” gives a schedule a rest. Press “Turn on” and it runs again.
- “Run now” tries it once right away, without waiting for the time. It is a good thing to press after you make a new one.
- “Edit” changes the content and the time. “Delete” removes it for good.

Each person can make up to 10 schedules, and up to 5 of them can be event schedules. One event schedule runs up to 12 times a day, and all of yours together up to 24 times a day. What scheduled runs use also comes out of your daily amount. If there is a schedule you never read, it is better to turn it off.

> [!NOTE]
> **Make them again for a new season**
> A schedule looks at the season that was chosen when you made it. When the season changes, delete the old schedules, choose the new season, and make them again.

## Common questions

### It is Monday, and no result has come.

Look at “Last run” in “My schedules”. If it says “Skipped”, the reason is next to it. Often you have used up your daily amount, or the academy has turned the feature off. If it says “Off”, press “Turn on”. An event schedule turns itself off after it fails three times in a row.

### The results are too long every time.

Say what shape you want under “What to run”. Add “Within five lines” or “Only what is urgent”, and check it with “Run now”. If you want the same shape from every schedule, put it in [Memory](alter-memory.md).

### Can I reply to a scheduled run?

Yes. Press the notification to open the conversation, and carry on talking. Look at what it found and say “Add the first of these to my schedule tomorrow”. From then on, you can save through a confirmation card.

### My approval request schedule does not run.

It runs when an approval notification comes to you. First check whether approval notifications have been turned off for the school or the board ([Approval notifications](approval.md#approval-notifications)).

## See also

- [Talk to Alter](alter.md): how to ask the agent
- [Alter memory, events, and reminders](alter-memory.md): have it remember what you keep repeating
- [Make your own skill](../learn/alter.md#skill): a lesson on saving a weekly request
- [AI and usage](../admin-guide/ai-settings.md): turn on scheduled runs and set limits
