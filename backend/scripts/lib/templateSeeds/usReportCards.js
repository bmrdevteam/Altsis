/**
 * Two English packs: "U.S. Elementary Report Card" (standards-based, no letter grades) and "U.S. Middle School Report Card" (letter grades by quarter).
 * Districts have no shared form. Both keep what public district report cards have in common: performance levels, work habits, attendance by period and comments.
 * No state, district or legal wording.
 */
import { archivePath, createBlocks, data, evaluationPath, head, notEmpty } from "./blocks.js";
import { NAVY, factLine, signLines, usHeader } from "./usParts.js";
import { evaluation, input, number, record, select } from "./recordFields.js";

export const US_ELEMENTARY_PACK_TITLE = "U.S. Elementary Report Card";
export const US_ELEMENTARY_PACK_DESCRIPTION = "Standards-based report card by trimester with work habits, attendance and comments";
export const US_ELEMENTARY_TERMS = Object.freeze(["Trimester 1", "Trimester 2", "Trimester 3"]);
export const US_MIDDLE_PACK_TITLE = "U.S. Middle School Report Card";
export const US_MIDDLE_PACK_DESCRIPTION = "Letter grades by quarter with effort, attendance and teacher comments";
export const US_MIDDLE_TERMS = Object.freeze(["Quarter 1", "Quarter 2", "Quarter 3", "Quarter 4"]);
export const US_ELEMENTARY_HEADS = Object.freeze(["Subject", "Standard"]);
export const US_MIDDLE_HEADS = Object.freeze(["Subject", "Course"]);

const STUDENT = "Student";
const ATTENDANCE = "Attendance";
const HABITS = "Work Habits";
const COMMENTS = "Teacher Comments";
const STUDENT_FIELDS = Object.freeze(["Student Name", "Student ID", "Grade Level", "Homeroom Teacher", "School Year", "Principal"]);
const center = { align: "center" };
const HABIT_LIST = Object.freeze(["Follows directions", "Works well with others", "Finishes work on time", "Shows respect", "Keeps trying"]);

const recordForms = (terms, habitMarks) => [
  record(STUDENT, "object", STUDENT_FIELDS.map(input), "view"),
  record(ATTENDANCE, "array", [select("Period", terms), number("Days Enrolled"), number("Days Absent"), number("Days Tardy")], "view"),
  record(HABITS, "array", [select("Habit", HABIT_LIST), ...terms.map((term) => select(term, habitMarks))], "view"),
  record(COMMENTS, "array", [select("Period", terms), input("Comment")], "view"),
];

const keyLine = ({ paragraph }, marks, width) => paragraph(marks.map(([mark, meaning]) => `${mark} ${meaning}`).join("&nbsp;&nbsp;&nbsp; "), { fontSize: "12px", ...(width ? { width } : {}) });

/** Everything around the grade table, which is the only part the two cards do not share */
const reportCard = ({ prefix, title, terms, gradeBlocks, gradeKey, habitWidth }) => {
  const blocks = createBlocks(prefix);
  const { section, recordTable } = blocks;
  const of = (name) => archivePath(STUDENT, name);
  const rest = 100 - habitWidth;
  const titled = (name, width) => section(name, { color: NAVY, ...(width ? { width } : {}) });
  return {
    type: "print",
    title,
    data: [
      ...usHeader(blocks, { title, right: { name: "School year", location: of("School Year") } }),
      factLine(blocks, [["Student", of("Student Name"), 1.6], ["Grade", of("Grade Level"), 0.7], ["Student ID", of("Student ID")], ["Homeroom", of("Homeroom Teacher"), 1.3], ["Principal", of("Principal"), 1.3]]),
      ...gradeBlocks({ ...blocks, titled }),
      keyLine(blocks, gradeKey),
      titled("Work habits", habitWidth),
      titled(ATTENDANCE, rest),
      recordTable(HABITS, [{ head: "", field: "Habit", width: 1.9 }, ...terms.map((term) => ({ head: term, ...center }))], { width: habitWidth, fontSize: "11px", rowHeight: 24 }),
      recordTable(ATTENDANCE, [{ head: "", field: "Period", width: 1.4 }, ...[["Enrolled", "Days Enrolled"], ["Absent", "Days Absent"], ["Tardy", "Days Tardy"]].map(([name, field]) => ({ head: name, field, ...center }))], { order: "Period", width: rest, fontSize: "11px", rowHeight: 24 }),
      keyLine(blocks, HABIT_KEY),
      titled("From the teacher"),
      recordTable(COMMENTS, [{ head: "Period", ...center }, { head: "Comment", width: 6 }], { order: "Period", rowHeight: 24 }),
      ...signLines(blocks, ["Teacher", "Principal", "Parent or guardian"]),
    ],
  };
};

