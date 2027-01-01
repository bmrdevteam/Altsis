<!-- guide-source-ko: sha256-cbb074dac23a052d -->
# Work with Alter

Turn on AI, teach it your school's standards, and get drafts.

## Turn on Alter <!-- aion -->

Turn on AI for the school and decide who can use it. You do not need to do it again each season.

- **Who**: Admin
- **Where**: Manage › School › AI
- **Training**: 28

1. Turn on the AI switch <!-- ais-0 on -->
2. Let teachers use it <!-- ais-1 tc -->
3. Choose the “Evaluation” skill <!-- ais-2 sk -->
4. Check the guidelines to follow for evaluations <!-- ais-3 lb -->
5. Evaluation drafts now follow your school's guidelines <!-- ais-4 -->

**Done when**: Teachers see a star icon at the top of their screen.

**Good to know**

- AI has to be on in the academy's plan. You can also use your school's own OpenAI or Claude key.
- You can set how much one person can use in a day.
- Student mode is a separate switch. Students can ask only about their own schedule and how to use Altsis. Chatbots inside activities have their own switch, “Activity chatbot for students”.

See also: [Turning on AI and limits](../features/ctrl.md#aiadmin), [School management](../admin-guide/school-management.md)

## Teach it your standards <!-- library -->

Add your school's writing standards and materials, and drafts will sound like your school.

- **Who**: Admin
- **Where**: Alter › Conversations › Library
- **Training**: 29

1. Open “Library” from the list of conversations in Alter
2. Create a guideline and write your standards briefly
3. Upload files such as curriculum documents as references
4. Check the skills that should use them
5. Get a draft and refine the guideline

<!-- screen ais-4: Connecting the school's guidelines to a skill -->

**Done when**: The card you see after choosing a skill names your guideline under “Guidelines”.

**Good to know**

- Only admins write guidelines. Teachers can upload references too.
- Upload PDF, Word, Hangul, Excel, and PowerPoint files up to 10MB.
- For example: “Write comments in two sentences. Start with what the student did well.”

See also: [Library](../features/ctrl.md#library), [School management](../admin-guide/school-management.md)

## Get a draft notice <!-- draft -->

Alter reads the board and writes the notice for you.

- **Who**: Teacher
- **Where**: Boards › Docs › Alter
- **Training**: 30

1. Write what you want <!-- alter-0 ask -->
2. Send it, and Alter reads the board and starts writing <!-- alter-1 -->
3. Wait while Alter writes <!-- alter-2 -->
4. Read it and press “Apply” <!-- alter-3 put -->
5. It is in your document. Edit it and save <!-- alter-4 -->

**Done when**: The draft is in the document. If you do not like it, undo it in the editor.

**Good to know**

- If you ask with “Document” chosen under “Skills”, a card lets you choose the type and the sources to read. Send your message and Alter starts at once with the settings on the card.
- Nothing changes until you press “Apply”.
- If it is not quite right, keep talking, for example “Make it shorter”.

See also: [Alter chats and drafts](../features/ctrl.md#alter), [Chat guide](../user-guide/chat.md)

## Get draft evaluation comments <!-- evaldraft -->

Alter uses activity responses and your school's guidelines to draft a comment for each student.

- **Who**: Teacher
- **Where**: Courses › Evaluation › Alter
- **Training**: 30

1. Write who and what the comments are for <!-- aev-0 ask -->
2. Send it <!-- aev-1 snd -->
3. Read the draft for each student <!-- aev-3 put via:aev-2 -->
4. The empty cells are filled <!-- aev-4 -->
5. Check each row and press “Save” <!-- aev-5 s4 -->

**Done when**: “Save” is red on the rows with drafts. They stay only after you save.

**Good to know**

- Under “Students” on the card, “Empty fields only” is on, so cells you already wrote are left alone. Turn it off only to rewrite them.
- For fixed values such as scores, a CSV file is more exact.
- The teacher is responsible for an evaluation. Think of the student and edit every draft.

See also: [Alter chats and drafts](../features/ctrl.md#alter), [Evaluation guide](../user-guide/evaluation.md)

## Add events by asking <!-- agent -->

Say what you need. Alter makes a card, and one press gets it done.

- **Who**: Teacher
- **Where**: Alter
- **Training**: 30

1. Write “Add a parent meeting on Thursday at 9” <!-- aag-0 ask -->
2. Send it <!-- aag-1 snd -->
3. Check the card and press “Add” <!-- aag-3 put via:aag-2 -->
4. The event is added <!-- aag-4 -->
5. It is in your calendar too <!-- aag-5 -->

**Done when**: The card is replaced by a line saying the event was added.

**Good to know**

- Alter always shows a card before it saves or sends anything. The button changes with the task, such as “Add”, “Save”, or “Run”.
- Ask for repeating events, reminders, and publishing posts in the same way.

See also: [Agent](../features/ctrl.md#agent), [Alter memory, events, and reminders](../user-guide/alter-memory.md)

## Make your own skill <!-- skill -->

Write down the steps of something you do often and call it up at once.

- **Who**: Teacher
- **Where**: Settings › Alter › Skills
- **Training**: 29

1. Open “Settings › Alter › Skills”
2. Enter a name, for example Weekly summary
3. Write the steps in order, for example this week's to-dos, school events, sorted by date
4. Choose the data to read and save
5. Pick it from “Skills” in Alter and say “For this week”

**Done when**: The answer starts with your skill's name.

**Good to know**

- You can share it with teachers at your school. Admins can make it an official school skill.
- Skills only read. They do not save or submit.

See also: [Agent](../features/ctrl.md#agent), [Alter skills](../user-guide/alter-skills.md)

## Find things by asking <!-- search -->

Ask about the courses, evaluations, and records you can access, and see tables and charts.

- **Who**: Teacher
- **Where**: Alter › Agent
- **Training**: 30

1. Choose “Agent” in the message box
2. Write, for example, “Show a table of grade 10 students with no reading record this season”
3. Alter looks up the data and answers
4. If there is a table, press “Download as Excel” to keep it

**Done when**: The answer shows a table with “Download as Excel”.

**Good to know**

- Anything you cannot see does not show up.
- Name the season, grade, or course for a more exact answer.
- “Chatbot” reads the screen you are on and looks up simple things such as today's events or approvals waiting for you. “Find who has not submitted and write a text to send” works right away too. If the work takes several steps, it asks whether to continue with the agent.

See also: [Search](../features/ctrl.md#search), [Chat guide](../user-guide/chat.md)
