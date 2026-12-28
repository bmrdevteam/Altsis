/**
 * Alter 검색 — 범위 안의 실제 컬럼·값 사전과 선필터 게이트.
 * LLM이 없는 키·학년 표기를 지어 내지 못하게 한다.
 */

import { normalizeSeasonScope } from "./alterSearchPushdown.js";

export const EVAL_RESERVED_COLUMNS = new Set([
  "id",
  "syllabus_id",
  "class_title",
  "student_id",
  "student_login",
  "student_name",
  "student_grade",
  "evaluation_json",
  "season_id",
  "year",
  "term",
]);

const DICT_MONGO_FIELDS = {
  grade: "grades",
  studentGrade: "studentGrades",
  year: "years",
  term: "terms",
  role: "roles",
};

const asList = (value) => {
  if (value == null) return [];
  if (Array.isArray(value)) return value;
  if (value.$in && Array.isArray(value.$in)) return value.$in;
  return [value];
};

const mongoValue = (values) => {
  if (!values.length) return null;
  if (values.length === 1) return values[0];
  return { $in: values };
};

const allowedSetForField = (mongoField, dict) => {
  if (!dict) return new Set();
  if (mongoField === "studentGrade") {
    const grades = dict.studentGrades?.length ? dict.studentGrades : dict.grades;
    return new Set((grades || []).map(String));
  }
  if (mongoField === "grade") {
    const grades = dict.grades?.length ? dict.grades : dict.studentGrades;
    return new Set((grades || []).map(String));
  }
  const key = DICT_MONGO_FIELDS[mongoField];
  return new Set((dict[key] || []).map(String));
};

/**
 * 양식 항목에서 예약명과 겹치지 않는 평가 열을 만든다.
 * @param {Array<{ label?: string, options?: string[] }>} items
 * @param {Set<string>|null} allowedLabels
 */
export const evalColumnsFromItems = (items, allowedLabels = null) => {
  const cols = [];
  const seen = new Set();
  for (const item of items || []) {
    const label = String(item?.label || "").trim();
    if (!label || seen.has(label) || EVAL_RESERVED_COLUMNS.has(label)) continue;
    if (allowedLabels && !allowedLabels.has(label)) continue;
    seen.add(label);
    const options = (Array.isArray(item.options) ? item.options : [])
      .map((o) => String(o || "").trim())
      .filter(Boolean)
      .slice(0, 16);
    cols.push({
      name: label,
      type: "TEXT",
      comment: options.length
        ? `평가 항목(선택: ${options.join(", ")})`
        : "평가 항목",
      options,
    });
  }
  return cols;
};

/**
 * 펼친 평가 열에 행 값을 넣는다. 없는 칸은 빈 문자열.
 * @param {Record<string, unknown>} evaluation
 * @param {Array<{ name: string }>} evalColumns
 */
export const pickEvalColumnValues = (evaluation, evalColumns) => {
  const src = evaluation && typeof evaluation === "object" ? evaluation : {};
  const out = {};
  for (const col of evalColumns || []) {
    const raw = src[col.name];
    out[col.name] = raw == null || raw === "" ? "" : raw;
  }
  return out;
};

/**
 * peek 사전에 없는 grade/year/term/role 리터럴은 선필터에서 뺀다.
 * @param {Record<string, object>} filtersByTable
 * @param {{ grades?: string[], studentGrades?: string[], years?: string[], terms?: string[], roles?: string[] }} dict
 */
export const samePushdown = (a, b) =>
  JSON.stringify(a || {}) === JSON.stringify(b || {});

/** 앞뒤 공백까지 허용해 찾는 글자 칸. 저장된 수업명 끝에 공백이 있으면 등호가 0건이 됐다(100건 재테스트 Q04). */
const SPACE_TOLERANT_FIELDS = new Set(["classTitle"]);

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 등호 값 하나를 앞뒤 공백을 허용하는 정규식으로 바꾼다. */
export const spaceTolerant = (value) => {
  const list = asList(value)
    .map((v) => String(v).trim())
    .filter(Boolean)
    .map((v) => new RegExp(`^\\s*${escapeRegex(v)}\\s*$`));
  if (!list.length) return null;
  return list.length === 1 ? list[0] : { $in: list };
};

