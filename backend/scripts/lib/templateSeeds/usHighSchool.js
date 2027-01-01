/**
 * 꾸러미 「U.S. High School」: 미국 고등학교의 성적증명서(High School Transcript)와 그것이 읽는 기록 양식·평가 항목. 영어 꾸러미다.
 *
 * 미국에는 전국 공통 서식이 없다. 여러 주의 규정과 서식에 함께 있는 칸만 골라 표를 새로 짰다
 * (칸마다의 근거와 넣지 않은 칸은 `docs/plans/2026-12-28-template-content-us-transcript.md`).
 * 학기 성적표를 더할 때 같은 이름을 쓰도록, 기록·평가 항목의 이름은 여기 한 곳에서 정한다.
 * 사람·학교 이름, 직인, 사회보장번호·인종·장애 칸은 넣지 않는다. DB를 읽거나 쓰지 않는다.
 */
import { archivePath, blank, createBlocks, data, differs, evaluationPath, head, notEmpty, showCellWhen, text } from "./blocks.js";

export const US_PACK_TITLE = "U.S. High School";
export const US_PACK_DESCRIPTION = "Transcript with the student records and evaluation items it reads";
export const US_TRANSCRIPT_TITLE = "High School Transcript";
/** 성적과 학점을 나누는 학기 이름. 대상 학교의 이름이 다르면 꾸러미를 적용할 때 맞춘다. */
export const US_TERMS = Object.freeze(["Semester 1", "Semester 2"]);
/** 학기 설정의 교과목 머리 이름. 꾸러미에 실리지 않으므로 대상 학교가 같은 이름을 써야 한다. */
export const US_SUBJECT_HEADS = Object.freeze(["Subject", "Course"]);

const STUDENT = "Student Information";
const SUMMARY = "Academic Summary";
const TRANSFER = "Transfer Credits";
const SUMMARY_FIELDS = Object.freeze(["Unweighted GPA", "Weighted GPA", "Cumulative Credits", "As of"]);
/** 「Grade」는 영어 화면에서 학년이다. 성적은 헷갈리지 않게 「Final Grade」로 쓴다. */
const FINAL_GRADE = "Final Grade";
const COURSE_LEVEL = "Course Level";

/** 문서 자료의 정해진 이름(utils/docData.js groupEvaluationRows). 학교의 언어와 무관하게 이 글자다. 문서에는 보이지 않는다. */
const SCHOOL_YEAR_KEY = "학년도";
const GRADE_LEVEL_KEY = "학년";
const creditsOf = (term) => `${term}/단위수`;
const levelKey = `연도별/${COURSE_LEVEL}`;
const gradeOf = (term) => `${term}/${FINAL_GRADE}`;

/** 등급마다의 점수. 학교가 자기 기준으로 고친다. */
const GRADING_SCALE = Object.freeze([
  ["A", "90–100", "4.0", "4.5", "5.0"],
  ["B", "80–89", "3.0", "3.5", "4.0"],
  ["C", "70–79", "2.0", "2.5", "3.0"],
  ["D", "60–69", "1.0", "1.5", "2.0"],
  ["F", "0–59", "0.0", "0.0", "0.0"],
]);
const SYMBOLS = Object.freeze([
  ["P", "Pass, not in GPA"],
  ["I", "Incomplete"],
  ["W", "Withdrawn"],
  ["AP", "Advanced Placement"],
  ["Dual Enrollment", "College course for high school credit"],
]);
/** 학점을 얻지 못한 성적. 이 성적의 학점은 비우고 합계에서 뺀다. */
const NO_CREDIT_GRADES = Object.freeze(["F", "I", "W"]);
const FINAL_GRADES = Object.freeze(["A", "B", "C", "D", "F", "P", "I", "W"]);
const COURSE_LEVELS = Object.freeze(["Regular", "Honors", "AP", "Dual Enrollment"]);

const input = (label) => ({ label, type: "input" });
/** 학생이 볼 수 있는 기록 양식. 교사 권한은 학교가 정하고, 관리자는 적용한 날 바로 쓸 수 있게 연다. */
const record = (label, dataType, fields) => ({ label, dataType, fields, authTeacher: "undefined", authStudent: "view", authParent: "undefined", authManager: "viewAndEdit" });

/** @returns {object[]} 꾸러미의 기록 양식 */
export const buildUsRecordForms = () => [
  record(STUDENT, "object", ["Legal Name", "Date of Birth", "Student ID", "Entry Date", "Graduation Date", "Diploma Type"].map(input)),
  // 문서 그리기가 GPA와 여러 학기의 학점 합계를 셈하지 못해 손으로 적는다.
  record(SUMMARY, "object", SUMMARY_FIELDS.map(input)),
  record(TRANSFER, "array", [input("School"), input("School Year"), input("Course"), input(FINAL_GRADE), { label: "Credits", type: "input-number" }]),
];

/** @returns {object[]} 꾸러미의 평가 항목. 과정 수준은 학년도 안에서 같으므로 한 번만 적는다 */
export const buildUsEvaluationItems = () => {
  const select = (label, options, combineBy) => ({ label, type: "select", options: [...options], combineBy, authOption: "editByTeacherAndStudentCanView" });
  return [select(FINAL_GRADE, FINAL_GRADES, "term"), select(COURSE_LEVEL, COURSE_LEVELS, "year")];
};

