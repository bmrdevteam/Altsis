/**
 * 양식 세트 「대학교 성적증명서」: 학적, 학기별 성적, 평점을 담는 성적증명서와 9교시 시간표, 15주 강의계획서.
 * 등급표는 여러 대학이 쓰는 4.5 만점이다. 문서 그리기는 평점평균을 셈하지 못해 「성적 요약」에 손으로 적는다.
 */
import { archivePath, blank, createBlocks, data, differs, evaluationPath, head, issuePath, notEmpty, text } from "./blocks.js";
import { evaluation, input, number, record, select } from "./recordFields.js";
import { buildTimetable } from "./timetable.js";

export const UNIVERSITY_PACK_TITLE = "대학교 성적증명서";
export const UNIVERSITY_PACK_DESCRIPTION = "4.5 만점 성적증명서와 학적 기록, 9교시 시간표, 15주 강의계획서";
export const UNIVERSITY_TERMS = Object.freeze(["1학기", "2학기"]);
export const UNIVERSITY_SUBJECT_HEADS = Object.freeze(["영역", "교과목"]);
const [AREA, COURSE] = UNIVERSITY_SUBJECT_HEADS;
const PERSON = "학적사항";
const SUMMARY = "성적 요약";
const CHANGES = "학적 변동";
const TRANSFER = "인정 학점";
const KIND = "이수구분";
const GRADE = "등급";
/** 등급마다의 평점과 점수. 학교가 자기 학칙으로 고친다. */
const SCALE = Object.freeze([
  ["A+", "4.5", "95~100"], ["A0", "4.0", "90~94"], ["B+", "3.5", "85~89"], ["B0", "3.0", "80~84"], ["C+", "2.5", "75~79"],
  ["C0", "2.0", "70~74"], ["D+", "1.5", "65~69"], ["D0", "1.0", "60~64"], ["F", "0", "0~59"],
]);
const NO_CREDIT = Object.freeze(["F", "NP"]);
const center = { align: "center" };
const bare = { borderStyle: "none", borderWidth: 0 };
const PERSON_FIELDS = Object.freeze(["성명", "생년월일", "학번", "소속 대학", "학과·전공", "복수·부전공", "입학 연월일", "졸업 연월일", "학위"]);
const SUMMARY_FIELDS = Object.freeze(["총 취득학점", "평점평균(4.5 만점)", "백분위 점수", "기준일"]);

const recordForms = () => [
  record(PERSON, "object", PERSON_FIELDS.map(input), "view"),
  record(SUMMARY, "object", SUMMARY_FIELDS.map(input), "view"),
  record(CHANGES, "array", [input("변동 연월일"), select("종류", ["입학", "휴학", "복학", "전과", "편입", "졸업", "자퇴"]), input("변동 내용")], "view"),
  record(TRANSFER, "array", [input("인정 학기"), input("이수한 기관"), input("과목"), select(KIND, ["전공", "교양", "일반선택"]), number("인정학점")], "view"),
];

