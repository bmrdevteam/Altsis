/**
 * Alter 검색 — 질문에 필요한 표만 골라 SQL 프롬프트를 줄인다.
 *
 * 100건 테스트에서 검색 1건이 평균 약 5만 토큰이었다. 기록·활동 양식 표가 많은 학교는
 * 매 호출마다 모든 표의 DDL이 프롬프트에 들어간다. 기본 표(등록·수업·수강)는 늘 넣고,
 * 나머지는 질문의 낱말이 표의 주제나 제목과 맞을 때만 넣는다.
 * 고르지 않은 표는 이름만 알리고, 모델이 쓰면 그 표의 DDL만 더해 다시 묻는다.
 */

import { readSqlShape } from "./alterSearchSqlShape.js";
import { SEARCH_TABLE_ROW_CAP } from "./alterSearchSql.js";

/** 어떤 질문에도 넣는 표. 작고, 대부분의 질문이 여기서 끝난다. */
const CORE_TABLES = new Set(["registrations", "syllabi", "enrollments"]);

/** 고정 표 → 질문에 이 낱말이 있으면 넣는다. */
const TOPIC_WORDS = {
  enrollment_evaluations: /평가|점수|성적|등급|평균|이수|학점|채점|성취/,
  forms: /활동|양식|응답|제출|설문|신청/,
  form_rows: /활동|양식|응답|제출|설문|신청/,
  calendar_events: /일정|행사|휴일|방학|캘린더|달력|날짜/,
  boards: /보드|게시판/,
  posts: /보드|게시|글|공지/,
};

/** 동적 표(archive_*, form_*)의 주제 낱말. */
const ARCHIVE_WORDS = /기록|상담|생활|출결|봉사|수상|진로|성별|남녀|남학생|여학생|생년|생일|인적/;
const FORM_WORDS = /활동|양식|응답|제출|설문|신청/;

