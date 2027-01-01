/**
 * 양식 세트 「중학교 생활기록부」: 2025학년도 중학교 학교생활기록부 기재요령의 항목과 칸 이름을 따른 참고 양식.
 * 확인한 것과 확인하지 못한 것은 `docs/plans/2027-01-01-template-trial-1.md`에 있다. 공식 서식의 모양을 옮기지 않고 편집기 표로 다시 짰다.
 * 자유학기에 원점수와 성취도를 적지 않는 과목은 칸을 비워 둔다. 주민등록번호 칸은 없다.
 */
import { archivePath, attendanceTable, createBlocks, data, differs, equals, evaluationPath, head, notEmpty, text } from "./blocks.js";
import { CLOSED, evaluation, input, managerRecord, number, record, select } from "./recordFields.js";
import { buildTimetable } from "./timetable.js";

export const MIDDLE_PACK_TITLE = "중학교 생활기록부";
export const MIDDLE_PACK_DESCRIPTION = "기재요령의 항목을 따른 기록 양식, 평가 항목, 출력 양식과 45분 7교시 시간표";
export const MIDDLE_TERMS = Object.freeze(["1학기", "2학기"]);
export const MIDDLE_SUBJECT_HEADS = Object.freeze(["교과", "과목"]);
const [SUBJECT, COURSE] = MIDDLE_SUBJECT_HEADS;

const GRADES = Object.freeze(["1", "2", "3"]);
const grade = () => select("학년", GRADES);
const PERSON = "인적·학적사항";
const CLASSES = "학년·반·번호";
const ATTENDANCE = "출결상황";
const AWARDS = "수상경력";
const DISCIPLINE = "학교폭력 조치상황 관리";
const ACTIVITIES = "창의적 체험활동상황";
const SERVICE = "봉사활동실적";
const FREE_TERM = "자유학기활동상황";
const READING = "독서활동상황";
const OPINION = "행동특성 및 종합의견";
const ABSENCES = Object.freeze(["결석일수", "지각", "조퇴", "결과"]);
/** 원점수 없이 성취도(A·B·C)만 적는 교과 */
const ACHIEVEMENT_ONLY = Object.freeze(["체육", "음악", "미술", "예술", "예술(음악/미술)"]);

const recordForms = () => [
  record(PERSON, "object", [input("성명"), select("성별", ["남", "여"]), input("생년월일"), input("주소"), input("학적사항"), input("특기사항"), input("졸업대장번호")], "view"),
  record(CLASSES, "array", [grade(), input("반"), input("번호"), input("담임성명")], "view"),
  record(ATTENDANCE, "array", [grade(), number("수업일수"), ...ABSENCES.flatMap((group) => ["질병", "미인정", "기타"].map((kind) => number(`${group}(${kind})`))), input("특기사항")]),
  record(AWARDS, "array", ["학년(학기)", "수상명", "등급(위)", "수상연월일", "수여기관", "참가대상(참가인원)"].map(input), "view"),
  managerRecord(DISCIPLINE, "array", [grade(), input("조치결정 일자"), input("조치사항")]),
  record(ACTIVITIES, "array", [grade(), select("영역", ["자율·자치활동", "동아리활동", "진로활동"]), number("시간", { total: true }), input("특기사항"), input("희망분야")]),
  record(SERVICE, "array", [grade(), input("일자 또는 기간"), input("장소 또는 주관기관명"), input("활동내용"), number("시간", { runningTotal: true, total: true })], "view"),
  record(FREE_TERM, "array", [grade(), input("학기"), select("자유학기 영역", ["진로탐색활동", "주제선택활동", "예술·체육활동", "동아리활동"]), number("시간"), input("특기사항")]),
  record(READING, "array", [grade(), input("과목 또는 영역"), input("독서 활동 상황")]),
  record(OPINION, "array", [grade(), input(OPINION)]),
];

const evaluationItems = () => [
  evaluation("원점수", "input"),
  evaluation("과목평균", "input"),
  evaluation("성취도", "select", { options: ["A", "B", "C", "D", "E", "P"] }),
  evaluation("수강자수", "input"),
  evaluation("비고", "input", { authOption: CLOSED }),
  evaluation("세부능력 및 특기사항", "input", { authOption: CLOSED }),
];

const center = { align: "center" };

