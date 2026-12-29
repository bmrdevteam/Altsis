/**
 * Alter 검색 — 가상 표의 이름·설명·열 정의(순수 데이터).
 *
 * 표 정의를 적재(DB) 코드와 나눈 까닭: SQL 프롬프트에 들어가는 스키마가 곧 검색 비용이다.
 * DB 없이도 같은 정의로 프롬프트 크기와 모델 호출 수를 재고 시험할 수 있어야 한다
 * (eval/search/searchCost.js, 2026-12-12 검색 토큰 줄이기).
 */

const idStr = (v) => (v == null ? "" : String(v));

const PII_LABEL =
  /주민|주소|전화|연락|휴대폰|핸드폰|모바일|메일|여권|계좌|email|e-mail|mobile|phone|성명\s*\(\s*부\s*\)|성명\s*\(\s*모\s*\)|생년월일\s*\(\s*부\s*\)|생년월일\s*\(\s*모\s*\)/i;

export const isPiiArchiveLabel = (label) => PII_LABEL.test(String(label || ""));

export const archiveTableName = (label) => {
  const slug = String(label || "item")
    .trim()
    .replace(/[^\w가-힣]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 40);
  return `archive_${slug || "item"}`;
};

export const FORM_TABLE_CAP = 80;

export const FORM_SKIP_FIELD_TYPES = new Set([
  "content",
  "docResponse",
  "aiChat",
  "file",
  "userSelect",
  "approval",
  "circulation",
  "signature",
  "drawing",
  "location",
]);

export const FORM_RESERVED_COLUMNS = new Set([
  "id",
  "form_id",
  "form_title",
  "respondent_id",
  "respondent_login",
  "respondent_name",
  "submitted_at",
  "answers_json",
]);

/** Agent search drops these so it cannot read another teacher's submissions. */
export const isSubmissionSearchTable = (name) => {
  const text = String(name || "");
  return text === "forms" || text === "form_rows" || text.startsWith("form_");
};

export const formTableName = (title) => {
  const slug = String(title || "item")
    .trim()
    .replace(/[^\w가-힣]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 40);
  return `form_${slug || "item"}`;
};

export const formAnswerColumns = (fields) => {
  const cols = [];
  const seen = new Set();
  for (const field of fields || []) {
    if (FORM_SKIP_FIELD_TYPES.has(field?.type)) continue;
    const label = String(field?.label || "").trim();
    if (!label || isPiiArchiveLabel(label) || FORM_RESERVED_COLUMNS.has(label)) {
      continue;
    }
    let name = label;
    if (seen.has(name)) {
      let n = 2;
      while (seen.has(`${name}_${n}`)) n += 1;
      name = `${name}_${n}`;
    }
    seen.add(name);
    const options = (Array.isArray(field.options) ? field.options : [])
      .map((o) => String(o || "").trim())
      .filter(Boolean)
      .slice(0, 16);
    cols.push({
      name,
      fieldId: idStr(field._id),
      type: "TEXT",
      comment: options.length
        ? `활동 항목(선택: ${options.join(", ")})`
        : field.type || "field",
      options,
    });
  }
  return cols;
};

export const sqlIdent = (name) =>
  /^[A-Za-z_][A-Za-z0-9_]*$/.test(name)
    ? name
    : `"${String(name).replace(/"/g, '""')}"`;

export const tableDdl = (name, columns) =>
  `CREATE TABLE ${sqlIdent(name)} (\n  ${columns
    .map((c) => `${sqlIdent(c.name)} ${c.type || "TEXT"} -- ${c.comment || ""}`)
    .join(",\n  ")}\n);`;

/**
 * 표 하나: 이름·설명·열·DDL과 (있으면) 적재·세기 함수.
 * scope: 이 사용자에게 표의 일부 행만 보일 때 그 범위(예: 담당 수업의 수강만). 결과마다 알린다(#900).
 */
export const searchTableSpec = (name, description, columns, load, count, { scope = "" } = {}) => ({
  name,
  description: scope ? `${description} ${scopeDescription(scope)}` : description,
  columns,
  ddl: tableDdl(name, columns),
  load,
  count,
  ...(scope ? { scope } : {}),
});

