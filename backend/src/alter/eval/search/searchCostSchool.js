/**
 * 검색 비용 측정용 가짜 학교. 이름은 모두 지어낸 것이다.
 *
 * 표 정의는 실제 카탈로그와 같은 alterSearchTables를 쓴다. 그래서 프롬프트에 실리는 DDL 글이
 * 운영과 같은 모양이고, 크기만 학교 규모에 따라 달라진다.
 * - small: 햇살중 규모(평가 열 3, 학생 기록 2, 활동 양식 5)
 * - large: 기록·활동이 많은 학교(평가 열 6, 학생 기록 8, 활동 양식 60)
 */

import {
  BOARDS_TABLE,
  CALENDAR_TABLE,
  ENROLLMENTS_TABLE,
  EVALUATIONS_TABLE,
  FORM_ROWS_TABLE,
  FORMS_TABLE,
  POSTS_TABLE,
  REGISTRATIONS_TABLE,
  SYLLABI_TABLE,
  archiveTableColumns,
  archiveTableDescription,
  archiveTableName,
  evaluationTableColumns,
  fixedSpec,
  formAnswerColumns,
  formTableColumns,
  formTableDescription,
  formTableName,
  isSubmissionSearchTable,
  searchTableSpec,
} from "../../../services/alterSearchTables.js";
import { evalColumnsFromItems } from "../../../services/alterSearchPeek.js";

const FAMILY = ["김", "이", "박", "최", "정", "강", "조", "윤", "장", "임"];
const GIVEN = ["가람", "나래", "다온", "라온", "마루", "바다", "사랑", "아름", "자람", "하늘", "한결", "누리"];
const fakeName = (i) => `${FAMILY[i % FAMILY.length]}${GIVEN[Math.floor(i / FAMILY.length) % GIVEN.length]}${i >= 120 ? i : ""}`;

const CLASSES = ["공통 수학", "공통 국어", "통합 과학", "한국사", "영어 회화", "정보", "체육", "음악 감상"];

const EVAL_ITEMS = {
  small: [
    { label: "성취도", options: ["A", "B", "C", "D", "E"] },
    { label: "원점수" },
    { label: "세부능력" },
  ],
  large: [
    { label: "성취도", options: ["A", "B", "C", "D", "E", "P", "F"] },
    { label: "원점수" },
    { label: "과목평균" },
    { label: "석차등급", options: ["1", "2", "3", "4", "5", "6", "7", "8", "9"] },
    { label: "세부능력및특기사항" },
    { label: "출결", options: ["개근", "정근", "결석 있음"] },
  ],
};

const ARCHIVES_SMALL = [
  {
    label: "인적사항",
    dataType: "object",
    fields: [{ label: "성별" }, { label: "생년월일" }, { label: "주소" }, { label: "보호자 연락처" }],
  },
  {
    label: "봉사활동",
    dataType: "array",
    fields: [{ label: "날짜" }, { label: "활동명" }, { label: "시간" }, { label: "기관" }],
  },
];

const ARCHIVE_EXTRA = ["상담기록", "진로희망", "수상경력", "출결상황", "독서활동", "자율활동", "동아리활동"];

const ARCHIVES_LARGE = [
  {
    ...ARCHIVES_SMALL[0],
    fields: [...ARCHIVES_SMALL[0].fields, { label: "학적상태" }, { label: "입학일" }, { label: "출신학교" }, { label: "기숙사" }],
  },
  ARCHIVES_SMALL[1],
  ...ARCHIVE_EXTRA.slice(0, 6).map((label) => ({
    label,
    dataType: "array",
    fields: ["날짜", "내용", "담당", "구분", "비고", "학기", "시간", "결과"].map((f) => ({ label: f })),
  })),
];

const FORM_TOPICS = [
  "컴퓨터 신청",
  "현장체험 신청",
  "방과후 수강 신청",
  "급식 만족도 설문",
  "동아리 가입 신청",
  "도서 대출 신청",
  "진로 상담 신청",
  "기숙사 외박 신청",
  "체육대회 종목 신청",
  "학부모 상담 희망",
];

const formFields = (topic, i) => [
  { label: topic.split(" ")[0], type: "radio", options: ["신청", "미신청"] },
  { label: "희망 날짜", type: "date" },
  { label: "사유", type: "text" },
  { label: "만족도", type: "radio", options: ["매우 만족", "만족", "보통", "불만족"] },
  { label: `세부 항목 ${i}`, type: "checkbox", options: ["가", "나", "다", "라"] },
  { label: "비고", type: "text" },
];

const formsFor = (size) => {
  const count = size === "large" ? 60 : 5;
  return Array.from({ length: count }, (_, i) => {
    const topic = FORM_TOPICS[i % FORM_TOPICS.length];
    const title = i < FORM_TOPICS.length ? topic : `${topic} ${Math.floor(i / FORM_TOPICS.length) + 1}차`;
    return { id: `form${i}`, title, fields: formFields(topic, i).slice(0, size === "large" ? 6 : 4) };
  });
};

const rowsOf = (n, make) => Array.from({ length: n }, (_, i) => make(i));

/**
 * @param {"small"|"large"} size
 */