/** 한 학년의 교과학습발달상황. 평가 줄은 과목마다 하나이고 학기는 칸 이름의 앞 조각이라 학기마다 표를 둔다. */
const gradeBlocks = ({ caption, table }, value) => {
  const ofGrade = equals("학년", value);
  const perTerm = (build) => MIDDLE_TERMS.map((term, index) => build((label) => `${term}/${label}`, String(index + 1), index === 0));
  const cell = (key, extra) => data(evaluationPath(key), extra);
  const rowsTable = (heads, cells, columns, first, filters, orFilters) => table({ columns, rows: [...(first ? [heads.map((one) => head(one))] : []), cells], repeat: evaluationPath(), filters: [ofGrade, ...filters], orFilters, fontSize: "12px" });
  const isScored = ACHIEVEMENT_ONLY.map((name) => differs(SUBJECT, name));
  return [
    caption(`[${value}학년]`),
    ...perTerm((of, term, first) =>
      rowsTable(
        ["학기", "교과", "과목", "원점수/과목평균", "성취도(수강자수)", "비고"],
        [
          text(term, center),
          cell(SUBJECT),
          cell(COURSE),
          data([{ location: evaluationPath(of("원점수")) }, "/", { location: evaluationPath(of("과목평균")) }], center),
          data([{ location: evaluationPath(of("성취도")) }, "(", { location: evaluationPath(of("수강자수")) }, ")"], center),
          cell(of("비고")),
        ],
        [0.6, 1.5, 1.5, 1.6, 1.6, 1.4],
        first,
        [notEmpty(of("성취도")), ...isScored]
      )
    ),
    caption("〈체육·예술〉"),
    ...perTerm((of, term, first) =>
      rowsTable(
        ["학기", "교과", "과목", "성취도", "비고"],
        [text(term, center), cell(SUBJECT), cell(COURSE), cell(of("성취도"), center), cell(of("비고"))],
        [0.6, 1.5, 1.5, 1, 1.4],
        first,
        [notEmpty(of("성취도"))],
        ACHIEVEMENT_ONLY.map((name) => equals(SUBJECT, name))
      )
    ),
    ...perTerm((of, term, first) => rowsTable(["학기", "과목", "세부능력 및 특기사항"], [text(term, center), cell(COURSE), cell(of("세부능력 및 특기사항"))], [0.6, 1.5, 6.5], first, [notEmpty(of("세부능력 및 특기사항"))])),
  ];
};

const printForm = () => {
  const blocks = createBlocks("mid");
  const { paragraph, table, section, caption, recordTable } = blocks;
  const person = (field, extra) => data(archivePath(PERSON, field), extra);
  const year = { head: "학년", width: 0.7, ...center };
  return {
    type: "print",
    title: "중학교 생활기록부",
    data: [
      paragraph("중학교 생활기록부", { fontSize: "22px", fontWeight: 700, textAlign: "center" }),
      recordTable(CLASSES, ["학년", "반", "번호", "담임성명"].map((name) => ({ head: name, ...center })), { order: "학년" }),
      section("1. 인적·학적사항"),
      table({
        columns: [1, 2, 1, 2],
        rows: [
          [head("성명"), person("성명"), head("성별"), person("성별")],
          [head("생년월일"), person("생년월일"), head("졸업대장번호"), person("졸업대장번호")],
        ],
      }),
      table({ columns: [1, 5], rows: ["주소", "학적사항", "특기사항"].map((name) => [head(name), person(name)]) }),
      section("2. 출결상황"),
      attendanceTable(blocks, { form: ATTENDANCE, grade: "학년", days: "수업일수", groups: ABSENCES.map((one) => ({ head: one, fieldOf: (kind) => `${one}(${kind})` })), note: { head: "특기사항", field: "특기사항" }, order: "학년" }),
      section("3. 수상경력"),
      recordTable(AWARDS, [{ head: "학년(학기)", ...center }, { head: "수상명", width: 2 }, { head: "등급(위)" }, { head: "수상연월일", width: 1.2 }, { head: "수여기관", width: 1.4 }, { head: "참가대상(참가인원)", width: 1.6 }], { order: "학년(학기)" }),
      section("4. 학교폭력 조치상황 관리"),
      recordTable(DISCIPLINE, [year, { head: "조치결정 일자", width: 1.6, ...center }, { head: "조치사항", width: 6 }], { order: "학년" }),
      section("5. 창의적 체험활동상황"),
      recordTable(ACTIVITIES, [year, { head: "영역", width: 1.4, ...center }, { head: "시간", width: 0.8, ...center }, { head: "특기사항", width: 6 }], { order: "학년" }),
      recordTable(ACTIVITIES, [year, { head: "희망분야", width: 8 }], { order: "학년", filters: [equals("영역", "진로활동"), notEmpty("희망분야")] }),
      caption("〈봉사활동실적〉"),
      recordTable(SERVICE, [year, { head: "일자 또는 기간", width: 1.6 }, { head: "장소 또는 주관기관명", width: 2 }, { head: "활동내용", width: 3 }, { head: "시간", width: 0.8, ...center }, { head: "누계시간", field: "시간[누계합산]", width: 0.9, ...center }], { order: "학년" }),
      section("6. 교과학습발달상황"),
      ...GRADES.flatMap((value) => gradeBlocks(blocks, value)),
      section("7. 자유학기활동상황"),
      recordTable(FREE_TERM, [year, { head: "학기", width: 0.7, ...center }, { head: "영역", field: "자유학기 영역", width: 1.5, ...center }, { head: "시간", width: 0.8, ...center }, { head: "특기사항", width: 5.5 }], { order: "학년" }),
      section("8. 독서활동상황"),
      recordTable(READING, [year, { head: "과목 또는 영역", width: 1.6 }, { head: "독서 활동 상황", width: 6 }], { order: "학년" }),
      section("9. 행동특성 및 종합의견"),
      recordTable(OPINION, [year, { head: OPINION, width: 8 }], { order: "학년" }),
    ],
  };
};

export const buildMiddlePack = () => ({
  pack: MIDDLE_PACK_TITLE,
  language: "ko",
  version: 1,
  formArchive: recordForms(),
  formEvaluation: evaluationItems(),
  forms: [buildTimetable({ prefix: "mtt", title: "시간표 (중학교 45분 7교시)", minutes: 45, starts: ["09:00", "09:55", "10:50", "11:45", "13:30", "14:25", "15:20"] }), printForm()],
});