/**
 * 수강 표가 보여 주는 범위. 관리자는 학기 전체라 없음.
 * 2026-12-13 #900: 교사가 다른 교사 수업의 수강생 수를 수강 표로 세어 「0명」이라 답했다. 수업 표의 수강 인원은 17이었다.
 */
export const enrollmentScope = ({ staff = false, role = "" } = {}) => {
  if (staff) return "";
  return role === "teacher" ? "내가 개설했거나 멘토인 수업의 수강만 있음" : "내 수강만 있음";
};

const scopeDescription = (scope) =>
  `이 사용자에게 보이는 범위: ${scope}(학기 전체 아님). 수업별 수강생 수는 syllabi.student_count(그 수업 전체 인원)를 쓰세요.`;

/** 결과가 범위가 좁은 표를 읽었을 때 답에 붙일 사실. */
export const scopeNote = (spec) =>
  `${spec.name} 표 범위: ${spec.scope}(학기 전체 아님). 이 결과를 학교 전체 수치로 말하지 말고 이 범위를 밝히세요.`;

export const REGISTRATIONS_TABLE = {
  name: "registrations",
  description: "학기 등록(학생·교사). 학생은 본인과 교사 목록만 보입니다.",
  columns: [
    { name: "id", type: "TEXT", comment: "등록 id" },
    { name: "user_id", type: "TEXT", comment: "사용자 id" },
    { name: "user_id_login", type: "TEXT", comment: "로그인 아이디" },
    { name: "user_name", type: "TEXT", comment: "이름" },
    { name: "role", type: "TEXT", comment: "학기 역할 student|teacher" },
    { name: "account_grade", type: "TEXT", comment: "계정 등급 관리자|매니저|멤버(관리자에게만 채움). 권한을 물으면 role과 함께 말하세요" },
    { name: "grade", type: "TEXT", comment: "학년(이 뷰에 있는 값 그대로)" },
    { name: "group_name", type: "TEXT", comment: "그룹" },
    { name: "homeroom_teacher", type: "TEXT", comment: "담임" },
    { name: "sub_teacher", type: "TEXT", comment: "부담임" },
    { name: "season_id", type: "TEXT", comment: "학기 id" },
    { name: "year", type: "TEXT", comment: "학년도" },
    { name: "term", type: "TEXT", comment: "학기" },
    { name: "school_name", type: "TEXT", comment: "학교명" },
  ],
};

export const SYLLABI_TABLE = {
  name: "syllabi",
  description: "수업(강의계획서) 목록. 본문 info는 포함하지 않습니다. 수업별 수강생 수는 student_count입니다. 어느 학생·학년이 듣는지는 enrollments(student_grade)입니다.",
  columns: [
    { name: "id", type: "TEXT", comment: "수업 id" },
    { name: "class_title", type: "TEXT", comment: "수업명" },
    { name: "subject", type: "TEXT", comment: "교과" },
    { name: "classroom", type: "TEXT", comment: "강의실" },
    { name: "time", type: "TEXT", comment: "수업 시간(요일·교시·시각, 예: 화2 09:50~10:35)" },
    { name: "point", type: "REAL", comment: "학점" },
    { name: "student_limit", type: "REAL", comment: "정원" },
    { name: "student_count", type: "REAL", comment: "수강 인원(그 수업 전체, 권한과 무관)" },
    { name: "creator_name", type: "TEXT", comment: "개설자" },
    { name: "teachers", type: "TEXT", comment: "멘토(쉼표 구분)" },
    { name: "is_mine", type: "INTEGER", comment: "내가 개설했거나 멘토인 수업이면 1" },
    { name: "season_id", type: "TEXT", comment: "학기 id" },
    { name: "year", type: "TEXT", comment: "학년도" },
    { name: "term", type: "TEXT", comment: "학기" },
    { name: "school_name", type: "TEXT", comment: "학교명" },
  ],
};

