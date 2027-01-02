<!-- guide-source-ko: sha256-d98034077993efee -->
# Approval lines and circulation

Add an approval question to a board activity, and absence notes and field trip requests are approved in the order you set. This document covers who approves and who only reads, and how to build and change an approval line. To submit documents and approve them, see [Approvals](../user-guide/approval.md).

- **Who**: School admins, and board managers who look after an approval board. Editors can make the activities too
- **Where**: Boards › Activities › Start blank › Question type “Approval”
- **First**: Turn on “Approval · Circulation” and “Approval result” notifications for the school and the board ([School management](school-management.md#school-notifications))

## Decide who approves and who only reads

Before you make an approval activity on a board, look again at the signature boxes on your paper form. Some people give permission. Some only need to know. And some are there out of habit.

![The five boxes on a field trip request, sorted again](/guide-images/en/2-13-1.webp)

Ask two questions about each box, and they sort themselves. If this person says no, does it stop? Then it is an **approval**. It does not stop, but they need to know? Then it is **circulation**. If neither is true, leave the person out.

Two or three steps are plenty. On a board, a document goes to the next person only after the one before has approved it. Think of each extra step as one more day.

Write down your school's documents on one page, like this.

| Document | Approval | Circulation | Document number |
|---|---|---|---|
| Absence note | Homeroom teacher | None | No |
| Field trip request | Homeroom teacher, vice principal | School nurse | Yes |
| Purchase request | Department head, office | Curriculum team | Yes |
| Business trip request | Vice principal | Teachers swapping classes | No |

This table is the blueprint for your activities. Do not open the screen until the table is finished.

## Choose the approval board and its editors

Approval activities live on a board. If you put documents from students and documents between staff on the same board, people will see things they should not. When different people submit, use different boards.

![Who does what in an approval activity](/guide-images/en/2-13-2.webp)

You can choose approvers from the board's editors and board managers. A homeroom teacher or a vice principal has to be an editor before their name shows up. But an editor sees every document, not only the ones sent to them. A homeroom teacher will also see requests from the class next door.

For sensitive documents such as medical notes or counseling, open **Settings › Members & editors** in the activity, change “Editors” to “Custom”, and choose only the people who must see them. The list of possible approvers narrows to the same people. For circulation, you can choose any member of the board.

You do not have to add someone who approves for many class boards, such as a vice principal, to every board. Turn on “Choose approvers from the whole school” in the activity's “Settings”, and all teachers and school admins of the school can be chosen. An approver who is not on the board sees only the documents sent to them and cannot open the board ([Activities](../user-guide/forms.md#choose-approvers-from-the-whole-school)).

## Build approval steps in an approval question

Turn one row of your table into one activity. In **Boards › Activities › Start blank**, write the title and the questions first, such as the dates and the reason ([Activities](../user-guide/forms.md)). Then add one approval question at the bottom.

![An “Approval” question with two steps](/guide-images/en/2-13-3.webp)

| No. | Name | What it does |
|---|---|---|
| ① | Question type | Choose “Approval”. |
| ② | Step name | Change “Approval step 1” to something like “Homeroom check”. This name shows in notifications and to-dos. |
| ③ | Chosen at submission, or Fixed | Decide whether the submitter or the form chooses the approver. |
| ④ | Chosen person | With “Fixed”, always find and add someone. If it is empty, you cannot publish the activity. |
| ⑤ | Add approval step | Adds one more step below. |
| ⑥ | Required | Turn it on so that nobody can submit without an approver. |

There is no button to change the order of the steps. Stack them in the order of approval from the start.

### The difference between “Chosen at submission” and “Fixed”

Students in Haram Kim's class submit to Haram Kim, and students in Eunho Lee's class submit to Eunho Lee. The homeroom teacher differs from student to student. The vice principal is the same person no matter who submits. That is the difference between “Chosen at submission” and “Fixed”.

| Setting | Who decides | When to use it |
|---|---|---|
| Chosen at submission, left empty | The submitter chooses. | Homeroom teacher, course teacher |
| Chosen at submission, with a person filled in | It is filled in ahead, and the submitter can change or clear it. | A department head who is almost always the same |
| Fixed | The form decides. Neither the submitter nor an earlier approver can remove them. | Vice principal, office |

If someone submits with a “Chosen at submission” step left empty, that step is skipped. If a person must see it, make the step “Fixed”. What happens to an empty line also depends on “Required”.

| Approval question | If every “Chosen at submission” step is left empty |
|---|---|
| “Required” on, no “Fixed” step | It says “Select at least one approver.” and does not submit. |
| “Required” on, with a “Fixed” step | It submits. Approval starts with the fixed person. |
| “Required” off, no “Fixed” step | It becomes “Fully approved” without passing anyone. |

> [!WARNING]
> **Always turn on “Required”**
> If “Required” is off in the approval question and every step is empty, the document becomes “Fully approved” at once, with nobody having seen it. After you make the activity, submit one as a test and check who it goes to.

## Make approval line groups

If different people approve depending on the amount, as with purchases, make approval line groups in the activity. The submitter only has to choose a name under “Load group”.

![Where you keep approval lines as groups, in the “Settings” tab of an activity](/guide-images/en/2-13-4.webp)

1. In the activity's “Settings” tab, find “Approval & circulation”. It shows only in activities with an approval or circulation question.
2. Press “+ Add group” and write the group's name. Let the name say when to use it.
3. Choose the type: “Approvers”, “Circulation”, or “Approval & circulation” for both.
4. Add a name and a person to each step. Drag the six dots to change the order.
5. Save the activity.

Groups belong to one activity. There is no list of approval lines shared by the whole school. One activity can hold up to 20 groups, and one group up to 50 people, but with more than three or four groups, people get confused about which to choose.

> [!WARNING]
> **Make a step “Fixed” if the person must not be skipped**
> Loading a group replaces only the “Chosen at submission” steps. The people you set as “Fixed” always stay where they are, and if they are in the group too, they approve only once. The submitter can change or clear the people who came in with the group.

## Add a circulation question

Someone like the school nurse does not hold a document back, but does need to know. Put them in circulation. If you make them an approval step, everything stops on every day the nurse's office is empty.

Add one more question to the activity and choose “Circulation” as its type. It also has “Chosen at submission” and “Fixed”. If it is always the same people, add them as “Fixed”. If it changes each time, use “Chosen at submission”. You can add several people.

Readers see the document **from the moment it is submitted**, not after the approval ends. They get a notification then, and one more with the result at the end. So what they are reading may not be allowed yet. Tell readers to look for “Fully approved”.

## Add a document number to approval documents

Approvals on a board do not number documents by themselves. If you will need to find a document for an audit, add one question that only admins fill in.

![A question for the document number. The submitter can only see it](/guide-images/en/2-13-5.webp)

1. Add a “Short answer” question and name it “Document number”.
2. Below it, change “Filled by respondent” to “Filled by admin”.
3. Turn on “Visible to respondent”. Without it, submitters cannot see their own number.
4. When the approval is finished, find the document in the “Sheet” under “Records” and write the number.

Only board managers can write in this question. Approvers cannot. Choose one person to look after the numbers, and agree on a pattern that shows the year, the kind, and the order, like “2026-TRIP-014”. If you need certificates that number themselves, use issued documents instead of a board ([Print forms, document numbers, and signatures](print-forms.md)).

## When an approver changes or is away

When a new vice principal arrives, change the name you fixed in every activity: absence notes, field trips, business trips. Documents already submitted stay as they are.

![An edited form applies only to documents submitted after the change](/guide-images/en/2-13-6.webp)

A document carries the approval line it had when it was submitted. So first clear the approvals still waiting before the person leaves. Edit the forms after that.

| On a day like this | What to do |
|---|---|
| Someone is away for a few days | For urgent documents, let people know the day of return. If it will be long, change “Fixed” in the form to a person who stands in. |
| A leaving date is set | First clear that person's “Awaiting me”, then change the name in the forms. |
| A document is stuck with someone who left | At the first step, submit it again. From the second step on, the earlier approver cancels their approval and edits the next approval line. |
| That person was “Fixed” | Not even an earlier approver can remove them. Have it submitted again, and a board manager deletes the stuck document. |

### Approving for someone else

You cannot approve for someone else. Not even a school admin can take another person's turn. That is why you can trust the record of who approved.

> [!WARNING]
> **Do not delete an approval question**
> If you delete an approval question and make a new one to rebuild the line, documents you already received do not carry over to the new question. Approvals on their way stop where they are. Change only the steps and people inside the question you have. For a big change, duplicate the activity and open the copy, then close the old activity with a due date.

## Save an approval activity as a template or duplicate it

A good request form is used year after year. Press “Save as template” under “More” in the activity, and the questions and step names stay. The people are left out.

So when you make a new activity from the template, fill in the people for the “Fixed” steps first. While they are empty, nobody can submit. To make another similar one on the same board, “Duplicate” is better. This time the people come along too.

Keep one activity for each kind of document. If you gather every sort of paper in a single request form, the questions grow long, and later it is hard to pick out only the absence notes to print.

## Board approvals, issue request approvals, and syllabus approvals

Three jobs in Altsis are called approval. They do not connect with one another, so decide at the start what goes where.

| Job | Where you set it up | What you end up with |
|---|---|---|
| Board approval | The approval question in an activity | The request and its approval record |
| Issue request approval | The issuing settings of a print form ([Print forms, document numbers, and signatures](print-forms.md#issue-directly-or-request-and-approve)) | A certificate with a number and a signature |
| Syllabus approval | Nothing to set up. The course teachers do it ([Open a course](../user-guide/courses.md)) | A course students can enroll in |

If a student asks for a certificate of enrollment, issue it. If a student asks to go somewhere outside school, use a board. The easy test is whether a sheet of paper has to come out at the end.

## Common questions

### I am looking for an approver, but the name does not show up.

That person is not an editor of the board. If you set “Editors” in the activity to “Custom”, add them to that list too. To choose someone without adding them to the board, turn on “Choose approvers from the whole school” in the activity's “Settings”.

### It says “no fixed approver is set.”

A “Fixed” step has nobody in it. This often happens with activities made from a template. Edit the activity and add a person to that step.

### Can two people approve at the same time?

No. It is always one person at a time, in order. If the order does not matter, put the one who answers faster first.

### Can I add two approval questions?

You can, but we do not recommend it. You end up with two approval lines, and it is hard to read how far each has gone. Stack the steps in one question.

### Can I use it together with an exam or a sign-up with limited seats?

You cannot add approval or circulation questions to an exam activity. A sign-up that shares out seats goes by the order of arrival, so if you need permission too, make a separate activity.

## See also

- [Approvals](../user-guide/approval.md): submitting and approving documents
- [Activities](../user-guide/forms.md): questions and activity settings
- [Print forms, document numbers, and signatures](print-forms.md): approval for certificates with a number and a signature
- Lessons: [Approve documents online](../learn/share.md#approval)
