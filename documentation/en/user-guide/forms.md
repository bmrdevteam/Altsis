<!-- guide-source-ko: sha256-0fce4bbb961d5b6e -->
# Activities

With an activity, you write questions, publish them, and read the responses in a table. Club sign-ups, meeting times, field trip fees, short quizzes, and reflection papers are all activities. An activity closes by itself when the seats run out, and it shows you the names of those who have not submitted.

- **Who**: Board managers and editors create them. Board members respond
- **Where**: Boards › Board name › Activities. For a course board, Courses › Courses I teach › Course name › Activities
- **First**: Create a board and add its members ([Boards](boards.md))

## Create an activity

You create activities in a board's “Activities” tab. You do not need to know every setting to begin.

1. In the board's “Activities” tab, press “+”, the “New activity” button, and choose “Start blank”.
2. In the “Form” tab, write a title and your questions.
3. In the “Settings” tab, set the dates and how people submit.
4. Press “Publish”. From then on, members can see it.
5. When responses come in, open the records and read them.

Each activity you create becomes a card in the list. The buttons on the right of the card are what you can do with it.

![The activity list of a board, with the search row folded away](/guide-images/en/1-11-1.webp)

| No. | Name | What it does |
|---|---|---|
| ① | New activity | Starts a blank activity, or one from a template or a file. |
| ② | Pin to top | Keeps it at the top of your list. Other people's lists stay as they are. |
| ③ | Respond | Opens the activity so you can answer it. The person who made it can press this too, to check it. |
| ④ | Edit form | Changes the questions and settings. |
| ⑤ | Records | Shows the responses. A red number counts the ones you have not looked at yet. |
| ⑥ | More | Copy the link, download, duplicate, save as a template, or unpublish. |

Press the funnel button to search by title, show only activities that are open or closed, or sort by “Due soon”.

If you only press “Save”, the activity stays unpublished. No one but you sees it, so take a few days to work on it if you like. “Save” and “Publish” are at the top of the edit screen. If you go back to the list without saving, you are asked once.

> [!NOTE]
> **Publishing does not send a notification**
> Members are not notified when you publish an activity. If you turn on “Required”, it shows in their to-dos as not submitted. When it is urgent, leave a word in the chat too.

## Write questions

You write questions in the activity's “Form” tab. Start with what you really need to know.

