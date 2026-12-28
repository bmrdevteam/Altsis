/**
 * Alter 검색 — SELECT의 등호/IN 조건을 Mongo 선필터로 옮긴다. LLM 쿼리를 Mongo에 실행하지 않는다.
 *
 * 지킬 약속은 하나다: 미리 거르고 SQL을 돌린 답은 다 읽고 돌린 답과 늘 같다(tests/services/alterSearchPushdownSame.test.js).
 * 그래서 거르는 표와 조건은 이 둘을 모두 채울 때만이다.
 *  - 그 표가 문장에 한 번만 나온다. 두 번 읽는 표(비율의 분모·UNION의 다른 쪽·자기 조인)는 조건 없는 쪽도 행이 필요하다.
 *  - 그 SELECT의 행이 꼭 맞아야 하는 조건이다(AND로 이어진 등호·IN). NOT·OR·CASE 안의 등호는 조건이 아니다.
 * 짜임을 읽는 일은 alterSearchSqlShape.js가 한다.
 */

import { readSqlShape } from "./alterSearchSqlShape.js";

/** 가상 컬럼 → Mongo 필드. 목록에 없는 컬럼은 푸시하지 않는다. */
export const PUSHDOWN_COLUMNS = {
  registrations: {
    user_name: "userName",
    user_id_login: "userId",
    grade: "grade",
    role: "role",
    year: "year",
    term: "term",
  },
  syllabi: {
    class_title: "classTitle",
    creator_name: "userName",
    year: "year",
    term: "term",
  },
  enrollments: {
    student_name: "studentName",
    student_login: "studentId",
    student_grade: "studentGrade",
    class_title: "classTitle",
    year: "year",
    term: "term",
  },
  enrollment_evaluations: {
    student_name: "studentName",
    student_login: "studentId",
    student_grade: "studentGrade",
    class_title: "classTitle",
    year: "year",
    term: "term",
  },
  forms: {
    title: "title",
  },
  form_rows: {
    respondent_name: "_respondentName",
  },
  calendar_events: {
    title: "title",
    scope: "scope",
  },
  boards: {
    name: "name",
  },
  posts: {
    title: "title",
    author_name: "authorName",
  },
};

const ARCHIVE_COLUMNS = {
  user_name: "userName",
  grade: "grade",
};

const FORM_TABLE_COLUMNS = {
  respondent_name: "_respondentName",
  respondent_login: "_respondentId",
};

export const mergeQueryAnd = (...parts) => {
  const cleaned = parts.filter(
    (p) => p && typeof p === "object" && Object.keys(p).length > 0
  );
  const flat = [];
  for (const p of cleaned) {
    if (Array.isArray(p.$and) && Object.keys(p).length === 1) {
      flat.push(...p.$and);
    } else {
      flat.push(p);
    }
  }
  if (!flat.length) return {};
  if (flat.length === 1) return { ...flat[0] };
  return { $and: flat };
};

const columnsForTable = (tableName) => {
  if (PUSHDOWN_COLUMNS[tableName]) return PUSHDOWN_COLUMNS[tableName];
  if (String(tableName).startsWith("archive_")) return ARCHIVE_COLUMNS;
  if (String(tableName).startsWith("form_")) return FORM_TABLE_COLUMNS;
  return null;
};

/** 가상 열이 저장된 Mongo 필드. 옮기지 않는 열이면 undefined. */
const fieldOf = (tableName, column) => {
  const columns = columnsForTable(tableName);
  return columns && Object.hasOwn(columns, column) ? columns[column] : undefined;
};

const mongoValue = (values) => (values.length === 1 ? values[0] : { $in: values });

/** 조건의 열을 가진 표. 별칭이 없는데 둘 이상이면 USING으로 묶인 같은 값이다(아니면 SQL이 오류를 낸다). */
const ownersOf = ({ qualifier, column }, tables) => {
  const wanted = qualifier.toLowerCase();
  return tables.filter(({ name, alias }) => fieldOf(name, column) && (!wanted || alias.toLowerCase() === wanted));
};

/**
 * 문장 하나에서 표마다 미리 거를 값을 고른다.
 * whole은 WHERE의 조건을 하나도 빠짐없이 옮긴 표(그 표만 세면 SQL과 같은 수가 나온다).
 * 빈 글자('')는 옮기지 않는다: 저장값이 없는 칸도 표에서는 ''이라 Mongo의 ''보다 넓다.
 */
const planPushdown = (sql) => {
  const shape = readSqlShape(sql);
  const byTable = new Map();
  const whole = new Set();
  for (const { tables, conditions, exact } of shape.selects) {
    const once = tables.filter((table) => shape.timesNamed(table.name) === 1);
    let moved = 0;
    for (const condition of conditions) {
      if (condition.values.includes("")) continue;
      const owners = ownersOf(condition, once);
      for (const { name } of owners) {
        const field = fieldOf(name, condition.column);
        const fields = byTable.get(name) || new Map();
        const before = fields.get(field);
        // 같은 열에 조건이 둘이면 둘 다 맞아야 한다.
        fields.set(field, before ? before.filter((value) => condition.values.includes(value)) : condition.values);
        byTable.set(name, fields);
      }
      if (owners.length) moved += 1;
    }
    if (exact && moved === conditions.length && once.length === 1 && tables.length === 1) whole.add(once[0].name);
  }
  return { shape, byTable, whole };
};

/**
 * 표별 Mongo 필터. 거르지 않을 표는 없다.
 * @returns {Record<string, object>}
 */
export const extractPushdownFilters = (sql) => {
  const out = {};
  for (const [table, fields] of planPushdown(sql).byTable) {
    out[table] = Object.fromEntries([...fields].map(([field, values]) => [field, mongoValue(values)]));
  }
  return out;
};

/** 단일 테이블 SELECT COUNT(*) 이면 테이블 이름, 아니면 null. */
export const parseSimpleCountTable = (sql) => readSqlShape(sql).countOnlyTable;

/** 표를 올리지 않고 Mongo에서 세어도 SQL과 같은 수가 나오는지. */
export const canCountInMongo = (sql, tableName) => {
  const { shape, whole } = planPushdown(sql);
  return Boolean(tableName && shape.countOnlyTable === tableName && whole.has(tableName));
};

export const normalizeSeasonScope = (raw) => {
  const v = String(raw || "").trim();
  if (v === "activated" || v === "school" || v === "archive") return "activated";
  if (v === "season") return "season";
  return "current";
};

export const normalizeSearchGrade = (raw) => String(raw || "").trim();

/**
 * 활성 학기 id 목록과 요청 id로 최종 season id를 고른다.
 */
export const pickResolvedSeasonIds = ({
  scope,
  currentId,
  activatedIds = [],
  requestedId,
}) => {
  const current = currentId ? [currentId] : [];
  const activated = (activatedIds || []).filter(Boolean);
  if (scope === "activated") return activated.length ? activated : current;
  if (scope === "season") {
    const want = requestedId != null ? String(requestedId) : "";
    const hit = activated.find((id) => String(id) === want);
    return hit ? [hit] : current;
  }
  return current;
};
