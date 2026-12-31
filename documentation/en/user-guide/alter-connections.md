<!-- guide-source-ko: sha256-f0c2985507ba519e -->
# Connect Alter to Google: Google Calendar and Google Drive

You can connect your own Google Calendar and Google Drive to Alter. Alter then looks at your Google events as well when it answers, and reads the files you have picked. Google events do not show on the Altsis schedule screen.

- **Who**: Teachers and school admins. Students do not use it
- **Where**: Settings › Alter › Google
- **First**: This is off at first. An academy admin turns on “Google Calendar” and “Google Drive” separately, under “Alter features”, in “Plan” ([AI and usage](../admin-guide/ai-settings.md))

## Connect your Google account

1. Open **Settings › Alter › Google**.
2. Press “Connect Google Calendar” or “Connect Google Drive”.
3. On the Google screen, choose your account and allow the permission. If a permission box is empty, be sure to check it.
4. Come back to Altsis and look for “Connected”. You also see the account, the day you connected, and the day it was last used.

Finish in the same browser you started in. You connect separately for each academy.

If your school gave you a separate Google account, it is better to choose that one. Your personal and school events will not get mixed up.

## See and add Google Calendar events

Once you are connected, ask “What is on my schedule this week?” and Alter looks at both your Altsis and Google events. It reads up to 62 days at a time, from your main Google calendar.

When you want something in Google Calendar, name it outright.

1. In Alter, set the mode to “Agent”.
2. Write “Add a meeting on Friday at 4 to Google Calendar”.
3. On the card, check the Google account, name, date, and time, then press “Add”.

If you only say “Add an event”, it goes into your Altsis schedule ([Add events by asking](alter-memory.md#add-events-by-asking)). Alter cannot invite other people, or edit or delete Google events. Do that in Google Calendar.

## Pick Google Drive files

Connecting Drive alone does not let Alter read any file. It reads only the files you pick.

1. In **Settings › Alter › Google**, press “Pick files”.
2. Choose files in the “Pick files for Alter to read” window. You can choose several at once.
3. Ask Alter using the file's name, for example “Sum up the meeting minutes file”.

| What it can do | What it cannot do |
|---|---|
| Read Google Docs, Sheets, Slides, and text files | Find or read files you did not pick |
| Keep up to 20 picked files | Edit, delete, or share files |

A file it cannot read is marked “Format Alter cannot read”. It reads only the first part of a very long file. When Alter no longer needs a file, press “Remove” next to it.

The content of the file is sent to an AI company to make the answer. Do not pick files with students' contact details or counseling records.

## Disconnect Google

In **Settings › Alter › Google**, press “Disconnect” and confirm. Once Calendar is disconnected, Alter no longer reads or adds Google events. When you disconnect Drive, the list of picked files is cleared too. You can also cut the connection by taking back the permission in your Google account settings.

## Common questions

### It says “Google Calendar connection is off for this academy”.

The academy has not turned it on. Ask an academy admin. Even if you connected earlier, Alter cannot read your Google events and files once the academy turns it off.

### It says “This server has no Google connection set up”.

The person who runs the server has to prepare the Google connection. Pass on the message as it appears on the screen.

### I came back from the Google screen, but it is not connected.

Either you did not check the permission box, or too much time passed and the request ended. Start again from the beginning in the same browser, and check the permission for events or Drive.

### I want to see Google events on the Altsis schedule screen.

This is not possible now. Google events come up only when you ask Alter.

## See also

- [Talk to Alter](alter.md): how to ask, and confirmation cards
- [Alter memory, events, and reminders](alter-memory.md): add events by asking
- [Connect an outside AI app (MCP)](alter-external-ai.md): read Altsis from the AI app you use
- [Schedule](calendar.md): the Altsis schedule screen