const center = { align: "center" };

/**
 * 과목 표와 학기마다의 학점 합계.
 * 학년마다 표를 나누지 않고 조건도 걸지 않는다 — 학년 값이 다르거나 비어 있는 수강이 성적증명서에서 말없이 빠지지 않게 하려는 것이다.
 */
const courseBlocks = ({ table }) => {
  const tall = (value) => head(value, { rowSpan: 2 });
  const [subject, course] = US_SUBJECT_HEADS;
  const earned = (term) => [notEmpty(gradeOf(term)), ...NO_CREDIT_GRADES.map((grade) => differs(gradeOf(term), grade))];
  const cell = (key, extra) => data(evaluationPath(key), extra);
  return [
    table({
      columns: [1.1, 0.8, 1.7, 2.8, 1.3, ...US_TERMS.flatMap(() => [0.8, 0.9])],
      rows: [
        [...["School Year", "Grade Level", subject, course, "Level"].map(tall), ...US_TERMS.flatMap((term) => [head(term, { colSpan: 2 }), blank()])],
        [...Array.from({ length: 5 }, blank), ...US_TERMS.flatMap(() => [head("Grade"), head("Credits")])],
        [cell(SCHOOL_YEAR_KEY, center), cell(GRADE_LEVEL_KEY, center), cell(subject), cell(course), cell(levelKey, center), ...US_TERMS.flatMap((term) => [cell(gradeOf(term), center), cell(creditsOf(term), center)])],
      ],
      repeat: evaluationPath(),
      cellFilters: US_TERMS.flatMap((term) => earned(term).map((condition) => showCellWhen(creditsOf(term), condition))),
      order: [SCHOOL_YEAR_KEY, subject, course],
      fontSize: "11px",
    }),
    ...US_TERMS.map((term) =>
      table({
        columns: [3, 1],
        rows: [[head(`${term} credits earned`), cell(`${creditsOf(term)}[합산]`, center)]],
        repeat: evaluationPath(),
        max: 1,
        filters: [notEmpty(creditsOf(term)), ...earned(term)],
        fontSize: "11px",
        width: 100 / US_TERMS.length,
      })
    ),
  ];
};

/** @returns {{ type: "print", title: string, data: object[] }} */
export const buildUsTranscriptForm = () => {
  const blocks = createBlocks("ust");
  const { paragraph, table, section, recordTable } = blocks;
  const pairs = (form, fields) => fields.flatMap((field) => [head(field), data(archivePath(form, field))]);
  const middle = { textAlign: "center" };

  const body = [
    paragraph("[School Name]", { fontSize: "20px", fontWeight: 700, ...middle }),
    paragraph("[Street Address, City, State ZIP] · [Phone]", { fontSize: "12px", ...middle }),
    paragraph(US_TRANSCRIPT_TITLE, { fontSize: "16px", fontWeight: 600, ...middle }),

    table({
      columns: [1, 2, 1, 2],
      rows: [pairs(STUDENT, ["Legal Name", "Student ID"]), pairs(STUDENT, ["Date of Birth", "Entry Date"]), pairs(STUDENT, ["Graduation Date", "Diploma Type"])],
    }),

    table({
      columns: SUMMARY_FIELDS.map(() => 1),
      rows: [SUMMARY_FIELDS.map((field) => head(field)), SUMMARY_FIELDS.map((field) => data(archivePath(SUMMARY, field), center))],
    }),

    section("Academic Record"),
    ...courseBlocks(blocks),

    section(TRANSFER),
    recordTable(
      TRANSFER,
      [{ head: "School", width: 2.5 }, { head: "School Year", ...center }, { head: "Course", width: 2.5 }, { head: "Grade", field: FINAL_GRADE, width: 0.7, ...center }, { head: "Credits", width: 0.7, ...center }],
      { order: "School Year", fontSize: "11px" }
    ),

    section("Grading Scale"),
    table({
      columns: [0.8, 1.2, 1, 1, 1.8],
      rows: [["Grade", "Percent", "Regular", "Honors", "AP / Dual Enrollment"].map((value) => head(value)), ...GRADING_SCALE.map((row) => row.map((value) => text(value, center)))],
      fontSize: "11px",
      width: 55,
    }),
    table({
      columns: [1.2, 2],
      rows: [["Symbol", "Meaning"].map((value) => head(value)), ...SYMBOLS.map(([symbol, meaning]) => [text(symbol, center), text(meaning)])],
      fontSize: "11px",
      width: 45,
    }),

    // 두 쪽이 되면 서명만 다른 쪽에 놓일 수 있어, 누구의 것인지 서명 옆에 한 번 더 적는다.
    table({
      columns: [1, 2, 1, 2],
      rows: [
        [head("Student"), data(archivePath(STUDENT, "Legal Name")), head("Authorized Signature"), text("\n\n")],
        [head("Date"), text(), head("Name and Title"), text()],
      ],
    }),
  ];
  return { type: "print", title: US_TRANSCRIPT_TITLE, data: body };
};

/** @returns {object} 꾸러미 본문(templateConverter/pack.js의 옮길 모양) */
export const buildUsHighSchoolPack = () => ({
  pack: US_PACK_TITLE,
  language: "en",
  version: 1,
  formArchive: buildUsRecordForms(),
  formEvaluation: buildUsEvaluationItems(),
  forms: [buildUsTranscriptForm()],
});