export const filterPushdownByDict = (filtersByTable, dict) => {
  if (!filtersByTable || typeof filtersByTable !== "object") return {};
  const out = {};
  for (const [table, filter] of Object.entries(filtersByTable)) {
    if (!filter || typeof filter !== "object") continue;
    const next = {};
    for (const [mongoField, value] of Object.entries(filter)) {
      if (!DICT_MONGO_FIELDS[mongoField]) {
        if (SPACE_TOLERANT_FIELDS.has(mongoField)) {
          const tolerant = spaceTolerant(value);
          if (tolerant != null) next[mongoField] = tolerant;
        } else {
          next[mongoField] = value;
        }
        continue;
      }
      const allowed = allowedSetForField(mongoField, dict);
      if (!allowed.size) continue;
      const wanted = asList(value).map((v) => String(v));
      // 하나라도 사전에 없으면 그 열로는 거르지 않는다. 사전에 있는 값만 남기면 SQL보다 좁게 읽는다.
      const narrowed = wanted.every((v) => allowed.has(v)) ? mongoValue(wanted) : null;
      if (narrowed != null) next[mongoField] = narrowed;
    }
    if (Object.keys(next).length) out[table] = next;
  }
  return out;
};

/**
 * compact: 등록 값(학년·학기·역할)만 낸다. 평가·활동 열의 선택지는 DDL 열 주석에 이미 있고,
 * 아래 규칙 문장은 SQL 프롬프트 규칙과 같다. 전에는 같은 내용이 매 호출 두 번씩 들어갔고,
 * 활동 표는 고른 표와 상관없이 모두 실렸다(2026-12-12 검색 토큰 줄이기).
 */
export const formatSearchSchemaHint = (schema, seasonScope = "current", { compact = false } = {}) => {
  if (!schema) return "";
  const scope = normalizeSeasonScope(seasonScope);
  if (compact) {
    const lines = [
      "## 실제 컬럼 값 (추측 금지)",
      `registrations 행 ${schema.count ?? 0}건`,
      `grade: ${(schema.grades || []).join(", ") || "(없음)"}`,
      `student_grade: ${(schema.studentGrades || []).join(", ") || "(없음)"}`,
      `year: ${(schema.years || []).join(", ") || "(없음)"}`,
      `term: ${(schema.terms || []).join(", ") || "(없음)"}`,
      `role: ${(schema.roles || []).join(", ") || "(없음)"}`,
    ];
    if ((schema.overflowFormTitles || []).length) {
      lines.push(`양식 표 한도 초과 제목(forms에서 찾으세요): ${schema.overflowFormTitles.join(", ")}`);
    }
    return lines.join("\n");
  }
  const evalLines = (schema.evalColumns || []).map((c) => {
    const opts = (c.options || []).length ? ` 값: ${c.options.join(", ")}` : "";
    return `- "${c.name}"${opts}`;
  });
  const lines = [
    "## 실제 컬럼 값 (추측 금지)",
    `registrations 행 ${schema.count ?? 0}건`,
    `grade: ${(schema.grades || []).join(", ") || "(없음)"}`,
    `student_grade: ${(schema.studentGrades || []).join(", ") || "(없음)"}`,
    `year: ${(schema.years || []).join(", ") || "(없음)"}`,
    `term: ${(schema.terms || []).join(", ") || "(없음)"}`,
    `role: ${(schema.roles || []).join(", ") || "(없음)"}`,
  ];
  if (evalLines.length) {
    lines.push("평가 열 (enrollment_evaluations). JSON 키를 추측하지 마세요:");
    lines.push(...evalLines);
  }
  const formTables = schema.formTables || [];
  if (formTables.length) {
    lines.push("보드 활동 표 (항목 집계는 이 표의 한글 열. answers_json 키를 추측하지 마세요):");
    for (const table of formTables) {
      const cols = (table.columns || [])
        .map((c) => {
          const opts = (c.options || []).length
            ? `(선택: ${c.options.join(", ")})`
            : "";
          return `${c.name}${opts}`;
        })
        .join(", ");
      lines.push(
        `- ${table.name}: 제목=${table.title || ""}${cols ? `, 열=${cols}` : ""}`
      );
    }
  }
  if ((schema.overflowFormTitles || []).length) {
    lines.push(
      `양식 표 한도 초과 제목(forms에서 찾으세요): ${schema.overflowFormTitles.join(", ")}`
    );
  }
  lines.push(
    "enrollments·enrollment_evaluations 한 행은 수강 1건입니다. 학생 수는 COUNT(DISTINCT student_id), 수강 건수는 COUNT(*)입니다."
  );
  lines.push(
    "조건·GROUP BY에는 위 목록과 스키마에 있는 값·열만 쓰세요. 목록에 없는 표기나 JSON_EXTRACT(..., '$.grade')처럼 없는 키를 추측하지 마세요."
  );
  if (scope === "current") {
    lines.push(
      "현재 학기 행만 이미 들어 있습니다. 같은 학기를 year/term으로 다시 좁히지 마세요."
    );
  } else {
    lines.push(
      "선택한 학기 범위의 행만 이미 들어 있습니다. year/term으로 다시 좁히지 마세요."
    );
  }
  return lines.join("\n");
};

/** 등록 peek만 있을 때 쓰는 별칭 */
export const formatRegistrationValueHint = (dims, seasonScope = "current") =>
  formatSearchSchemaHint(dims, seasonScope);
