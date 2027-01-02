<!-- guide-source-ko: sha256-4c878c13645df947 -->
# AI and usage

This is where you turn on Alter, the AI assistant in Altsis, and decide who uses it and how much in a day. Deciding comes before turning it on. Write down your school's agreement at the same time: who uses it, what you leave out, and who is responsible when it is wrong.

- **Who**: The owner (of the platform) turns on AI for the academy, and a school admin turns it on for the school and its roles. School admins and academy admins set the daily limits
- **Where**: Manage › AI. For models and usage, Academy admin › Plan
- **First**: Read [Our school's AI agreement](#write-down-our-schools-ai-agreement) below together at a staff meeting

## Turn on Alter

If you turned on the “AI” switch and teachers still have no star button, one of three things is left. The academy, the school, and the role all have to be on.

![The star button shows only when all three are on](/guide-images/en/2-14-1.webp)

1. The owner turns on CTRL under “Plan” and “AI” under “On and off” for the academy.
2. A school admin opens **Manage › AI** and turns on “AI” at the top.
3. Just below, under “Role permissions”, turn on “Teacher”.
4. Ask one teacher to refresh the page and see whether the star button is there.

AI is turned on and off for each school. You do not need to turn it on again when the season changes.

## Choose an AI model and API key

The academy chooses which AI to use. In **Academy admin › Plan**, pick one of two under “AI model to use”.

| Choice | Cost | Monthly limit |
|---|---|---|
| Owner default model | You pay as agreed with the owner. | The owner sets it. Without a limit, AI cannot be used. |
| Own API key | The academy pays the AI company directly. | Does not apply. You set it on the AI company's side. |

The daily limit for each person applies either way.

### Add your own API key

An API key is a string of letters that works like a pass from the AI company. Do not leave it in a messenger or a document.

1. Choose “Own API key” and pick an “AI provider”. If you choose one marked “Testing”, Alter and the chatbots in activities are closed to students.
2. Enter the key you got from the AI company and press “Test” to see whether it works.
3. Save it. Altsis switches to your own key by itself.
4. Choose a model. You see the list this key can use. If the list has changed, press “Reload”.

A saved key shows only in part. You cannot see it again, so if you lose it, get a new one from the AI company. If you delete the key, you go back to the owner's default model.

### AI for text and AI for images

You choose “Text” and “Images” separately, because some AI cannot make images. If you do not want images, choose “Off”. Images can be made only in academies where an academy admin has turned on [“Image generation”](#turn-on-more-alter-features), up to ten a day for each person.

## Set role permissions

For the first month, turn on only “Teacher” and try it out. Once you have gathered what went well and what was awkward, open it wider. You set this in **Manage › AI**.

![The “AI” screen under Manage](/guide-images/en/2-14-2.webp)

| No. | Name | What it does |
|---|---|---|
| ① | AI | The switch for the whole school. When you turn it off, the settings below are hidden, not deleted. |
| ② | Role permissions | Turns on “Teacher”, “Student”, and “Activity chatbot for students” separately. School admins follow “Teacher”. |
| ③ | Add exception | Sets one person to “Allowed” or “Not allowed”. |

An exception comes before the role. You can allow one student while “Student” is off, and block one teacher while “Teacher” is on. You have to choose the name from the list, or it does not save.

If your school uses only the schedule and boards, with no season running, you see one more row called “Member (no season)”. It opens AI to people who have no registered role ([Use Altsis without a season](school-management.md#use-altsis-without-a-season)).

## Set the daily Alt limit

It is a problem if one person has AI read a long file twenty times while someone else never gets a turn. With a daily amount, a month's worth does not vanish in a few days. Set it in **Manage › AI**, under “Daily Alt limit per user”.

Alt is the unit that counts how much AI you use. With the default model, 10,000 tokens is 1 Alt. Other models count at a set rate. Tokens measure the length of what the AI reads and writes. Each web search adds a set amount, and images are counted one by one.

![Where you set the daily amount for each role. The numbers are examples](/guide-images/en/2-14-3.webp)

| No. | Name | What to look at |
|---|---|---|
| ① | Daily Alt | You write one for each role. Suggested values are filled in at first. |
| ② | Roughly enough for | An estimate based on short questions. With long files it is far fewer. |
| ③ | If all is used | The total if everyone used all of it for 20 days. |
| ④ | Notice line | Tells you when the sum goes over this month's limit. |

Seeing the notice line does not mean you have to cut the limit. Few people use all of it every day. Leave some room, look at the first month's usage, and then adjust. For the few who use a lot, set their own amount under “Different for one person”.

A person who runs out cannot use AI any more that day. It fills up again at midnight. When you have changed everything, press “Save limit”. You can also ask Alter: “Change it to 100 for teachers and 30 for students.” Nothing changes until you press the confirmation card.

> [!WARNING]
> **These values apply to the whole academy**
> If you have two schools, a limit changed in one applies to the other as well. Any school admin can change it, so talk with the admins of the other schools first.

## See this month's AI usage and the audit log

Look in **Academy admin › Plan**. The “AI” card shows a bar with this month's usage and limit, and it tells you when you pass 80%. When the monthly limit runs out, everyone's Alter stops until the 1st of the next month. It would be hard to have it stop in the month you write final evaluations, so check a month ahead and ask the owner for more.

When a teacher gives Alter a task, Alter works out the answer twice and shows the better one. So the same task uses about twice as much as a single answer would. Take this into account when you set limits.

Usage on your own API key does not count in this bar. It does count toward the daily limit. “Usage by model” shows how many times each model was used in a month, and for how many Alt.

Below that, the “Alter audit log” keeps who asked for what and when, and whether it was saved. It does not keep the questions, the answers, or student information. Use it to find out why something was changed by mistake. It is not a chart for comparing who uses AI the most.

## Connect school materials to skills

If what Alter writes does not sound like your school, it has not read your school's standards yet. How to make and add materials is in [Alter skills](../user-guide/alter-skills.md). An admin decides which of them everyone uses, under “Skill settings” in **Manage › AI**.

![Materials chosen for the “Evaluation” skill to follow](/guide-images/en/2-14-4.webp)

1. Press “Open Library”, make a guideline or a reference, and set its visibility to the school. For good materials that teachers uploaded, press “Make official”.
2. Go back to **Manage › AI** and choose a skill such as “Evaluation” in “Skill settings”.
3. Check the items that skill should always follow. They save right away.
4. Get one draft together with a teacher, look at the sentences that are off, and fix the guideline.

You can link up to 20 items to one skill, but more does not make it better. For “Evaluation”, one writing guideline and one set of achievement standards is enough to start. When the year changes, clear the checks on old materials. If last year's calendar is still there, the AI gives last year's answers.

### Tell it something for a short while in School context

Some things only need to be known for a short while, like exam week. Do not put them in the library. Write one line in “School context”, at the bottom of **Settings › Alter › Memory**. If you write “Final exams are from December 21 to 24”, Alter takes it into account for everyone at the school. Only school admins can write there, up to 500 characters each and 30 in all. Student names and counseling details are not saved. Delete what is over.

## Open Alter to students

Two doors open Alter to students. An academy admin turns on “Student mode” in “Plan”, and a school admin turns on “Student” under “Role permissions” in **Manage › AI**.

Even then, it is not the same Alter that teachers have. Students use it for their own events and reminders and to ask how to use Altsis. They cannot see other people's information or grades, and it is set up not to write their homework answers for them ([Alter for students](../user-guide/alter-student-mode.md)). Still, what students write goes to the AI company. Have three things ready before you open it.

1. Tell the guardians. If you have students under 14, get consent from their legal guardians.
2. Write in your school's privacy policy that data is handled by an AI company ([Privacy and security](privacy.md)).
3. Talk to the students first: do not write about friends or your own secrets, and check the answers, because they can be wrong.

Open “What the academy must do to protect minors” in **Manage › AI** to see what to take care of. With some AI companies, the school has to apply for something itself. Laws and terms change too, so read it again before you turn it on.

> [!WARNING]
> **A chatbot inside an activity has its own switch**
> An “AI chatbot” question that a teacher put in an activity does not follow “Student mode” or “Student”. It follows “Activity chatbot for students”. This switch is off in a new school and on in schools that were already using Altsis. If you have decided not to open AI to students yet, turn this switch off too.

If a guardian has not agreed, set that student to “Not allowed” with “Add exception”. Where the chatbot would be, the student sees “Without AI” and what the teacher wrote for them to do instead. They can submit without a chat even when the chatbot is required, and the response says “Done without AI”.

How far students may use AI in each activity is up to the teacher, under “AI use” in that activity. If it is set to “Not allowed”, Alter and the chatbot are closed while the student writes it ([Activities](../user-guide/forms.md#set-how-far-students-may-use-ai)).

## Turn on more Alter features

“Agent” is on from the start. It looks through school data and works in several steps, so it uses a lot of Alt. When it is off, the Alter panel has only Chatbot and the skills on each screen, and custom skills do not work. “Student mode”, “Scheduled runs”, and “External AI connection (MCP)” follow their own switches.

Everything below is off at first. An academy admin turns each one on under “Alter features”, in “Plan”. It is not too late to wait until someone needs it.

| Name | When it is on | Decide first |
|---|---|---|
| Scheduled runs, Event schedules | It works by itself at a set time, or when there is a submission or an approval ([Scheduled runs](../user-guide/alter-schedule.md)). | Whether it may also read incoming messages |
| External AI connection (MCP) | Other AI apps that teachers already use can read Altsis ([Connect an outside AI app](../user-guide/alter-external-ai.md)). | Whether they may read boards with students' posts |
| Google Calendar, Google Drive | Teachers connect their own Google events and the files they pick ([Connect Alter to Google](../user-guide/alter-connections.md)). | Whether to use only school accounts |
| Direct messages | It sends messages in the teacher's name. It checks with the teacher before sending. | Whether your school uses chat |
| Read direct messages | When a teacher asks, it reads that teacher's direct messages and answers. | Whether staff and students know that what the other person wrote also goes to the AI company |
| Web search | It answers from the public web. | A habit of checking sources |
| Image generation | It makes pictures. It does not draw real people. | Where the pictures may be used |
| External MCP servers (owner only) | Alter calls outside tools that the owner has registered. | Only what you truly need |

The owner can turn the same features on and off in the academy's “AI”. Only the owner can turn on “External MCP servers”. The switch is under “Alter features” in the academy's “AI”, and it does not appear in the academy admin's “Plan”. “Event schedules” works only when “Scheduled runs” is on too. The Google connections also need to be set up on the server.

## What goes to the AI company

“Does an AI company see my child's grades?” An admin should be able to answer that. Alter's answers are made by an AI company outside the school. Whatever the answer needs goes there.

![Where your data goes when you ask Alter](/guide-images/en/2-14-5.webp)

When you ask for a draft evaluation, the evaluations already written go along. Student names are replaced with a label such as “[Student 1]” before they are sent, and put back when the answer arrives. This applies to every draft, such as evaluations, records, grading and documents, and to the activity chatbot and AI chat on boards. In a conversation with Alter, names are sent as they are, because Alter has to find students by name. Mobile phone numbers, email addresses, and numbers that look like resident ID numbers are always hidden before they are sent, in chats and in drafts. Home phone numbers, addresses, nicknames, and writing inside photos cannot be hidden. Do not count on a machine to hide things for you. Agree from the start to leave out contact lists and health surveys. For record items that must never be sent, such as counseling and health, turn off “Send to AI” in **Manage › Records** ([Student record forms](record-forms.md)).

How long a company keeps what it receives, and whether it uses it for anything else, differs from company to company. Read the parts about schools and minors in the terms of the AI company you chose, and write down what you find. That is what you show to parents.

### Decide how long to keep AI chats

Under “Chat retention” in **Manage › AI**, choose 6 months, 1 year, 3 years, or “Forever” for “Alter chats” and “Activity chatbot chats”. Both start as “Forever”, so nothing is deleted on its own. The period is counted from the last day a chat was used. Deleting starts 30 days after you choose a period, so you can change it back within that time. Chats that will be deleted soon show the date in the list.

Deleted chats cannot be restored. If you use activity chatbot chats as evidence for an evaluation, allow enough time for the evaluation and any appeals to finish. The responses students submitted stay even after the chat is deleted. This does not delete text that has already gone to the AI company.

## Write down our school's AI agreement

Once you have decided all this, what is left is to write it down. Nobody reads long rules. One page you can put on the staff room wall is enough.

![A one-page agreement you can edit at a meeting](/guide-images/en/2-14-6.webp)

Do not use it as it is. Read it line by line at a meeting and change it. The line you talk about the longest is the one your school needs most. Post the finished agreement on the staff board, and put a short version in the library as a guideline. Then Alter reads the same agreement.

## Common questions

### What happens if I turn off AI?

The star button disappears, and schedules that people made do not run. Evaluations and posts already saved stay as they are. Chats and the library are not deleted either, so when you turn it on again, you carry on.

### Can teachers see what students say to Alter?

Only the person who had a chat with Alter can see it. What teachers can see is the conversation with a chatbot inside an activity. Tell students about this difference too.

### Just one teacher has no star button.

See whether they are in “Exceptions” as “Not allowed”, and whether they are registered as a teacher this season.

### A teacher asks to connect the AI app they use to their school account.

If you turn on “External AI connection (MCP)”, teachers connect it themselves. Read the table of what goes out in [Connect an outside AI app](../user-guide/alter-external-ai.md) together before you turn it on.

## See also

- [Talk to Alter](../user-guide/alter.md)
- [Academy management](academy-management.md)
- [Lesson: Turn on Alter](../learn/alter.md#aion)
- [Lesson: Teach it your standards](../learn/alter.md#library)
