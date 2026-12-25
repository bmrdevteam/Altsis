/**
 * 꾸러미 「학교생활기록부 표준 (고등)」(#2809): 교육부훈령 「학교생활기록 작성 및 관리지침」의
 * 고등학교 학교생활세부사항기록부(학교생활기록부Ⅱ) 항목 구성을 따른 기록 양식·평가 항목·출력 양식.
 *
 * 항목 이름과 순서만 따르고 표는 편집기 표로 다시 짰다. 주민등록번호 칸은 두지 않는다(생년월일).
 * 무엇을 어디서 확인했고 무엇을 확인하지 못했는지는 `docs/plans/2026-12-25-template-content-1-records.md`의 대조표에 있다.
 * 사람·학교 이름은 넣지 않는다. DB를 읽거나 쓰지 않는다.
 */
import { archivePath, attendanceTable, createBlocks, data, differs, equals, evaluationPath, head, notEmpty } from "./blocks.js";

export const STANDARD_PACK_TITLE = "학교생활기록부 표준 (고등)";
export const STANDARD_PACK_DESCRIPTION = "교육부훈령 「학교생활기록 작성 및 관리지침」의 고등학교 학교생활기록부Ⅱ 항목 구성을 따른 기록 양식·평가 항목·출력 양식";
export const STANDARD_RECORD_TITLE = "학교생활기록부 (표준)";
/** 교과학습발달상황 표를 나누는 학기 이름. 대상 학교의 학기 이름이 다르면 그 표는 빈다(맞추기는 범위 밖). */
export const TERMS = Object.freeze(["1학기", "2학기"]);
/** 학기 설정의 교과목 머리 이름. 서식의 「교과」「과목」을 그대로 쓴다. */
export const SUBJECT_HEADS = Object.freeze(["교과", "과목"]);
/** 성취도만 적는 표로 가는 교과·과목과 이수 여부만 적는 교과. 서식이 표를 나누는 기준이다. */
const ACHIEVEMENT_ONLY_SUBJECTS = Object.freeze(["체육", "예술"]);
const ACHIEVEMENT_ONLY_COURSE = "과학탐구실험";
const PASS_ONLY_SUBJECT = "교양";

const GRADES = Object.freeze(["1", "2", "3"]);
const input = (label) => ({ label, type: "input" });
const number = (label, extra = {}) => ({ label, type: "input-number", ...extra });
const select = (label, options) => ({ label, type: "select", options: [...options] });
const gradeField = () => select("학년", GRADES);

/** 기록 양식의 권한. 학생에게 열지 않는 것이 기본이고(학교가 정한다), 관리자·교사 값도 학교가 정한다. */
const record = (label, dataType, fields, authStudent = "undefined") => ({ label, dataType, fields, authTeacher: "undefined", authStudent, authParent: "undefined", authManager: "undefined" });

const PERSON = "인적·학적사항";
const CLASSES = "학년·반·번호";
const ATTENDANCE = "출결상황";
const AWARDS = "수상경력";
const LICENSES = "자격증 취득상황";
const NCS = "국가직무능력표준 이수상황";
const DISCIPLINE = "학교폭력 조치상황 관리";
const ACTIVITIES = "창의적 체험활동상황";
const SERVICE = "봉사활동실적";
const READING = "독서활동상황";
const OPINION = "행동특성 및 종합의견";

const ATTENDANCE_GROUPS = Object.freeze(["결석일수", "지각", "조퇴", "결과"]);
const attendanceField = (group, kind) => `${group}(${kind})`;

/** @returns {object[]} 꾸러미의 기록 양식 */
export const buildStandardRecordForms = () => [
  record(PERSON, "object", [input("성명"), select("성별", ["남", "여"]), input("생년월일"), input("주소"), input("학적사항"), input("특기사항"), input("졸업대장번호"), { label: "사진", type: "file-image" }], "view"),
  record(CLASSES, "array", [gradeField(), input("학과"), input("반"), input("번호"), input("담임성명"), input("전공·과정(1학기)"), input("전공·과정(2학기)"), input("비고")], "view"),
  record(ATTENDANCE, "array", [gradeField(), number("수업일수"), ...ATTENDANCE_GROUPS.flatMap((group) => ["질병", "미인정", "기타"].map((kind) => number(attendanceField(group, kind)))), input("특기사항")]),
  record(AWARDS, "array", [input("학년(학기)"), input("수상명"), input("등급(위)"), input("수상연월일"), input("수여기관"), input("참가대상(참가인원)")], "view"),
  record(LICENSES, "array", [input("구분"), input("명칭 또는 종류"), input("번호 또는 내용"), input("취득연월일"), input("발급기관")], "view"),
  record(NCS, "array", [gradeField(), input("학기"), input("세분류"), input("능력단위(능력단위코드)"), number("이수시간"), number("원점수"), input("성취도"), input("비고")]),
  record(DISCIPLINE, "array", [gradeField(), input("조치결정 일자"), input("조치사항")]),
  record(ACTIVITIES, "array", [gradeField(), select("영역", ["자율·자치활동", "동아리활동", "진로활동"]), number("시간", { total: true }), input("특기사항")]),
  record(SERVICE, "array", [gradeField(), input("일자 또는 기간"), input("장소 또는 주관기관명"), input("활동내용"), number("시간", { runningTotal: true, total: true })], "view"),
  record(READING, "array", [gradeField(), input("과목 또는 영역"), input("독서 활동 상황")]),
  record(OPINION, "array", [gradeField(), input("행동특성 및 종합의견")]),
];