![Editing one question in the “Form” tab](/guide-images/en/1-11-2.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Form and Settings | Questions live in “Form”. Dates and rules live in “Settings”. |
| ② | Question | The words your respondents see. |
| ③ | Question type | Sets the shape of the answer, such as multiple choice, a paragraph, or a date. |
| ④ | Advanced | Holds conditional display and the sign-up method. |
| ⑤ | Required | When this is on, the question cannot be left blank. |
| ⑥ | Toolbar | Adds common questions right away. The “+” at the top adds a short answer. |

If you already have a list of options somewhere, copy it and paste it into the first option. Each line becomes an option. To change the order of questions, drag the six dots at the top of a card.

## Choose a question type

Each question in the “Form” tab has a type. There are more than twenty, so start from what you want to receive.

| What you want | Question type | Good to know |
|---|---|---|
| Words and numbers | Short answer, Paragraph, Number | Use one for short answers and another for long writing. |
| A choice | Multiple choice, Dropdown, Checkboxes | Use checkboxes when people may choose several. |
| Dates and times | Date, Multiple dates, Time | You can limit which dates and days of the week can be chosen. |
| How strongly someone feels | Star rating, Scale | You name both ends of a scale. |
| Files and links | File, Link | Up to 20MB for each file. |
| Something made by hand | Signature, Drawing, Location | A location is chosen on a map. |
| Documents | Info document, Response document | An info document is for reading. A response document is a form to fill in and send back. |
| People | User picker, Approval, Circulation | Approval and circulation are covered in [Approvals](approval.md). |
| Money and numbers of people | Bank account, Counter | A counter sets how many requests you will take in all. |
| A conversation | AI chatbot | Talks with students within the instructions and materials you give it. Only teachers who can use AI see it. You can also write what students not using AI do instead. |

### Limit the dates people can choose

For a date question, you set the start, the end, and the allowed days. Turn on “Selectable” to set the hours during which a date can be chosen as well. With “1 day before 09:00 to 0 days after 18:00”, someone can ask for a Friday outing only from 9 AM on Thursday until 6 PM on Friday.

### Attach materials to a document question

Under an “Info document” or a “Response document”, you can attach files and links for reference. Each file can be up to 20MB. If a “Response document” is required, it cannot be submitted with your pre-filled text left just as it was.

### Pick a student

In a “User picker” question, change “Who can be picked” to “Students”, and a few letters of a name are enough. When the field opens, homeroom teachers see their own class first, parents see their children, and students see themselves. For a parent with one child, the field fills in by itself. Type a name to find a student from another class, anywhere in the school. Parent accounts find only their own children, plus the students on the board if the board shows its members to parents.

The student's grade and class are kept with the answer. Place them in the “Output” document and they show there too.

### Calculate amounts and totals

For a table of items, quantities, and unit prices, leave the arithmetic to Altsis.

1. In a “Response document” question, make a table and name the columns in the first row.
2. Turn on “Fill in as a table”. People type straight into the cells, and can paste cells copied from Excel.
3. Turn on “Calculate amounts” and choose the quantity, unit price, and amount columns.
4. In the “Number” question for the total, press “Table total” and choose the column to add up.

“Difference” in a number question subtracts the second item from the first. Use it for the gap between what was requested and what was spent. People cannot edit a calculated field.

### Cells the teacher fills in

Each question also lets you choose “Filled by respondent” or “Filled by admin”. Respondents cannot write in a cell that an admin fills. Use it for what a teacher adds later, such as the outcome of a meeting or the room someone was given. At first, respondents do not see it. Turn on “Visible to respondent” in the question to show that one cell, or “Show admin fields” in “Settings” to show them all.

### Show different questions for different answers

Suppose you want to ask why, but only of those who answered “No” to “Will you come?” In the advanced settings of the question that asks why, turn on “Conditional display”. Choose the earlier question and its value, and only people who match will see your question. You can set several conditions and ask that all of them match, or any one of them. The current date, time, and weekday can be conditions too.

> [!WARNING]
> **Deleting a question after you publish**
> When you delete a question, its column leaves the sheet. Answers you already received are not erased. They stay under “Earlier answers” when an admin opens a response. If you still want to see those answers in a table, keep the question and only turn off “Required”.

## Set the dates and how people submit

The activity's “Settings” tab decides who submits, until when, and how many times. If you set nothing, any member can submit at any time, once.

![Setting the dates and the way to submit in the “Settings” tab](/guide-images/en/1-11-3.webp)

| Setting | At first | If you change it |
|---|---|---|
| Start, Due | None | No one can submit before the start or after the due time. If the start is later than the due time, the activity is not saved. |
| AI use | Not set | Tells students how far they may use AI in this activity. |
| Multiple responses | Not allowed | One person can submit several times. |
| Edit responses | Not allowed | People can edit or delete what they submitted until it is due. |
| Required | Optional | It goes into the to-dos of those who have not submitted. |
| My response | Allowed | When off, people cannot look back at what they submitted. |
| Members | Same as board | You choose just the people who submit this activity. You can choose parents too. |
| Editors | Same as board | You choose who sees every response. |
| Share results | Private | Respondents see other people's responses too. |

When you need an answer from everyone, turn on “Required” and set a due date. If you turn on “Multiple responses” as well, a “Target submissions” cell appears. Enter three, and the list shows a count such as 1/3. After three submissions, no more are taken. When less than a day is left, the time on the card changes to a color that stands out.

### Choose approvers from the whole school

An approval cell usually offers only people who can write on that board. If a class board needs the vice principal's approval, turn on “Choose approvers from the whole school” under “Approval & circulation” in “Settings”. Every teacher and school admin at the school then comes up.

People chosen this way see only the responses sent to them. The board's other activities and posts stay hidden ([Approvals](approval.md)).

### Carry a response into the next activity

A purchase request leads to an expense report, and a field trip leads to a write-up. Link the two activities and no one writes the same thing twice.

1. In the first activity, open “Settings” and choose the “Next activity” under “Submissions”. Only activities on the same board are listed.
2. Name the button. Something like “Write expense report” is easy to recognize.
3. If there is an approval question, choose whether the button is shown “Once approved” or “Once submitted”.
4. Under “Answers to carry”, choose which answer goes into each field of the next activity. Fields with the same name are linked already.

The button does not appear on a response whose first linked answer is empty. Put “Destination” first in a leave and trip request, and “Write trip report” appears only for business trips.

The person who submitted presses that button in “My responses”. If they have already used it, the button opens that response. If they open the next activity first, “Bring in” at the top lets them choose an earlier response. Only their own responses can be brought in.

### Set how far students may use AI

For each activity, set how far students may use AI under “AI use” on the “Settings” tab. Choose Allowed, Partly, or Not allowed. Press your choice again to leave it unset. Students see “AI allowed”, “AI partly allowed”, or “AI not allowed” in the activity list and on the response screen. With Partly, you choose where AI is OK and write where it is not. Allowed and Partly also add a question, “Where and how I used AI”. Turn off “Ask where AI was used” if you do not need it. With Not allowed, Alter and the AI chatbot stay closed while a student works on this activity. It cannot stop AI used outside Altsis.

### Activities that repeat every week

For something that comes around each week, such as a reading log, use “Weekly schedule”. You can turn it on once “Required”, “Multiple responses”, “Start”, and “Due” are all set. A new round opens at the start time on each day you choose, and people submit once before the end time on the day you set. The end can be the same day or up to 14 days later. The target number of submissions fills itself in from the dates and days. In the records, a “Round” column shows which round each response belongs to, and the funnel button filters by round.

### Write the rows yourself

Sometimes it is not students who submit, but a teacher keeping observation notes or a lending log. Turn on “Direct entry mode”. The response screen goes away, and you add one line at a time by pressing “Add row” in the sheet in the records. A row with nothing in it is not counted as a response.

## First come and booking

If the workshop has eight workbenches, take only eight people from the start. You set the sign-up method on a question in the activity's “Form” tab.

1. Press the question that has limited seats and open “Advanced”.
2. Under “Sign-up method”, choose “First come”.
3. Next to “per option, up to”, enter how many people you will take.
4. Press “Publish”.

![A sign-up method that takes up to eight people per option](/guide-images/en/1-11-4.webp)

| Sign-up method | When to use it | How seats are counted |
|---|---|---|
| No limit | Surveys, assignments | They are not counted. Everyone is taken. |
| First come | Clubs, special classes | Takes a set number of people for each option of one question. |
| Booking | Classrooms, equipment | Joins questions such as date, period, and classroom, and takes a set number of requests whose answers are all the same. |
| Set slots | Meeting times, seats | People choose only from slots you made beforehand. |

Respondents see how many seats are left before they choose. A full option is marked “Full” and cannot be pressed. A seat is yours only once you press “Submit”. If someone else fills it while you are writing, you see “Just filled up”, and the answers you wrote stay where they are. Choose another seat and carry on. When a submitted response is deleted or rejected in approval, its seat opens again right away. An activity with an overall limit does not count rejected sign-ups either. The same person cannot sign up for the same seat twice. However, if you allow “Multiple responses” on the “Settings” tab, one person can sign up for several different seats. To take only one sign-up from each person, leave “Multiple responses” at Not allowed.

When fields such as a date and a period are grouped, people have to choose all of them to hold a seat. If they choose only some, they see “Your slot is not complete” with the fields that are left. If they leave all of them empty, they submit without a seat. To make them choose, turn on “Required” for those questions.

### Make meeting times and seats beforehand

Meetings with parents have to fall when the teacher is free. This is what “Set slots” is for. Add a date question and a time question, choose “Set slots” in the advanced settings of one of them, and press “Create slots”. For dates, enter the first and the last. For times, enter the start, the end, and the interval. Six meetings a day for three days gives you eighteen slots at once. Slots that already exist are not made twice.

## Collect money with a bank account

When you collect a bus fare or a field trip fee, show the bank account right in the activity. In the “Form” tab, choose “Bank account” as the question type and enter the bank, account number, name, and amount. If there are several amounts, use “Add option” to write each name and amount side by side.

![Left: what the teacher fills in. Right: the account as a student sees it on a phone](/guide-images/en/1-11-5.webp)

The amount a respondent chooses appears above the account. Turn on “Allow several” to let people choose more than one amount and see the total. “Copy” copies the bank name and account number. On a phone, “Share” sends them straight to a parent.

> [!WARNING]
> **Check the payment in your bank account**
> Altsis does not take the money, and it cannot tell whether anyone has sent it. Check your school's accounting rules first to see which account to use.

## See responses as a document

If an activity needs approval or goes into a paper file, it helps to see each response as a one-page document. With “Output” turned on, the approver reads the request as it would look on paper instead of going through the answers one by one. Each approval adds a name and a date to the approval box.

1. Press “Edit form” on the activity, and turn on “Output” under “Submissions” in “Settings”. You get a document with the approval box, the title, and a table of questions and answers.
2. Open the “Output” tab that appears.
3. Edit the text and tables as you would in a board document. To place an answer, press the question in the list on the right, or type it, as in `{{Title}}`.
4. Press “Document” at the top to see it with sample answers.
5. Press “Save”.

| What you place | What the document shows |
|---|---|
| A question | The answer to that question. A “Response document” with a table goes in with its table. |
| All options | Every option, with the chosen ones checked. |
| Add total | The sum of a column you choose from a table in a “Response document”. |
| In Korean words | Writes an amount in Korean words, as in “이십이만삼천”. |
| Approval | The approval box, at the top of the document. |
| A step under Approval | The name of the person who approved that step. It stays blank until they approve. |
| Date approved | The day the last person approved. |
| School name, Submitted by, Date submitted | Filled in for you. |
| A student question's grade and class | The grade and class of the student who was picked. |
| Grade and class | The student's grade and class at the time of submitting. The document stays the same when the student moves up a grade. |

To place something in the middle of a sentence, type it as below. When you finish typing, it turns into the same placeholder you get from the list. [Mail merge](writing.md) in board documents works the same way.

| What you type | What the document shows |
|---|---|
| `{{Approval.Principal}}` | The person who approved the Principal step |
| `{{Approval.Principal.date}}` | The day the Principal step was approved |
| `{{Student.grade and class}}` | The grade and class of the student who was picked. You can also use name, grade, and class. |
| `{{Items.Amount\|sum\|number:,}}` | The sum of the “Amount” column in the “Items” table |
| `{{Date submitted\|date:YYYY.MM.DD}}` | A date written like 2026.12.30 |

You can make other kinds of documents in this editor too, such as official letters, certificates, and awards. To line up text such as the recipient and the subject, put it in a table and set the border to “None”. Add a logo or a seal as a picture. If you need a document number, add a question that only staff fill in, and place it.

Documents in the built-in templates have a cover with color and a picture. Select all the name cells in the tables and change their background, border, and text color, and the table lines, headings, and approval box take the same color. Clear the border color of the name cells to go back to black lines.

A submitted document leaves out the cells no one answered. For a blank to fill in by hand, keep a cell without a question in it. Empty lines take up the space left on the page. Dates and the approval box follow the language the document is written in.

On a wide screen, people see the document fill in beside the questions as they write. On a phone, they switch between “Write” and “Document”. After they submit, “Document” shows first, and “Answers” shows the answer to each question.

If you add or change the “Output” document later, responses you already received also take the new look. Turn it off in “Settings” if you no longer need it. Once you save, the document is deleted and the tab goes away. The responses stay.

## Respond to an activity

Press “Respond” on an activity card and the form opens. After you publish, press it yourself to see what your students see. Most students answer on a phone, so look at it once on a phone too.

![Filling in a sign-up on a phone](/guide-images/en/1-11-6.webp)

There are two buttons. “Save draft” puts your work away, and “Submit” hands it in. There is always a student who saves a draft and believes it was submitted. The teacher's records show only what was submitted.

Even if you press neither, what you wrote stays in the browser on that device. If the screen closes while you are writing on the bus, open it again and go on. To continue on another device, you need to press “Save draft” first. What is left in the browser is cleared after 7 days.

You can look back at what you submitted from “My responses” on the card. If the activity allows “Edit responses”, you can edit or delete it there. In an activity you submit many times, “Reuse” brings over your last answers so you change only what is different.

### Load a response you wrote before

You can bring your own response from another activity into the one you are writing. On the writing screen, press “Load”.

1. Search this board or everywhere by title and content, and choose a response.
2. Check what will go into which field. Fields you already filled are marked “Replaces”. To fill only the empty ones, turn off “Also replace filled fields”.
3. Press “Apply”.

Only fields whose name and type both match are filled. Approval lines and circulation, fields that choose people, signatures and drawings, files, and AI chats are not carried over.

To move a response to another academy, use “Export” in the same window to download a response file. At the new place, open “Load” and press “From file” to upload it.

## Quizzes and automatic grading

Altsis grades questions with a fixed answer right away. Turn on “Quiz mode” in the activity's “Settings” tab.

1. In the “Settings” tab, turn on “Quiz mode”.
2. Go back to the “Form” tab and press a question.
3. Under “Quiz settings” below the options, enter the points and the answer. If the points are empty, choosing an answer fills in 1.
4. Choose when to “Show score” and “Show answers”.
5. Press “Publish”. If a question is missing its answer or its points, you are told which one.

Multiple choice, dropdown, checkbox, and number questions are checked against the answer and graded at once. For short answers and paragraphs, you choose one of two ways.

| Grading written answers | How to use it | When to use it |
|---|---|---|
| By answer key | Write down several answers that count as correct. Spacing and capital letters do not matter. | Questions that ask for a word or a name |
| By hand | Enter the score in the “Document” view of the records and press “Save”. | Questions that ask for an explanation |

If you have questions to grade by hand, set “Show score” to “After grading”. With “On submit”, students would first see a score that is not finished. For “Show score”, you choose from “On submit”, “After grading”, “After due”, and “Never”. For “Show answers”, you choose from “On submit”, “After due”, and “Never”.

If you correct an answer later, responses already submitted are graded again.

## Give an exam

The exam setting appears under “Quiz mode” in the activity's “Settings” tab once you turn quiz mode on. Turn on “Exam” and the response screen changes. Questions open only when a student presses “Start”, the menu disappears, and they can submit only once.

![Left: a phone during an exam. Right: the submissions window a teacher sees](/guide-images/en/1-11-7.webp)

| Setting | At first | What it does |
|---|---|---|
| Time limit | 40 min | Counts from the moment “Start” is pressed. When time is up, the answers so far are submitted by themselves. Leave it blank for no limit. |
| Shuffle | Off | Changes the order of questions or options for each person. |
| One question at a time | On | Shows one question on each screen. Press a number to move between them. |
| Log leaving the screen | On | Records when a student went to another tab or app, and for how long. |
| Block copying | On | Blocks copying and pasting. |
| Turn off Alter | On | Keeps Alter from that student on every device while they take the exam. |

Answers are saved as they are written. If a phone dies, the student opens the exam on another device and goes on. The clock keeps running in the meantime. For a student who needs it, press “+10 min” in “Submissions” to give more time. You also see there when a student left the screen.

An exam cannot use sign-up methods, or approval, circulation, counter, and AI chatbot questions.

> [!WARNING]
> **A record is a clue, not proof**
> Leaving the screen does not always mean cheating. The phone may have rung. And looking something up on another device can be neither blocked nor detected. This does not take the place of an exam you sit through together in a classroom.

## Read the responses

Press “Records” on an activity card to see the responses. At the top, you change how you look at them.

![Sign-ups by group in the “Summary” view](/guide-images/en/1-11-8.webp)

| View | What it looks like | When to use it |
|---|---|---|
| Sheet | A table with one line for each person | Making a list, or comparing people |
| Document | One page for each person's response | Reading and grading reflection papers |
| Summary | A bar or pie chart for each question | Seeing group sizes and survey results |

You also get an “Approval” view if there is an approval cell, a “Timetable” view if there are questions with dates and choices, and an “AI chat” view if there is an AI chatbot. Look at classroom bookings as a timetable, and the free periods stand out. If the school has set how long AI chats are kept, old chatbot chats are deleted, but the responses students submitted stay.

Use the funnel button to find a name or an answer and to keep only the columns you need.

### Edit in the sheet

On a computer, a board manager can edit the cells of the sheet directly, as in Excel. You can select several cells to copy and paste, drag to fill, and paste what you copied from Excel. It is handy for filling the cells that an admin writes. Changed cells are saved by themselves a moment later, and Ctrl+Z undoes them.

| What you see | What it means |
|---|---|
| Saved | Every changed cell is saved. |
| Check | The number of cells not saved because the value does not fit, such as letters in a number cell. |
| Conflicts | The number of cells put back to another person's value because that person edited them first. |

Respondent, approval, signature, and file cells cannot be edited in the sheet. See them in the “Response” panel that opens beside it. On a phone, you see a plain table instead of the sheet.

### Add approved responses to student records

When a response such as a volunteer work form is fully approved, you do not have to copy it into the student's record by hand.

1. Open “Records” on the activity, press “Document”, and press “Add to record” above the response.
2. Choose the record item. Under each column name, choose the question that goes into it. Questions with the same name are already chosen.
3. For several students, press “All” and clear the check next to any response you do not want to add.
4. Edit the text in the table and press “Add”.

Your choices stay in that browser, so next time you can add right away. A response you have already added shows “Added” and does not go in again. If the response is edited later, the record does not change with it, so edit the record itself.

The button appears only for teachers and school admins who can edit a record that grows line by line. If the activity has an approval cell, it appears after every approval is done. File cells are not added.

### Accept responses from people without an account

You can also take responses from people who have no Altsis account, as when families sign up for an open house. People with the link answer without signing in, and get a receipt when they submit.

1. On the edit screen of a published activity, or under “More” on its card, press “Accept without an account”.
2. Press “Create link”, then “Copy” to take the address.
3. Check the time limit, how long responses are kept, and the purpose. Responses are kept for 6 months after closing unless you change it, and for 36 months at most.

People who answer always see a consent box with the purpose, the information collected, and the day it is deleted. You cannot remove this box, and no one can submit without agreeing. After that day the responses are deleted by themselves. Download anything you need to keep before then.

Only the person who submitted knows the address of the receipt. There they can read it again, print it, or withdraw it. If the activity lets people edit their response, they can also edit it until it closes. Withdrawing deletes the response and frees the seat. If you made an “Output” document, it appears in place of the receipt.

| Good to know | What happens |
|---|---|
| File, signature, approval, and AI chatbot questions | They are not shown to outsiders. If one is required, you cannot create the link. |
| Quiz, assessment, direct entry, and booking activities | You cannot create a link. |
| Names in “Records” | Receipt numbers (#1, #2) appear. Ask for a name in a question if you need it. |
| Turning the link off and on again | The address changes. Receipts people already have still open. |
| Unpublishing the activity or deleting it | People can no longer see their answers at the receipt address, but they can still withdraw. Responses that are not withdrawn stay until their deletion date. |

The button appears for teachers who can edit the activity once the school has turned this on. It starts off ([School management](../admin-guide/school-management.md#turn-school-features-on-and-off)).

## Remind those who have not submitted

For every activity, you can see who has submitted and who has not. Press “Edit form” on the activity card, then the “Submissions” button at the top. The two groups are listed apart. Press “Remind 5 who have not submitted” at the bottom, and only they get a notification. Students who have only saved a draft are among them. If your school has turned this notification off, you cannot send it.

## Download and upload responses

Open “Records” on the activity and press “Download CSV” under “⋮” to get a file that opens in Excel. It holds only the people you have searched for and the columns you have left on. For a list to put up in the bus, keep only the name and the group before you download. There is no reason to post phone numbers as well. If you need paper, press the print button.

“Upload CSV” in the same menu turns each line of a table into a response. The names in the first row have to match the names of your questions. Before it uploads, it asks how many responses to import and tells you if there are IDs it could not find. Those lines go in with no respondent. An upload adds new responses and does not change the old ones, so do not upload the same file twice.

You do not need to download scores collected on a course board. Bring them straight into the course's “Evaluation” tab ([Evaluation](evaluation.md)).

## Assess with a rubric

For work with no single right answer, such as a reading report, turn on “Assessment mode” in the activity's “Settings” tab instead of quiz mode. You cannot turn on both.

1. In the “Settings” tab, turn on “Assessment mode” and press “+ Add rubric”. You can start from “Excellent / Satisfactory / Needs improvement” or “Pass / Fail”.
2. In a question's “Advanced”, choose the method and points under “Grading”.
3. When students submit, choose a level and write a comment in the “Document” view of the records.
4. Press “Confirm”.

![Grading one report in the “Document” view](/guide-images/en/1-11-9.webp)

A rubric is a table of grading criteria. For each level, you write a name, a description, and a score. Instead of a rubric you can choose “Manual score”, where you enter only a number, or “Self-declared”, which gives the points for submitting. If you link several rubrics to one question, their scores add up. Download a rubric you made with “Export”, and use it again in another activity with “Import”.

The total changes as you choose levels or enter points. “Save grading” and “Confirm” are different. Saving keeps a draft that only teachers see. Students see the score and comments only after you confirm. If a student edits the work and submits again, the confirmation is undone. Read it again and confirm. If you confirmed by mistake, press “Cancel confirmation”, and the result is hidden from the student again.

If you put an AI chatbot in an activity in assessment mode, students can press “Feedback” to get comments on the answer they are writing. It only comments, based on the rubric, and shows no level or score. The teacher decides the score.

Responses you have not confirmed stay in your to-dos as “To grade”. You can also ask Alter to draft comments for many reports ([Alter skills](alter-skills.md)).

## Hand out worksheets

The templates include one-page worksheets designed like a textbook. There are Korean-language worksheets for Korean, English, math, social studies, and science at elementary, middle, and high school, worksheets in English, and blank ones with only the frame.

1. Under “New activity”, press “Template” and choose “Worksheets”.
2. Press “Apply”, then change the text, tables, and pictures to suit your lesson.
3. To collect answers on screen, publish it. Students press an underlined blank or a table cell to write, press a box to check it, and submit.
4. To hand it out on paper, print it from “Document” in the “Output” tab. It fits one A4 page and stays readable in black and white.

For drawing questions, students draw on paper, take a photo, and put it in the cell. On a phone, students slide the worksheet sideways as they write, so a computer or tablet is better when there is a lot to fill in.

## Collect consent forms

The Korean “Consent board” template (동의서 보드) brings in the consent forms schools collect at the start of a term. If you need only one, search for it by name in the activity templates. The English templates include “AI Tools Permission”, “Media and Technology Agreement”, and “Field Trip Permission”.

| Consent form | What the school fills in first |
| :--- | :--- |
| Personal information | Insurer that receives the information, retention period |
| Generative AI use | Service name, age requirement, company and country that receive the information |
| Photos and videos | Retention period; delete places you do not use |
| Online learning services | Service names and the information shared |
| Student work | Delete places you do not use |
| Health information and emergency care | Retention period |
| Device loan | Cost rules for damage and loss |
| Counseling and psychological tests | Retention period |
| Research participation | Study name, researcher, and what students do |

1. Fill in the parts in parentheses.
2. If the AI service keeps data in your own country, delete the guide and question about transfer abroad, and delete that part in “Output” as well.
3. Publish it. Students and families answer each item and sign.

Each submitted consent can be printed or kept as a one-page document.

> In Korea, learning support software may need review by the school committee before class use. The templates are samples. Check them with the person in charge of privacy at your school and with your local rules before you use them.

## Duplicates and templates

A good form is worth using again. Under “⋮” on the activity card, there are three ways to do it.

| Button | When to use it | What is left out |
|---|---|---|
| Duplicate | To make another one on the same board | Responses |
| Save as template | To use it on another board or next year | Responses, dates, people, attached files, account numbers |
| Download | To move it to another academy | Responses, people, account numbers |

Activities made from a duplicate or a template start unpublished. Set the dates again and read the questions through once before you publish.

Upload a downloaded file with “Import file (JSON)” under “New activity” on another board. The dates come along with it, so check them. An uploaded activity starts unpublished too.

When you save a template, you also choose who to share it with: “Only me”, “Academy”, or “All”. The teacher next door may be building the same thing from the beginning.

## Common questions

### Members cannot see my activity.

It may still be unpublished. Check that you pressed “Publish” in “Edit form”. If you chose the “Members” yourself, check that the person is among them.

### Someone found a mistake after submitting.

If you allow “Edit responses”, students can fix it themselves until it is due. If you did not, a board manager can edit it in the records, or delete the response so the student can submit again.

### A student submitted an exam by mistake.

If a board manager deletes that response in the records, the student can take the exam again from the beginning. The answers are deleted with it, so download them first.

### “Submissions” says “No one is set to respond”.

This happens when every member of the board is an editor, or when a board made from a template has only a group such as “All students”. Choose who should submit under “Members” in the activity's settings, and they are counted.

### I want to delete an activity I no longer need.

“Delete” appears only after you press “Unpublish”. The responses and records are deleted with it, and this cannot be undone. If you only want to hide it, leave it unpublished.

### It says I cannot edit my response.

Even when “Edit responses” is allowed, you cannot edit or delete a response once it is past due or its approval has started. Ask a board manager.

## See also

- [Approvals](approval.md): Activities with approval and circulation
- [Evaluation](evaluation.md): Move activity scores into course evaluations
- [Alter skills](alter-skills.md): Drafts for activities and grading
- Lessons: [Run surveys and sign-ups](../learn/share.md#signup), [Sign up on a phone](../learn/share.md#apply), [Make and take an exam](../learn/share.md#exam)