/** 「제목」 안의 낱말 중 두 글자 이상. */
const titleTokens = (description) => {
  const match = String(description || "").match(/「([^」]+)」/);
  if (!match) return [];
  return match[1]
    .split(/[\s_/·,()[\]-]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
};

const mentionsTitle = (question, spec) =>
  titleTokens(spec.description).some((token) => question.includes(token));

/** 활동 표가 이보다 적으면 모두 넣는다. 많으면 제목·항목 낱말이 맞는 표만(나머지는 이름 목록으로). */
const FORM_ALL_LIMIT = 6;
const FORM_PICK_CAP = 6;

const FIXED_FORM_COLUMNS = new Set([
  "id",
  "form_id",
  "form_title",
  "respondent_id",
  "respondent_login",
  "respondent_name",
  "submitted_at",
  "answers_json",
]);

/** 활동 표의 낱말: 제목 낱말 + 항목 열 이름. */
const formTokens = (spec) => {
  const tokens = new Set(titleTokens(spec.description));
  for (const col of spec.columns || []) {
    const name = String(col?.name || "").trim();
    if (!name || FIXED_FORM_COLUMNS.has(name)) continue;
    for (const token of name.split(/[\s_/·,()[\]-]+/)) {
      if (token.length >= 2) tokens.add(token);
    }
  }
  return [...tokens];
};

/**
 * 질문 낱말과 맞는 활동 표를 점수순으로. 흔한 낱말(신청·제출 등 여러 표에 있는 낱말)은 가볍게 센다.
 * 2026-12-12: 전에는 "신청" 한 낱말에 활동 표 전부(최대 80개)의 DDL이 프롬프트에 들어갔다.
 */
const rankFormTables = (question, formSpecs) => {
  const tokensBySpec = formSpecs.map((spec) => formTokens(spec));
  const df = new Map();
  for (const tokens of tokensBySpec) {
    for (const token of tokens) df.set(token, (df.get(token) || 0) + 1);
  }
  const scored = formSpecs
    .map((spec, i) => ({
      spec,
      score: tokensBySpec[i]
        .filter((token) => question.includes(token))
        .reduce((sum, token) => sum + 1 / df.get(token), 0),
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  if (!scored.length) return [];
  const best = scored[0].score;
  return scored
    .filter((row) => row.score >= best / 2)
    .slice(0, FORM_PICK_CAP)
    .map((row) => row.spec);
};

/**
 * 질문이 이 표의 한글 열 이름(평가 항목·기록 항목)을 말하는가. 예: "성취도 분포" → enrollment_evaluations.
 * 전에는 값 힌트가 평가 열을 늘 실어 모델이 표를 몰라도 썼다. 값 힌트를 줄였으니 열 이름으로 표를 고른다.
 */
const mentionsColumn = (question, spec) =>
  (spec.columns || []).some((col) => {
    const name = String(col?.name || "").trim();
    return /[가-힣]/.test(name) && name.length >= 2 && question.includes(name);
  });

const GENDER_WORDS = /성별|남녀|남학생|여학생/;

const questionWords = (question) =>
  String(question || "")
    .split(/[\s,.?!·()「」"']+/)
    .map((w) => w.replace(/(의|은|는|이|가|을|를|에|도|만|별)$/, ""))
    .filter((w) => w.length >= 2);

/**
 * 학생 기록 표 고르기. 제목이 맞는 기록(「봉사활동」 ← "봉사")이 있으면 그것만, 성별 질문은 성별 열이 있는 기록만,
 * 주제 낱말만 있으면 모두. 2026-12-12: 전에는 "봉사" 한 낱말에 기록 표 전부가 실렸다.
 */
const pickArchiveTables = (question, archiveSpecs) => {
  const words = questionWords(question);
  const byTitle = archiveSpecs.filter(
    (spec) =>
      mentionsTitle(question, spec) ||
      titleTokens(spec.description).some((token) => words.some((w) => token.includes(w)))
  );
  const byColumn = archiveSpecs.filter((spec) => mentionsColumn(question, spec));
  const byGender = GENDER_WORDS.test(question)
    ? archiveSpecs.filter((spec) => (spec.columns || []).some((c) => /성별/.test(String(c?.name || ""))))
    : [];
  const specific = new Set([...byTitle, ...byGender]);
  if (specific.size) return [...specific];
  if (byColumn.length) return byColumn;
  return ARCHIVE_WORDS.test(question) ? archiveSpecs : [];
};

/** 질문이 이 표를 필요로 하는가. 알 수 없는 표는 넣는다(빠뜨리는 쪽보다 비용이 낫다). */
const wantsTable = (question, spec) => {
  const name = String(spec?.name || "");
  if (CORE_TABLES.has(name)) return true;
  if (name === "enrollment_evaluations") return TOPIC_WORDS[name].test(question) || mentionsColumn(question, spec);
  if (TOPIC_WORDS[name]) return TOPIC_WORDS[name].test(question);
  if (name.startsWith("archive_")) return false;
  if (name.startsWith("form_")) return false;
  return true;
};

/**
 * 질문에 필요한 표만 고른다. 표 이름을 질문이 직접 말하면 그 표도 넣는다.
 * 고르지 않은 표는 hidden으로 돌려준다. 호출부는 이름·제목 한 줄씩만 알리고,
 * 모델이 그 표를 쓰면 그 표의 DDL만 더해 다시 묻는다.
 * @param {Array<{ name: string, description?: string, columns?: object[] }>} specs
 * @param {string} message
 * @returns {{ specs: object[], narrowed: boolean, hidden: object[] }}
 */
export const pickSearchSpecs = (specs, message) => {
  const question = String(message || "");
  const all = Array.isArray(specs) ? specs : [];
  const formSpecs = all.filter((spec) => String(spec?.name || "").startsWith("form_"));
  const archiveSpecs = all.filter((spec) => String(spec?.name || "").startsWith("archive_"));
  const pickedArchives = new Set(pickArchiveTables(question, archiveSpecs));
  const pickedForms = new Set(
    formSpecs.length <= FORM_ALL_LIMIT
      ? FORM_WORDS.test(question)
        ? formSpecs
        : formSpecs.filter((spec) => mentionsTitle(question, spec))
      : rankFormTables(question, formSpecs)
  );
  const picked = all.filter(
    (spec) =>
      wantsTable(question, spec) ||
      pickedForms.has(spec) ||
      pickedArchives.has(spec) ||
      question.includes(spec.name)
  );
  const pickedSet = new Set(picked);
  return {
    specs: picked,
    narrowed: picked.length < all.length,
    hidden: all.filter((spec) => !pickedSet.has(spec)),
  };
};

const BOARD_SIDE = new Set(["posts", "boards", "admin_forms"]);
/**
 * 양식·활동을 물었는데 보드 활동 표(forms·form_*)를 보지 않은 검색이면 그 사실 한 줄(#1873 72R: 보드 목록 화면에서
 * 「글과 양식」을 물으니 posts·admin_forms만 보고 「양식 0개」라 답함). 답이 보지 않은 표를 「없다」로 말하지 않게.
 * @returns {string[]}
 */
export const missedFormsNote = (question, tables = []) => {
  if (!TOPIC_WORDS.forms.test(String(question || ""))) return [];
  // 보드 글·보드·관리자 양식만 본 검색일 때만(수강 신청처럼 다른 표가 답한 말은 아님).
  if (!(tables || []).length || !tables.every((name) => BOARD_SIDE.has(name))) return [];
  return ["이 검색은 보드 활동(신청서·설문) 표 forms를 보지 않았습니다. 활동이 없다고 말하지 말고, forms 표로 한 번 더 찾으세요."];
};

/** 칸 설명의 첫 낱말(「학년(이 뷰에 있는 값 그대로)」→「학년」). */
const commentWord = (col) => String(col?.comment || "").split(/[(\s,/]/)[0];
const askedWords = (question, spec) => (spec.columns || []).map(commentWord).filter((word) => word.length >= 2 && question.includes(word));
const isFixedTable = (spec) => !/^(form_|archive_)/.test(String(spec?.name || ""));

/**
 * 질문의 말이 칸 설명에 있는 표를 이 검색이 읽지 않았으면 한 줄(#2646 92R: 「2학년 학생들이 듣는 수업」에 수업 표만 읽고
 * 「어느 학년이 수강했는지 나오지 않는다」고 답함. 학년은 수강 표 student_grade에 있다). 읽은 표에 그 말이 있으면 넣지 않는다.
 * @returns {string[]}
 */
export const unreadTablesNote = (question, specs = [], tables = []) => {
  const text = String(question || "");
  const read = specs.filter((spec) => tables.includes(spec.name));
  if (!read.length) return [];
  const covered = new Set(read.flatMap((spec) => askedWords(text, spec)));
  const missing = new Map();
  for (const spec of specs.filter((one) => isFixedTable(one) && !tables.includes(one.name))) {
    for (const word of askedWords(text, spec)) if (!covered.has(word)) missing.set(word, [...(missing.get(word) || []), spec.name]);
  }
  if (!missing.size) return [];
  const where = [...missing].map(([word, names]) => `「${word}」 칸은 ${[...new Set(names)].join("·")} 표`).join(", ");
  return [`이 검색은 ${read.map((spec) => spec.name).join("·")} 표만 읽었습니다. 질문의 ${where}에 있습니다. 그 자료가 없다고 말하지 말고, 그 표를 말해 한 번 더 찾으세요.`];
};

/**
 * 결과에 나오지 않은 칸으로 거른 조건(#2646 94R: 「student_grade = '2학년'」으로 거른 16명을 두고 「검색 결과에 학년이 나오지 않아
 * 2학년만 듣는지 확인하지 못했다」고 답함). WHERE의 「칸 = '값'」 가운데 결과 칸에 없는 것을 칸 설명과 함께 적는다.
 * 모든 행이 꼭 맞는 조건만 적는다: NOT·OR 안이나 서브쿼리·UNION 한쪽의 등호를 적으면 「1학년이 아닌 학생」을 1학년이라고 알린다.
 * @returns {string[]}
 */
export const hiddenFilterNote = (sql, specs = [], columns = []) => {
  const { outer } = readSqlShape(sql);
  if (outer.length !== 1) return [];
  const shown = new Set((columns || []).map((col) => String(col?.key || col || "").toLowerCase()));
  const comment = (name) => specs.flatMap((spec) => spec.columns || []).find((col) => col.name === name)?.comment || name;
  const conds = outer[0].conditions
    .filter(({ column, values }) => values.length === 1 && !shown.has(column.toLowerCase()))
    .map(({ column, values }) => `${comment(column)}(${column}) = ${values[0]}`);
  return conds.length ? [`이 결과는 ${[...new Set(conds)].join(", ")} 조건으로 거른 행입니다. 결과 칸에 그 열이 없어도 모든 행이 그 조건을 만족합니다.`] : [];
};

/**
 * 줄 수 상한까지만 읽은 표로 낸 결과면 한 줄. 합계·비율이 한 행으로 나오면 표만 보고는 일부만 센 것을 알 수 없다.
 * @param {Array<{ name: string, truncated?: boolean }>} loaded
 * @returns {string[]}
 */
export const cutTablesNote = (loaded = []) => {
  const names = loaded.filter((table) => table.truncated).map((table) => table.name);
  if (!names.length) return [];
  return [`${names.join("·")} 표는 ${SEARCH_TABLE_ROW_CAP}행까지만 읽었습니다. 이 결과의 수·합계·비율은 전체가 아니라 읽은 행 기준이니 그렇게 밝히고, 학기나 학년으로 좁혀 다시 찾도록 권하세요.`];
};