/** @returns {object[]} 꾸러미의 평가 항목(교과학습발달상황). 서식의 「원점수/과목평균」은 두 항목으로 나눴다 */
export const buildStandardEvaluationItems = () => {
  const item = (label, type, authOption, options) => ({ label, type, ...(options ? { options } : {}), combineBy: "term", authOption });
  const open = "editByTeacherAndStudentCanView";
  return [
    item("원점수", "input-number", open),
    item("과목평균", "input-number", open),
    item("성취도", "select", open, ["A", "B", "C", "D", "E"]),
    item("성취도별 분포비율", "input", open),
    item("석차등급", "input", open),
    item("수강자수", "input-number", open),
    item("이수여부", "input", open),
    item("비고", "input", "editByTeacher"),
    item("세부능력 및 특기사항", "input", "editByTeacher"),
  ];
};

const person = (field, extra) => data(archivePath(PERSON, field), extra);
const center = { align: "center" };

/** 한 학기의 교과학습발달상황: 서식처럼 표 셋(일반, 성취도만, 이수 여부만)과 이수학점 합계, 세부능력 및 특기사항. */
const termBlocks = ({ caption, evaluationTable, table }, term) => {
  const of = (label) => `${term}/${label}`;
  const taken = notEmpty(of("단위수"));
  const lead = [
    { head: "학년", key: "학년", width: 0.7, align: "center" },
    { head: "교과", key: "교과", width: 1.3 },
    { head: "과목", key: "과목", width: 1.6 },
    { head: "학점", key: of("단위수"), width: 0.7, align: "center" },
  ];
  const note = { head: "비고", key: of("비고"), width: 1.2 };
  const [subject, course] = SUBJECT_HEADS;
  return [
    caption(`[${term}]`),
    evaluationTable(
      [
        ...lead,
        { head: "원점수/과목평균", pieces: [{ location: evaluationPath(of("원점수")) }, "/", { location: evaluationPath(of("과목평균")) }], width: 1.5, align: "center" },
        { head: "성취도", key: of("성취도"), width: 0.8, align: "center" },
        { head: "성취도별 분포비율", key: of("성취도별 분포비율"), width: 1.8, align: "center" },
        { head: "석차등급", key: of("석차등급"), width: 0.8, align: "center" },
        { head: "수강자수", key: of("수강자수"), width: 0.8, align: "center" },
        note,
      ],
      { filters: [taken, ...[...ACHIEVEMENT_ONLY_SUBJECTS, PASS_ONLY_SUBJECT].map((value) => differs(subject, value)), differs(course, ACHIEVEMENT_ONLY_COURSE)], fontSize: "12px" }
    ),
    caption(`〈${ACHIEVEMENT_ONLY_SUBJECTS.join("·")}/${ACHIEVEMENT_ONLY_COURSE}〉`),
    evaluationTable([...lead, { head: "성취도", key: of("성취도"), width: 0.8, align: "center" }, note], {
      filters: [taken],
      orFilters: [...ACHIEVEMENT_ONLY_SUBJECTS.map((value) => equals(subject, value)), equals(course, ACHIEVEMENT_ONLY_COURSE)],
      fontSize: "12px",
    }),
    caption(`〈${PASS_ONLY_SUBJECT}교과〉`),
    evaluationTable([...lead, { head: "이수여부", key: of("이수여부"), width: 0.8, align: "center" }, note], { filters: [taken, equals(subject, PASS_ONLY_SUBJECT)], fontSize: "12px" }),
    // 합계는 한 번만 보인다(blocks.js 머리말). `단위수[합산]`은 문서 그리기가 평가 줄마다 셈해 둔다.
    table({ columns: [3, 1], rows: [[head("이수학점 합계"), data(evaluationPath(`${of("단위수")}[합산]`), center)]], repeat: evaluationPath(), max: 1, filters: [taken] }),
    evaluationTable(
      [
        { head: "학년", key: "학년", width: 0.7, align: "center" },
        { head: "과목", key: "과목", width: 1.6 },
        { head: "세부능력 및 특기사항", key: of("세부능력 및 특기사항"), width: 7 },
      ],
      { filters: [notEmpty(of("세부능력 및 특기사항"))] }
    ),
  ];
};