const transcript = () => {
  const { paragraph, rule, table, section, recordTable } = createBlocks("unv");
  const person = (field) => data(archivePath(PERSON, field));
  const cell = (key, extra) => data(evaluationPath(key), extra);
  const pairs = (...names) => names.flatMap((name) => [head(name), person(name)]);
  const perTerm = (build) => UNIVERSITY_TERMS.map((term) => build((label) => `${term}/${label}`, term));
  const middle = { textAlign: "center" };
  return {
    type: "print",
    title: "성적증명서",
    data: [
      table({ columns: [1, 1], rows: [[data(issuePath("school"), { ...bare, fontSize: "15px", fontWeight: 700 }), data(["제 ", { location: issuePath("no") }, " 호"], { ...bare, align: "right", fontSize: "13px" })]], ...bare }),
      rule({ thickness: 2, color: "#111111" }),
      paragraph("성 적 증 명 서", { fontSize: "28px", fontWeight: 700, ...middle }),
      table({ columns: [1, 2, 1, 2, 1, 2], rows: [pairs("성명", "생년월일", "학번"), pairs("소속 대학", "학과·전공", "복수·부전공"), pairs("입학 연월일", "졸업 연월일", "학위")], fontSize: "12px" }),
      table({ columns: SUMMARY_FIELDS.map(() => 1), rows: [SUMMARY_FIELDS.map((name) => head(name)), SUMMARY_FIELDS.map((name) => data(archivePath(SUMMARY, name), center))] }),
      ...perTerm((of, term) => [
        section(`${term} 이수 과목`),
        table({
          columns: [1.2, 1.2, 1.3, 3, 0.8, 0.8],
          rows: [["학년도", KIND, AREA, COURSE, "학점", GRADE].map((name) => head(name)), [cell("학년도", center), cell(`연도별/${KIND}`, center), cell(AREA, center), cell(COURSE), cell(of("단위수"), center), cell(of(GRADE), center)]],
          repeat: evaluationPath(),
          filters: [notEmpty(of(GRADE))],
          order: ["학년도", COURSE],
          fontSize: "12px",
        }),
        table({
          columns: [4, 1],
          rows: [[head(`${term} 취득학점`), cell(`${of("단위수")}[합산]`, center)]],
          repeat: evaluationPath(),
          max: 1,
          filters: [notEmpty(of("단위수")), notEmpty(of(GRADE)), ...NO_CREDIT.map((value) => differs(of(GRADE), value))],
          fontSize: "12px",
        }),
      ]).flat(),
      section(TRANSFER),
      recordTable(TRANSFER, [{ head: "인정 학기", ...center }, { head: "이수한 기관", width: 2 }, { head: "과목", width: 2.5 }, { head: KIND, ...center }, { head: "인정학점", ...center }], { order: "인정 학기", fontSize: "12px" }),
      section(CHANGES),
      recordTable(CHANGES, [{ head: "변동 연월일", ...center }, { head: "종류", ...center }, { head: "변동 내용", width: 4 }], { order: "변동 연월일", fontSize: "12px" }),
      section("등급과 평점"),
      table({ columns: [1, ...SCALE.map(() => 0.8)], rows: [["등급", 0], ["평점", 1], ["점수", 2]].map(([name, at]) => [head(name), ...SCALE.map((row) => text(row[at], center))]), fontSize: "11px" }),
      paragraph("P(통과)와 NP(미통과)는 평점에 넣지 않습니다.", { fontSize: "12px" }),
      table({
        columns: [1],
        rows: [
          [text("위 사실을 증명합니다.", { ...bare, align: "center", fontSize: "15px" })],
          [data(issuePath("date"), { ...bare, align: "center", fontSize: "15px" })],
          [data([{ location: issuePath("school") }, "총장", { location: issuePath("sign//직인") }], { ...bare, align: "center", fontSize: "22px", fontWeight: 700 })],
        ],
        ...bare,
        rowHeight: 48,
      }),
    ],
  };
};

const syllabus = () => {
  const { section, table } = createBlocks("uns");
  const field = (name, extra = {}) => ({ type: "input", data: { text: "" }, name, required: false, ...extra });
  const wide = (name, extra) => [head(name), field(name, { colSpan: 3, ...extra }), blank(), blank()];
  return {
    type: "syllabus",
    title: "강의계획서 (대학 15주)",
    data: [
      section("강의 개요"),
      table({
        columns: [1, 2, 1, 2],
        rows: [
          [head("수강 대상"), field("수강 대상", { required: true }), head("선수 과목"), field("선수 과목")],
          [head("면담 시간과 장소"), field("면담 시간과 장소"), head("교재"), field("교재")],
          wide("수업 소개", { required: true }),
          wide("수업 목표", { required: true }),
          wide("수업 방법"),
        ],
      }),
      section("주차별 계획"),
      table({
        columns: [1, 4, 3],
        rows: [[head("주차"), head("학습 내용"), head("활동과 과제")], ...Array.from({ length: 15 }, (_, i) => [text(`${i + 1}주차`, center), field(`${i + 1}주차 학습 내용`), field(`${i + 1}주차 활동과 과제`)])],
      }),
      section("평가"),
      table({ columns: ["출석", "과제", "중간시험", "기말시험", "참여"].map(() => 1), rows: [["출석", "과제", "중간시험", "기말시험", "참여"].map((name) => head(`${name}(%)`)), ["출석", "과제", "중간시험", "기말시험", "참여"].map((name) => field(`${name} 반영`))] }),
      section("수업 규칙"),
      table({ columns: [1, 5], rows: ["출결 기준", "생성형 AI 사용", "표절과 부정행위", "장애 학생 지원"].map((name) => [head(name), field(name)]) }),
    ],
  };
};

export const buildUniversityPack = () => ({
  pack: UNIVERSITY_PACK_TITLE,
  language: "ko",
  version: 1,
  formArchive: recordForms(),
  formEvaluation: [
    evaluation(KIND, "select", { combineBy: "year", options: ["전공필수", "전공선택", "교양필수", "교양선택", "일반선택"] }),
    evaluation(GRADE, "select", { options: [...SCALE.map(([name]) => name), "P", "NP"] }),
  ],
  forms: [
    buildTimetable({ prefix: "utt", title: "시간표 (대학 9교시)", minutes: 50, starts: ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"] }),
    syllabus(),
    transcript(),
  ],
});