/** 수업 시간 칸 글: 「화2 09:50~10:35, 목4 11:25~12:10」. 다른 교사 수업 시간을 물으면 검색이 시간을 못 줬다(#2642). */
export const syllabusTimeText = (blocks) =>
  (Array.isArray(blocks) ? blocks : [])
    .map((b) => [b?.label || `${b?.day || ""}`, b?.start && b?.end ? `${b.start}~${b.end}` : ""].filter(Boolean).join(" "))
    .filter(Boolean)
    .join(", ");

export const ENROLLMENTS_TABLE = {
  name: "enrollments",
  description:
    "수강 1건(학생 1명이 아님). 학생은 본인, 교사는 담당 수업, 관리자는 학기 전체. 평가 본문은 enrollment_evaluations.",
  columns: [
    { name: "id", type: "TEXT", comment: "수강 id" },
    { name: "syllabus_id", type: "TEXT", comment: "수업 id" },
    { name: "class_title", type: "TEXT", comment: "수업명" },
    { name: "subject", type: "TEXT", comment: "교과" },
    { name: "student_id", type: "TEXT", comment: "학생 id" },
    { name: "student_login", type: "TEXT", comment: "학생 아이디" },
    { name: "student_name", type: "TEXT", comment: "학생 이름" },
    { name: "student_grade", type: "TEXT", comment: "학년" },
    { name: "point", type: "REAL", comment: "학점" },
    { name: "classroom", type: "TEXT", comment: "강의실" },
    { name: "teachers", type: "TEXT", comment: "멘토" },
    { name: "is_mine", type: "INTEGER", comment: "내가 개설했거나 멘토인 수업의 수강이면 1" },
    { name: "has_evaluation", type: "INTEGER", comment: "평가 유무 1/0" },
    { name: "season_id", type: "TEXT", comment: "학기 id" },
    { name: "year", type: "TEXT", comment: "학년도" },
    { name: "term", type: "TEXT", comment: "학기" },
  ],
};

export const EVALUATIONS_TABLE = {
  name: "enrollment_evaluations",
  description:
    "수강 평가 1건(학생 1명이 아님). 평가 항목은 한글 열. 학생 수는 COUNT(DISTINCT student_id). 비담당 교사·학생 비공개 항목은 없습니다.",
};

/** 평가 표 열: 고정 열 사이에 학기 평가 양식의 항목 열을 펼친다. */
export const evaluationTableColumns = (evalColumns = []) => [
  { name: "id", type: "TEXT", comment: "수강 id" },
  { name: "syllabus_id", type: "TEXT", comment: "수업 id" },
  { name: "class_title", type: "TEXT", comment: "수업명" },
  { name: "student_id", type: "TEXT", comment: "학생 id" },
  { name: "student_login", type: "TEXT", comment: "학생 아이디" },
  { name: "student_name", type: "TEXT", comment: "학생 이름" },
  { name: "student_grade", type: "TEXT", comment: "학년" },
  ...(evalColumns || []).map((c) => ({ name: c.name, type: c.type, comment: c.comment })),
  { name: "evaluation_json", type: "TEXT", comment: "양식에 없는 잔여 평가 JSON" },
  { name: "season_id", type: "TEXT", comment: "학기 id" },
  { name: "year", type: "TEXT", comment: "학년도" },
  { name: "term", type: "TEXT", comment: "학기" },
];

const ASCII_COLUMN = /^[a-z][a-z0-9_]*$/;