export const buildCostSchool = (size = "small") => {
  const students = size === "large" ? 300 : 60;
  const season = { year: "2026학년도", term: "2쿼터" };
  const evalColumns = evalColumnsFromItems(EVAL_ITEMS[size]);
  const archives = size === "large" ? ARCHIVES_LARGE : ARCHIVES_SMALL;
  const forms = formsFor(size);

  const regRows = rowsOf(students, (i) => ({
    id: `r${i}`,
    user_id: `u${i}`,
    user_id_login: `s${i}`,
    user_name: fakeName(i),
    role: "student",
    grade: String((i % 3) + 1),
    group_name: `${(i % 3) + 1}-${(i % 4) + 1}`,
    homeroom_teacher: "담임",
    sub_teacher: "",
    season_id: "season",
    year: season.year,
    term: season.term,
    school_name: "시험용 학교",
  }));
  const enrollRows = [];
  regRows.forEach((r, i) => {
    for (let k = 0; k < 4; k += 1) {
      const c = (i + k) % CLASSES.length;
      enrollRows.push({
        id: `e${i}_${k}`,
        syllabus_id: `c${c}`,
        class_title: CLASSES[c],
        subject: CLASSES[c].split(" ").pop(),
        student_id: r.user_id,
        student_login: r.user_id_login,
        student_name: r.user_name,
        student_grade: r.grade,
        point: 2,
        classroom: `${c + 1}01`,
        teachers: c === 0 ? "나교사" : "다른교사",
        is_mine: c === 0 ? 1 : 0,
        has_evaluation: 1,
        season_id: "season",
        year: season.year,
        term: season.term,
      });
    }
  });
  const evalRows = enrollRows.map((e, i) => ({
    ...e,
    성취도: "ABCDE"[i % 5],
    원점수: String(60 + (i % 40)),
    evaluation_json: "{}",
  }));
  const archiveRows = new Map();
  const specs = [
    fixedSpec(REGISTRATIONS_TABLE),
    fixedSpec(SYLLABI_TABLE),
    fixedSpec(ENROLLMENTS_TABLE),
    searchTableSpec(EVALUATIONS_TABLE.name, EVALUATIONS_TABLE.description, evaluationTableColumns(evalColumns)),
  ];
  const rowsByTable = new Map([
    ["registrations", regRows],
    ["syllabi", CLASSES.map((t, c) => ({ id: `c${c}`, class_title: t, is_mine: c === 0 ? 1 : 0, student_count: 30 }))],
    ["enrollments", enrollRows],
    ["enrollment_evaluations", evalRows],
  ]);
  for (const item of archives) {
    const name = archiveTableName(item.label);
    specs.push(searchTableSpec(name, archiveTableDescription(item.label), archiveTableColumns(item)));
    const rows =
      item.label === "인적사항"
        ? regRows.map((r, i) => ({ user_id: r.user_id, user_login: r.user_id_login, user_name: r.user_name, grade: r.grade, 성별: i % 2 ? "여" : "남" }))
        : regRows.slice(0, 40).map((r, i) => ({ user_id: r.user_id, user_login: r.user_id_login, user_name: r.user_name, grade: r.grade, 시간: String((i % 5) + 1), 활동명: "환경 정화" }));
    rowsByTable.set(name, rows);
    archiveRows.set(name, rows);
  }
  const formTables = [];
  for (const form of forms) {
    const name = formTableName(form.title);
    const fieldColumns = formAnswerColumns(form.fields);
    formTables.push({ name, title: form.title, columns: fieldColumns.map((c) => ({ name: c.name, options: c.options })) });
    specs.push(searchTableSpec(name, formTableDescription(form.title), formTableColumns(fieldColumns)));
    rowsByTable.set(
      name,
      regRows.slice(0, 50).map((r, i) => ({
        id: `${name}_${i}`,
        form_title: form.title,
        respondent_id: r.user_id,
        respondent_name: r.user_name,
        [fieldColumns[0].name]: i % 3 ? "신청" : "미신청",
      }))
    );
  }
  for (const t of [FORMS_TABLE, FORM_ROWS_TABLE, CALENDAR_TABLE, BOARDS_TABLE, POSTS_TABLE]) {
    specs.push(fixedSpec(t));
    rowsByTable.set(t.name, []);
  }
  rowsByTable.set(
    "forms",
    forms.map((f) => ({ id: f.id, title: f.title, board_name: "학년 보드" }))
  );

  const peek = {
    count: regRows.length + 12,
    grades: ["1", "2", "3"],
    studentGrades: ["1", "2", "3"],
    years: [season.year],
    terms: [season.term],
    roles: ["student", "teacher"],
    evalColumns,
  };

  return {
    size,
    season,
    /** 실제 buildSearchCatalog와 같은 모양. */
    buildSearchCatalog: async ({ omitSubmissionTables = false } = {}) => ({
      seasonIds: ["season"],
      specs: omitSubmissionTables ? specs.filter((s) => !isSubmissionSearchTable(s.name)) : specs,
      evalColumns,
      formTables: omitSubmissionTables ? [] : formTables,
      overflowFormTitles: [],
    }),
    peekSearchSchema: async ({ formTables: ft = [], overflowFormTitles = [] } = {}) => ({
      ...peek,
      formTables: ft,
      overflowFormTitles,
    }),
    loadCatalogTables: async (allSpecs, names) =>
      allSpecs
        .filter((s) => names.includes(s.name))
        .map((s) => ({
          name: s.name,
          columns: s.columns.map((c) => c.name),
          rows: rowsByTable.get(s.name) || [],
          truncated: false,
        })),
    countCatalogTable: async (s) => (rowsByTable.get(s.name) || []).length,
    rowsByTable,
  };
};
