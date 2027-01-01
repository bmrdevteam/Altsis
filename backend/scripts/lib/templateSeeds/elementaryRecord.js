/**
 * 양식 세트 「초등학교 생활기록부」: 점수 없이 문장으로 적는 초등 기록. 2026학년도에 바뀐 항목 이름 「성취수준 및 특기사항」을 쓴다.
 * 공식 서식을 직접 보지 못하고 공개된 안내로 항목만 확인했다(`docs/plans/2027-01-01-template-trial-1.md`). 그래서 설명에 「참고」라고 적는다.
 */
import { archivePath, attendanceTable, createBlocks, data, equals, evaluationPath, head, notEmpty } from "./blocks.js";
import { CLOSED, evaluation, input, managerRecord, number, record, select } from "./recordFields.js";
import { buildTimetable } from "./timetable.js";

export const ELEMENTARY_PACK_TITLE = "초등학교 생활기록부";
export const ELEMENTARY_PACK_DESCRIPTION = "점수 없이 문장으로 적는 참고용 기록 양식, 평가 항목, 출력 양식과 40분 6교시 시간표";
export const ELEMENTARY_SUBJECT_HEADS = Object.freeze(["교과"]);
const LEVEL = "성취수준 및 특기사항";
const GRADES = Object.freeze(["1", "2", "3", "4", "5", "6"]);
const grade = () => select("학년", GRADES);
const PERSON = "인적·학적사항";
const CLASSES = "학년·반·번호";
const ATTENDANCE = "출결상황";
const DISCIPLINE = "학교폭력 조치상황 관리";
const ACTIVITIES = "창의적 체험활동상황";
const SERVICE = "봉사활동실적";
const OPINION = "행동특성 및 종합의견";
const ABSENCES = Object.freeze(["결석일수", "지각", "조퇴", "결과"]);
const center = { align: "center" };

const recordForms = () => [
  record(PERSON, "object", [input("성명"), select("성별", ["남", "여"]), input("생년월일"), input("주소"), input("학적사항"), input("특기사항"), input("졸업대장번호")], "view"),
  record(CLASSES, "array", [grade(), input("반"), input("번호"), input("담임성명")], "view"),
  record(ATTENDANCE, "array", [grade(), number("수업일수"), ...ABSENCES.flatMap((group) => ["질병", "미인정", "기타"].map((kind) => number(`${group}(${kind})`))), input("특기사항")]),
  managerRecord(DISCIPLINE, "array", [grade(), input("조치결정 일자"), input("조치사항")]),
  record(ACTIVITIES, "array", [grade(), select("영역", ["자율·자치활동 및 동아리활동", "진로활동"]), input("특기사항")]),
  record(SERVICE, "array", [grade(), input("일자 또는 기간"), input("장소 또는 주관기관명"), input("활동내용"), number("시간", { runningTotal: true, total: true })], "view"),
  record(OPINION, "array", [grade(), input(OPINION)]),
];

const printForm = () => {
  const blocks = createBlocks("elm");
  const { paragraph, table, section, caption, recordTable } = blocks;
  const person = (field) => data(archivePath(PERSON, field));
  const year = { head: "학년", width: 0.7, ...center };
  const key = `연도별/${LEVEL}`;
  return {
    type: "print",
    title: "초등학교 생활기록부",
    data: [
      paragraph("초등학교 생활기록부", { fontSize: "22px", fontWeight: 700, textAlign: "center" }),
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
      section("3. 학교폭력 조치상황 관리"),
      recordTable(DISCIPLINE, [year, { head: "조치결정 일자", width: 1.6, ...center }, { head: "조치사항", width: 6 }], { order: "학년" }),
      section("4. 창의적 체험활동상황"),
      recordTable(ACTIVITIES, [year, { head: "영역", width: 2, ...center }, { head: "특기사항", width: 6 }], { order: "학년" }),
      caption("〈봉사활동실적〉"),
      recordTable(SERVICE, [year, { head: "일자 또는 기간", width: 1.6 }, { head: "장소 또는 주관기관명", width: 2 }, { head: "활동내용", width: 3 }, { head: "시간", width: 0.8, ...center }, { head: "누계시간", field: "시간[누계합산]", width: 0.9, ...center }], { order: "학년" }),
      section("5. 교과학습발달상황"),
      ...GRADES.flatMap((value) => [
        caption(`[${value}학년]`),
        table({ columns: [1.3, 7], rows: [[head("교과"), head(LEVEL)], [data(evaluationPath("교과"), center), data(evaluationPath(key))]], repeat: evaluationPath(), filters: [equals("학년", value), notEmpty(key)] }),
      ]),
      section("6. 행동특성 및 종합의견"),
      recordTable(OPINION, [year, { head: OPINION, width: 8 }], { order: "학년" }),
    ],
  };
};

export const buildElementaryPack = () => ({
  pack: ELEMENTARY_PACK_TITLE,
  language: "ko",
  version: 1,
  formArchive: recordForms(),
  formEvaluation: [evaluation(LEVEL, "input", { combineBy: "year", authOption: CLOSED })],
  forms: [buildTimetable({ prefix: "ett", title: "시간표 (초등 40분 6교시)", minutes: 40, starts: ["09:00", "09:50", "10:40", "11:30", "13:00", "13:50"] }), printForm()],
});