/** 열 설명에서 머리 이름으로 쓸 앞부분. 괄호·마침표 앞까지, 선택지 목록(a|b) 낱말은 빼고, 짧을 때만. */
const shortComment = (comment) => {
  const head = String(comment || "")
    .split(/[(.]/)[0]
    .replace(/\s*\S*\|.*$/, "")
    .trim();
  return head && head.length <= 16 ? head : "";
};

/**
 * 에이전트에 넘기는 검색 결과 표의 머리 이름(#1180).
 * 2026-12-15 #1180: 학생 기록 표의 user_id·user_login이 결과 표 머리로 넘어가 Alter가 기록 항목의 「칸 이름」이라고 답했다.
 * 영문 열 이름은 검색 SQL용 이름일 뿐이라, 쓰인 표의 열 설명(한글)으로 바꿔 보인다. 한글 열(학생 기록의 칸 등)과 SQL 별칭은 그대로.
 * 한 결과 안에서 같은 머리가 둘 생기면 둘 다 영문 이름으로 둔다(어느 열인지 흐려지지 않게).
 */
export const resultHeader = (specs = [], columns = []) => {
  const known = new Map();
  for (const spec of specs || []) {
    for (const col of spec?.columns || []) {
      const name = String(col?.name || "");
      if (!ASCII_COLUMN.test(name) || known.has(name)) continue;
      const label = shortComment(col.comment);
      if (label) known.set(name, label);
    }
  }
  const picked = (columns || []).map((c) => known.get(String(c)) || "");
  const seen = new Map();
  for (const label of picked) if (label) seen.set(label, (seen.get(label) || 0) + 1);
  const taken = new Set((columns || []).map(String));
  const header = new Map();
  (columns || []).forEach((c, i) => {
    const label = picked[i];
    if (label && seen.get(label) === 1 && !taken.has(label)) header.set(String(c), label);
  });
  return (c) => header.get(String(c)) || c;
};

export const archiveTableDescription = (label) =>
  `학생 기록 「${label}」. 한 행은 값이 든 기록 1건, 기록 없는 학생은 행 없음. 주민번호·주소·연락처 필드는 제외.`;

/** 학생 기록 표 열. 개인정보 라벨은 뺀다. */
export const archiveTableColumns = (item) => [
  { name: "user_id", type: "TEXT", comment: "학생 id" },
  { name: "user_login", type: "TEXT", comment: "로그인 아이디" },
  { name: "user_name", type: "TEXT", comment: "이름" },
  { name: "grade", type: "TEXT", comment: "학년" },
  ...(item?.fields || [])
    .filter((f) => f?.label && !isPiiArchiveLabel(f.label))
    .map((f) => ({ name: f.label, type: "TEXT", comment: f.type || "field" })),
  ...(item?.dataType === "array"
    ? [
        { name: "entry_index", type: "REAL", comment: "배열 항목 순번(1부터)" },
        { name: "entries_json", type: "TEXT", comment: "이 항목 원문(JSON, 일부)" },
      ]
    : []),
];

export const formTableDescription = (title) =>
  `보드 활동 「${title}」 응답. 한 행은 제출 1건. 항목 집계는 한글 열.`;

/** 활동 응답 표 열: 고정 열 + 응답 항목 열 + 잔여 JSON. */
export const formTableColumns = (fieldColumns = []) => [
  { name: "id", type: "TEXT", comment: "행 id" },
  { name: "form_id", type: "TEXT", comment: "양식 id" },
  { name: "form_title", type: "TEXT", comment: "양식 제목" },
  { name: "respondent_id", type: "TEXT", comment: "응답자 id" },
  { name: "respondent_login", type: "TEXT", comment: "응답자 아이디" },
  { name: "respondent_name", type: "TEXT", comment: "응답자 이름" },
  { name: "submitted_at", type: "TEXT", comment: "제출 시각" },
  ...(fieldColumns || []).map((c) => ({ name: c.name, type: c.type, comment: c.comment })),
  { name: "answers_json", type: "TEXT", comment: "펼치지 않은 잔여 응답 JSON" },
];

export const FORMS_TABLE = {
  name: "forms",
  description: "멤버인 보드의 활동 양식(답 받는 신청서·설문) 목록. 관리자 양식은 admin_forms 표(종류 없이 「양식」만 물으면 두 표 다). 항목별 집계는 form_* 표를 쓰세요.",
  columns: [
    { name: "id", type: "TEXT", comment: "양식 id" },
    { name: "board_id", type: "TEXT", comment: "보드 id" },
    { name: "board_name", type: "TEXT", comment: "보드 이름" },
    { name: "title", type: "TEXT", comment: "제목" },
    { name: "description", type: "TEXT", comment: "설명 일부" },
    { name: "created_at", type: "TEXT", comment: "만든 시각(한국)" },
    { name: "question_count", type: "INTEGER", comment: "질문 수(안내 글 제외)" },
    { name: "is_draft", type: "INTEGER", comment: "비공개 1/0" },
    { name: "quiz_mode", type: "INTEGER", comment: "퀴즈 1/0" },
    { name: "assessment_mode", type: "INTEGER", comment: "평가 모드 1/0" },
    { name: "close_at", type: "TEXT", comment: "마감" },
  ],
};

export const FORM_ROWS_TABLE = {
  name: "form_rows",
  description:
    "모든 활동 응답 요약(필드 열 없음). 항목 집계는 form_* 표를 쓰세요. 전체 보기 권한이 없으면 본인 행만.",
  columns: [
    { name: "id", type: "TEXT", comment: "행 id" },
    { name: "form_id", type: "TEXT", comment: "양식 id" },
    { name: "form_title", type: "TEXT", comment: "양식 제목" },
    { name: "respondent_id", type: "TEXT", comment: "응답자 id" },
    { name: "respondent_login", type: "TEXT", comment: "응답자 아이디" },
    { name: "respondent_name", type: "TEXT", comment: "응답자 이름" },
    { name: "submitted_at", type: "TEXT", comment: "제출 시각" },
    { name: "answers_json", type: "TEXT", comment: "응답 JSON" },
  ],
};

export const CALENDAR_TABLE = {
  name: "calendar_events",
  description: "학교 일정 + 본인 개인 일정.",
  columns: [
    { name: "id", type: "TEXT", comment: "일정 id" },
    { name: "title", type: "TEXT", comment: "제목" },
    { name: "description", type: "TEXT", comment: "설명" },
    { name: "start", type: "TEXT", comment: "시작 시각(한국). 종일이면 날짜만" },
    { name: "end", type: "TEXT", comment: "종료 시각(한국). 종일이면 날짜만" },
    { name: "is_all_day", type: "INTEGER", comment: "종일 1/0" },
    { name: "scope", type: "TEXT", comment: "school|personal" },
    { name: "source_type", type: "TEXT", comment: "출처" },
  ],
};

export const BOARDS_TABLE = {
  name: "boards",
  description: "보드 목록 화면과 같은 보드만(이번 학기, 내가 구성원).",
  columns: [
    { name: "id", type: "TEXT", comment: "보드 id(주소 /boards/<id>, 주소를 물으면 고름)" },
    { name: "name", type: "TEXT", comment: "이름" },
    { name: "description", type: "TEXT", comment: "설명" },
    { name: "scope", type: "TEXT", comment: "school|season" },
    { name: "is_default", type: "INTEGER", comment: "공지 보드 1/0" },
    { name: "post_count", type: "REAL", comment: "글 수" },
  ],
};

export const POSTS_TABLE = {
  name: "posts",
  description: "멤버 보드의 글. 본문은 일부만. 채팅·DM은 없습니다.",
  columns: [
    { name: "id", type: "TEXT", comment: "글 id" },
    { name: "board_id", type: "TEXT", comment: "보드 id" },
    { name: "board_name", type: "TEXT", comment: "보드 이름" },
    { name: "title", type: "TEXT", comment: "제목" },
    { name: "author_name", type: "TEXT", comment: "작성자" },
    { name: "content", type: "TEXT", comment: "본문 일부" },
    { name: "created_at", type: "TEXT", comment: "작성 시각" },
    { name: "is_pinned", type: "INTEGER", comment: "고정 1/0" },
    { name: "post_type", type: "TEXT", comment: "general|survey" },
  ],
};

/** 정의를 표 하나로. load·count는 카탈로그가 넣고, 비용 측정은 비워 둔다. */
export const fixedSpec = (table, load, count) =>
  searchTableSpec(table.name, table.description, table.columns, load, count);

/** 프롬프트에 넣는 스키마 글. 표마다 설명 한 줄과 DDL. */
export const formatCatalogDdl = (specs) =>
  (specs || []).map((s) => `-- ${s.description}\n${s.ddl}`).join("\n\n");
