/**
 * Default board activities for English-speaking schools (locale "en").
 * Chosen from what US K-12 schools collect every year: absence notes, permission slips, health forms, media release, facility use, referrals.
 * No school names, laws or deadlines that change by state are written here.
 */
import { ONCE, PRIVATE, REPEATED, REPLY, REQUIRED, approval, choice, field, guide, when } from "./fields.js";

const EN = { locale: "en" };
const SIGNED = [field("text", "Parent or guardian name", REQUIRED), field("signature", "Parent or guardian signature", REQUIRED)];

export const ENGLISH_ACTIVITIES = Object.freeze({
  "activity-en-absence.json": {
    ...EN,
    title: "Absence Note",
    description: "Families report an absence, late arrival or early dismissal.",
    category: "request",
    settings: REPEATED,
    fields: [
      field("text", "Student name and grade", REQUIRED),
      choice("radio", "Type", ["Absence", "Late arrival", "Early dismissal"], REQUIRED),
      field("multiDate", "Date", REQUIRED),
      field("time", "Time", { ...REQUIRED, ...when("Type", "Late arrival", "Early dismissal") }),
      field("text", "Who will pick up the student", { ...REQUIRED, ...when("Type", "Early dismissal") }),
      choice("select", "Reason", ["Illness", "Medical appointment", "Family emergency", "Religious observance", "School activity", "Other"], REQUIRED),
      field("textarea", "Details"),
      field("file", "Doctor's note or document"),
      ...SIGNED,
      choice("select", "Attendance code", ["Excused", "Unexcused", "More information needed"], REPLY),
    ],
  },
  "activity-en-field-trip.json": {
    ...EN,
    title: "Field Trip Permission",
    description: "Permission, health notes and emergency contact for one trip.",
    category: "survey",
    settings: ONCE,
    fields: [
      guide("- **Destination**: \n- **Date and time**: \n- **Transportation**: \n- **Cost**: \n- **What to bring**: ", "Trip details"),
      field("text", "Student name and grade", REQUIRED),
      choice("radio", "Permission", ["My student may attend", "My student will not attend"], REQUIRED),
      field("text", "Emergency contact name and phone", { ...REQUIRED, ...when("Permission", "My student may attend") }),
      field("textarea", "Allergies, medication or health needs", when("Permission", "My student may attend")),
      field("checkbox", "Staff may get emergency medical care if I cannot be reached", { ...REQUIRED, ...when("Permission", "My student may attend") }),
      choice("radio", "Can you chaperone", ["Yes", "No"], when("Permission", "My student may attend")),
      ...SIGNED,
    ],
  },
  "activity-en-health.json": {
    ...EN,
    title: "Health and Emergency Information",
    description: "Contacts, allergies and care instructions, updated once a year.",
    category: "survey",
    settings: ONCE,
    fields: [
      field("text", "Student name and grade", REQUIRED),
      field("text", "First contact (name, relationship, phone)", REQUIRED),
      field("text", "Second contact (name, relationship, phone)", REQUIRED),
      field("textarea", "People allowed to pick up the student", REQUIRED),
      choice("radio", "Any health condition or allergy", ["No", "Yes"], REQUIRED),
      field("textarea", "Condition, signs to watch for and what to do", { ...REQUIRED, ...when("Any health condition or allergy", "Yes") }),
      field("textarea", "Medication taken at school"),
      field("text", "Doctor and phone"),
      ...SIGNED,
    ],
  },
  "activity-en-media-technology.json": {
    ...EN,
    title: "Media and Technology Agreement",
    description: "Photo release and device rules, each with its own choice.",
    category: "survey",
    settings: ONCE,
    fields: [
      field("text", "Student name and grade", REQUIRED),
      choice("radio", "Photos and videos on school channels", ["I give permission", "I do not give permission"], REQUIRED),
      guide("- Use school devices for learning.\n- Keep passwords private.\n- Treat people online with respect.\n- Report damage or anything that feels unsafe.", "Device rules"),
      field("checkbox", "We have read the device rules together", REQUIRED),
      field("signature", "Student signature", REQUIRED),
      ...SIGNED,
    ],
  },
  "activity-en-facility.json": {
    ...EN,
    title: "Work Order Request",
    description: "Report a repair with a photo and follow its status.",
    category: "request",
    settings: { ...REPEATED, shareResponses: true, showOwnerFields: true },
    fields: [
      field("text", "Building and room", REQUIRED),
      choice("select", "Problem", ["Electrical or lighting", "Plumbing", "Heating or cooling", "Doors or windows", "Furniture", "Technology", "Other"], REQUIRED),
      field("textarea", "What is happening", REQUIRED),
      field("file", "Photo"),
      choice("radio", "Urgency", ["Safety risk", "Affects class", "Can wait"], REQUIRED),
      choice("select", "Status", ["Received", "In progress", "Done", "Cannot repair"], REPLY),
      field("textarea", "Notes from facilities", REPLY),
    ],
  },
  "activity-en-support-referral.json": {
    ...EN,
    title: "Student Support Referral",
    description: "Staff share what they see and what they tried so the team can help early.",
    category: "request",
    settings: REPEATED,
    fields: [
      field("text", "Student name and grade", REQUIRED),
      choice("multiSelect", "Area of concern", ["Academics", "Attendance", "Behavior", "Social or emotional", "Health", "Other"], REQUIRED),
      field("textarea", "What you have seen, with dates", REQUIRED),
      field("textarea", "Student strengths"),
      field("textarea", "What you have tried and what happened", REQUIRED),
      choice("radio", "Family contacted", ["Yes", "Not yet"], REQUIRED),
      approval("Review", "Support team lead"),
      choice("select", "Status", ["Received", "Plan in place", "Closed"], REPLY),
      field("textarea", "Next steps", REPLY),
      field("textarea", "Team notes", PRIVATE),
    ],
  },
});