const HABIT_KEY = Object.freeze([["C", "Consistently"], ["U", "Usually"], ["S", "Sometimes"], ["R", "Rarely"]]);
const LEVEL_KEY = Object.freeze([["4", "Goes beyond the standard"], ["3", "Meets the standard"], ["2", "Getting close to the standard"], ["1", "Needs more support"]]);
const LETTERS = Object.freeze(["A", "B", "C", "D", "F", "P", "I"]);
const LETTER_KEY = Object.freeze([["A", "90–100"], ["B", "80–89"], ["C", "70–79"], ["D", "60–69"], ["F", "0–59"], ["P", "Pass"], ["I", "Incomplete"]]);
const marksOf = (key) => key.map(([mark]) => mark);
const cell = (key, extra) => data(evaluationPath(key), extra);

export const buildUsElementaryPack = () => {
  const [subject, standard] = US_ELEMENTARY_HEADS;
  const terms = US_ELEMENTARY_TERMS;
  return {
    pack: US_ELEMENTARY_PACK_TITLE,
    language: "en",
    version: 1,
    formArchive: recordForms(terms, marksOf(HABIT_KEY)),
    formEvaluation: [evaluation("Level", "select", { options: ["4", "3", "2", "1", "NA"] })],
    forms: [
      reportCard({
        prefix: "use",
        title: "Elementary Report Card",
        terms,
        gradeKey: LEVEL_KEY,
        habitWidth: 55,
        gradeBlocks: ({ titled, table }) => [
          titled("Learning progress"),
          table({
            columns: [1.4, 3.6, ...terms.map(() => 1)],
            rows: [[subject, standard, ...terms].map((name) => head(name)), [cell(subject), cell(standard), ...terms.map((term) => cell(`${term}/Level`, { ...center, levelMax: 4 }))]],
            repeat: evaluationPath(),
            order: [subject, standard],
          }),
        ],
      }),
    ],
  };
};

export const buildUsMiddlePack = () => {
  const [subject, course] = US_MIDDLE_HEADS;
  const terms = US_MIDDLE_TERMS;
  return {
    pack: US_MIDDLE_PACK_TITLE,
    language: "en",
    version: 1,
    formArchive: recordForms(terms, marksOf(HABIT_KEY)),
    formEvaluation: [evaluation("Grade", "select", { options: LETTERS }), evaluation("Course Comment", "input")],
    forms: [
      reportCard({
        prefix: "usm",
        title: "Middle School Report Card",
        terms,
        gradeKey: LETTER_KEY,
        habitWidth: 58,
        gradeBlocks: ({ titled, table }) => [
          titled("Grades"),
          table({
            columns: [1.4, 2.6, ...terms.map(() => 1)],
            rows: [[subject, course, ...terms].map((name) => head(name)), [cell(subject), cell(course), ...terms.map((term) => cell(`${term}/Grade`, center))]],
            repeat: evaluationPath(),
            order: [subject, course],
          }),
          titled("Comments by course"),
          table({
            columns: [1.6, ...terms.map(() => 2)],
            rows: [[course, ...terms].map((name) => head(name)), [cell(course), ...terms.map((term) => cell(`${term}/Course Comment`))]],
            repeat: evaluationPath(),
            orFilters: terms.map((term) => notEmpty(`${term}/Course Comment`)),
            fontSize: "11px",
          }),
        ],
      }),
    ],
  };
};