/** @returns {{ type: "print", title: string, data: object[] }} */
export const buildStandardRecordForm = () => {
  const blocks = createBlocks("std");
  const { paragraph, table, section, caption, recordTable } = blocks;
  const grade = { head: "학년", width: 0.7, align: "center" };

  const body = [
    paragraph("학교생활세부사항기록부(학교생활기록부Ⅱ)", { fontSize: "22px", fontWeight: 700, textAlign: "center" }),
    table({ columns: [1.2, 2, 1, 1.4], rows: [[head("졸업대장번호"), person("졸업대장번호", center), head("사진"), person("사진", center)]] }),
    recordTable(
      CLASSES,
      [
        { head: "학년", align: "center" },
        { head: "학과", align: "center" },
        { head: "반", align: "center" },
        { head: "번호", align: "center" },
        { head: "담임성명", width: 1.4, align: "center" },
        { head: "전공·과정(1학기)", width: 1.6, align: "center" },
        { head: "전공·과정(2학기)", width: 1.6, align: "center" },
        { head: "비고", width: 1.2 },
      ],
      { order: "학년", fontSize: "12px" }
    ),

    section("1. 인적·학적사항"),
    table({
      columns: [1, 5],
      rows: [
        [head("학생정보"), data(["성명: ", { location: archivePath(PERSON, "성명") }, "    성별: ", { location: archivePath(PERSON, "성별") }, "    생년월일: ", { location: archivePath(PERSON, "생년월일") }, "\n", "주소: ", { location: archivePath(PERSON, "주소") }])],
        [head("학적사항"), person("학적사항")],
        [head("특기사항"), person("특기사항")],
      ],
    }),

    section("2. 출결상황"),
    attendanceTable(blocks, {
      form: ATTENDANCE,
      grade: "학년",
      days: "수업일수",
      groups: ATTENDANCE_GROUPS.map((group) => ({ head: group, fieldOf: (kind) => attendanceField(group, kind) })),
      note: { head: "특기사항", field: "특기사항" },
      order: "학년",
    }),

    section("3. 수상경력"),
    recordTable(AWARDS, [{ head: "학년(학기)", align: "center" }, { head: "수상명", width: 2 }, { head: "등급(위)" }, { head: "수상연월일", width: 1.2 }, { head: "수여기관", width: 1.4 }, { head: "참가대상(참가인원)", width: 1.6 }], { order: "학년(학기)" }),

    section("4. 자격증 취득 및 국가직무능력표준 이수상황"),
    caption("〈자격증 취득상황〉"),
    recordTable(LICENSES, [{ head: "구분" }, { head: "명칭 또는 종류", width: 2 }, { head: "번호 또는 내용", width: 2 }, { head: "취득연월일", width: 1.2 }, { head: "발급기관", width: 1.5 }]),
    caption("〈국가직무능력표준 이수상황〉"),
    recordTable(
      NCS,
      [grade, { head: "학기", width: 0.7, align: "center" }, { head: "세분류", width: 1.6 }, { head: "능력단위(능력단위코드)", width: 2.4 }, { head: "이수시간", align: "center" }, { head: "원점수", align: "center" }, { head: "성취도", align: "center" }, { head: "비고", width: 1.2 }],
      { order: "학년", fontSize: "12px" }
    ),

    section("5. 학교폭력 조치상황 관리"),
    recordTable(DISCIPLINE, [grade, { head: "조치결정 일자", width: 1.6, align: "center" }, { head: "조치사항", width: 6 }], { order: "학년" }),

    section("6. 창의적 체험활동상황"),
    recordTable(ACTIVITIES, [grade, { head: "영역", width: 1.4, align: "center" }, { head: "시간", width: 0.8, align: "center" }, { head: "특기사항", width: 6 }], { order: "학년" }),
    caption("〈봉사활동실적〉"),
    recordTable(
      SERVICE,
      [
        grade,
        { head: "일자 또는 기간", width: 1.6 },
        { head: "장소 또는 주관기관명", width: 2 },
        { head: "활동내용", width: 3 },
        { head: "시간", width: 0.8, align: "center" },
        { head: "누계시간", field: "시간[누계합산]", width: 0.9, align: "center" },
      ],
      { order: "학년" }
    ),

    section("7. 교과학습발달상황"),
    ...TERMS.flatMap((term) => termBlocks(blocks, term)),

    section("8. 독서활동상황"),
    recordTable(READING, [grade, { head: "과목 또는 영역", width: 1.6 }, { head: "독서 활동 상황", width: 6 }], { order: "학년" }),

    section("9. 행동특성 및 종합의견"),
    recordTable(OPINION, [grade, { head: "행동특성 및 종합의견", width: 8 }], { order: "학년" }),
  ];
  return { type: "print", title: STANDARD_RECORD_TITLE, data: body };
};

/** @returns {object} 꾸러미 본문(templateConverter/pack.js의 옮길 모양) */
export const buildStandardPack = () => ({
  pack: STANDARD_PACK_TITLE,
  language: "ko",
  version: 1,
  formArchive: buildStandardRecordForms(),
  formEvaluation: buildStandardEvaluationItems(),
  forms: [buildStandardRecordForm()],
});
