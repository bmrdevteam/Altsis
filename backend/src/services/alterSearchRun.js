/**
 * Alter 검색 실행 흐름 — 표 고르기 → SQL 작성 → 실행 → (설명).
 *
 * DB·모델 호출은 deps로 받는다. 같은 흐름을 가짜 학교로 돌려 모델 호출 수와 프롬프트 크기를 잴 수 있게 하려는 것이다
 * (alter/eval/search, 2026-12-12 검색 토큰 줄이기).
 *
 * 검색 1건 비용의 근본 원인과 이 파일의 답:
 * 1. 에이전트 경로는 결과를 두 번 설명했다(안쪽 설명 모델 + 에이전트 답). explain:false면 설명 모델을 부르지 않고
 *    코드가 만든 표 글을 그대로 넘긴다. 에이전트는 이제 행을 직접 본다.
 * 2. 스키마가 두 번 실렸다(DDL 주석의 선택지 + 값 힌트). 값 힌트는 등록 값만 낸다.
 *    고르지 않은 표는 이름·설명 한 줄만 알리고, 모델이 그 표를 쓰면 그 표의 DDL만 더해 다시 묻는다.
 * 3. 다시 묻기가 표적 없이 전체 스키마를 또 보냈다. 문법 오류는 같은 스키마로, 0건은 조건 값이 데이터에 없을 때만,
 *    실행 오류(없는 열 등)는 오류 문장과 함께 한 번 다시 묻는다.
 * 4. 설명 프롬프트는 들여쓴 JSON 대신 탭 표, 대화 기록은 SQL 작성에만 쓴다.
 */

import { AI_ERRORS, FEATURE_PROFILES, truncateText } from "./aiPromptPolicy.js";
import { maskSensitiveText } from "../alter/core/safety.js";
import { closeUnanswered } from "../alter/core/historyTags.js";
import { mapProviderError, mergeTokenUsage } from "./aiDrafts/kernel/generation.js";
import { formatCatalogDdl, resultHeader, scopeNote as tableScopeNote } from "./alterSearchTables.js";
import { filterPushdownByDict, formatSearchSchemaHint, samePushdown } from "./alterSearchPeek.js";
import {
  canCountInMongo,
  extractPushdownFilters,
  normalizeSearchGrade,
  normalizeSeasonScope,
  parseSimpleCountTable,
} from "./alterSearchPushdown.js";
import { formatAggregateNote, formatFallbackTotals, splitTotalRows, summarizeNumericColumns } from "./alterSearchAgg.js";
import { SEARCH_STORE_CAP, assertSelectOnly, extractReferencedTables } from "./alterSearchSql.js";
import { schoolTimeZone } from "../utils/schoolTime.js";
import { cutTablesNote, hiddenFilterNote, missedFormsNote, pickSearchSpecs, unreadTablesNote } from "./alterSearchPick.js";
import { count, stated } from "../alter/core/counts.js";
import {
  findMissingLiterals,
  formatMissingLiterals,
  formatRowsTable,
  parseNeededTables,
  unseenTables,
} from "./alterSearchCheck.js";

export { mergeTokenUsage };

const SQL_FENCE = /```sql\s*([\s\S]*?)```/i;
const JS_FENCE = /```(?:javascript|js)\s*([\s\S]*?)```/i;

const VIZ_INTENT = /통계|차트|그래프|비율|시각|피벗|평균|분포|막대|파이|이 형태|코딩|코드로|집계/;

/** SQL 작성 호출 상한. 처음 1번 + 다시 묻기(문법·표·실행 오류·0건) 합쳐 3번. */
const MAX_SQL_CALLS = 4;

/** 에이전트에 넘기는 표 글의 크기. 설명 모델이 보던 표본(24행)보다 조금 넓게. */
const AGENT_TABLE_ROWS = 40;
const AGENT_TABLE_CHARS = 5000;

const EXEC_RETRY = /no such (column|table)|ambiguous column|syntax error|near "|misuse of aggregate|no such function/i;

const AMBIGUOUS_AVG = /평균|합계|총점|점수/;
const AVG_ROWS = "질문이 어떤 수업·평가 항목·학년의 평균·합계·점수인지 말하지 않았다면, 무엇을 기준으로 몇 건을 셌는지 밝히고 원하는 수업·평가 항목을 되물으세요.";
const AVG_ONE_ROW = "질문이 어떤 수업·평가 항목·학년의 평균·합계·점수인지 말하지 않았다면, 위 한 숫자는 여러 수업·평가 항목을 섞은 값일 수 있으니 답으로 내지 말고 원하는 수업·평가 항목을 되물으세요.";
/** 사람 수를 묻는 질문. 범위가 좁은 표에서 0이 나오면 수업 표로 다시 묻는다(#900). */
const ASKS_HEADCOUNT = /몇\s*명|인원|수강생|학생\s*수|명수/;

/** 행이 없거나, 한 칸짜리 집계가 0인 결과. */
export const isZeroResult = (result) => {
  if (!result?.rowCount) return true;
  const columns = result.columns || [];
  const rows = result.rows || [];
  return rows.length === 1 && columns.length === 1 && Number(rows[0]?.[columns[0]]) === 0;
};

const extractFence = (text, re) => {
  const m = String(text || "").match(re);
  return m ? m[1].trim() : "";
};

const parseSqlFromText = (text) => {
  const fenced = extractFence(text, SQL_FENCE);
  if (fenced) return fenced;
  const stripped = String(text || "").trim();
  if (/^\s*select\b/i.test(stripped)) return stripped;
  return "";
};

const maskCell = (s) => maskSensitiveText(s).text;

const wantsViz = (message) => VIZ_INTENT.test(String(message || ""));

// 인원·건수 열(합이 뜻이 있는 열)만 합계를 사실로 낸다. 점수·시간 합은 질문에 따라 뜻이 없을 수 있다.
const COUNT_COLUMN = /(학생\s*수|인원(\s*수)?|명\s*수|건\s*수|횟수|count|cnt)$/i;
const PEOPLE_COLUMN = /(학생|인원|명)/;
// 단위를 열 이름으로만 안다. "count"처럼 무엇을 셌는지 모르는 열에 "건"을 붙이면 답의 "159명"과 어긋나
// 같은 합계가 한 번 더 붙었다(2026-12-11 8차: "합계 159건"). 모르면 숫자만 둔다.
const CASE_COLUMN = /(건\s*수|횟수)$/;

/**
 * 답이 꼭 전해야 할 검색 사실: 인원·건수 열의 합계와 기준 학기. 설명·에이전트 모델을 거치며 실행마다 빠졌다(2026-12-11 7차, 학년별 인원).
 * 코드가 계산한 값만 공통 모양(core/counts)으로 내고, 답이 빠뜨렸을 때만 모델이 답 안에 넣어 다시 쓴다(core/answerFacts).
 */
export const searchAnswerFacts = ({ aggregates = [], rowCount = 0, truncated = false, season = null, seasonScope = "" } = {}) => {
  if (!rowCount || rowCount < 2 || truncated) return [];
  const facts = [];
  for (const stat of aggregates || []) {
    const column = String(stat?.column || "");
    if (!COUNT_COLUMN.test(column.trim()) || !Number.isFinite(stat?.sum) || stat.skipped > 0) continue;
    if (!Number.isInteger(stat.sum)) continue;
    const unit = PEOPLE_COLUMN.test(column) ? "명" : CASE_COLUMN.test(column.trim()) ? "건" : "";
    facts.push(count({ what: "합계", n: stat.sum, unit }));
    break;
  }
  if (!facts.length) return facts;
  const term = [season?.year, season?.term].map((v) => String(v || "").trim()).filter(Boolean).join(" ");
  if (term && seasonScope !== "activated" && seasonScope !== "season") facts.push(stated("기준", term));
  return facts;
};

/**
 * 묶음 표에서 첫 열(묶은 값)이 비어 있는 행을 맨 뒤로 보낸다. 나머지 차례는 SQL 그대로.
 * SQL의 ORDER BY에서 NULL이 앞에 와 "학년 미기재"가 표 맨 위에 서곤 했다(2026-12-11 5·6차 측정에서 실행마다 위·아래가 바뀜).
 */
export const blankGroupsLast = (result) => {
  const rows = Array.isArray(result?.rows) ? result.rows : [];
  const key = Array.isArray(result?.columns) ? result.columns[0] : undefined;
  if (!key || rows.length < 2 || result.columns.length < 2) return result;
  const blank = (row) => row?.[key] == null || String(row[key]).trim() === "";
  if (!rows.some(blank) || rows.every(blank)) return result;
  return { ...result, rows: [...rows.filter((row) => !blank(row)), ...rows.filter(blank)] };
};

/** 검색하는 사람. "내가 담당하는" 같은 말을 SQL 조건으로 바꾸려면 모델이 누구인지 알아야 한다. */
export const buildSearchUserNote = ({ user, registration, staff }) => {
  const name = String(user?.userName || "").trim();
  const role = staff ? "학교 관리자" : registration?.role === "student" ? "학생" : "교사";
  return `검색하는 사람: ${name ? `${JSON.stringify(name)} ` : ""}(${role}).`;
};

const MINE_RULE = `- "내가 담당하는·내 수업·나의·제가 맡은" 같은 본인 조건은 syllabi·enrollments의 is_mine = 1 로 넣으세요. 관리자는 학교 전체 행이 보이므로 이 조건을 빼면 다른 교사 수업까지 셉니다.`;

/**
 * 스키마를 싣지 않은 표의 이름 목록. 모델이 필요하면 NEED로 청한다.
 * 학생 기록·활동 표는 이름에 제목이 들어 있으니 이름만 한 줄에 모은다(표가 수십 개인 학교).
 */
export const formatOtherTables = (specs) => {
  const list = specs || [];
  if (!list.length) return "";
  const fixed = list.filter((s) => !/^(archive|form)_/.test(s.name));
  const archives = list.filter((s) => s.name.startsWith("archive_")).map((s) => s.name);
  const forms = list.filter((s) => s.name.startsWith("form_")).map((s) => s.name);
  const lines = fixed.map((s) => `- ${s.name}: ${String(s.description || "").split(".")[0]}`);
  if (archives.length) lines.push(`- 학생 기록 표: ${archives.join(", ")}`);
  if (forms.length) lines.push(`- 보드 활동 응답 표: ${forms.join(", ")}`);
  return `## 그 밖의 표 (열은 생략)\n${lines.join("\n")}\n이 표가 필요하면 SQL 대신 \`NEED: 표이름\` 한 줄만 답하세요. 열을 추측해 쓰지 마세요.\n`;
};

export const buildSqlPrompt = ({
  ddl,
  message,
  guidelines,
  seasonNote,
  userNote = "",
  valueHint = "",
  otherTables = "",
}) =>
  `당신은 학교 정보 시스템 Alter의 검색 도우미입니다.
권한 필터가 이미 적용된 가상 테이블만 사용할 수 있습니다. Mongo 쿼리나 쓰기는 하지 마세요.

${seasonNote}
${userNote}

## 스키마
${ddl}

${otherTables ? `${otherTables}\n` : ""}${valueHint ? `${valueHint}\n` : ""}
${guidelines ? `## 학교 지침\n${guidelines}\n` : ""}
규칙:
- 반드시 하나의 SELECT만 작성합니다. INSERT/UPDATE/CREATE 금지.
- 스키마에 있는 테이블·컬럼만 사용합니다. 한글 컬럼은 큰따옴표로 감쌉니다.
- 결과는 최대 10000행입니다. 필요하면 LIMIT을 넣으세요.
- 추측 행을 만들지 마세요.
${MINE_RULE}
- 학기 범위는 이미 고정되어 있습니다. year/term으로 다시 좁히지 마세요.
- 질문에 학년·이름이 있으면 student_grade, grade, student_name 등호에 위 목록의 실제 값만 쓰세요. 없는 표기를 추측하지 마세요.
- enrollments와 enrollment_evaluations는 수강 1건입니다. 학생 수는 COUNT(DISTINCT student_id)입니다. COUNT(*)는 수강 건수입니다.
- 평가 항목은 펼쳐진 한글 열을 쓰세요. evaluation_json에서 없는 키(JSON_EXTRACT(..., '$.grade'))를 꺼내지 마세요.
- 보드 활동 항목 비율은 form_* 표의 한글 열을 쓰세요. answers_json에서 JSON_EXTRACT(..., '$.컴퓨터')처럼 키를 추측하지 마세요.
- 숫자 열(시간·점수 등)은 TEXT일 수 있습니다. 합계만 필요하면 SUM(CAST("시간" AS REAL))처럼 CAST 후 집계하세요. 목록이 필요하면 행을 SELECT하세요. 합·평균은 서버가 계산합니다.

사용자 질문:
${message}

응답은 \`\`\`sql 코드펜스 안에 SELECT만 넣으세요. 설명은 펜스 밖에 한 줄만.`;

export const buildSummaryPrompt = ({
  message,
  sql,
  columns,
  rows,
  rowCount,
  truncated,
  wantViz,
  aggregateNote = "",
  scopeNote = "",
}) => {
  const table = formatRowsTable(columns || [], rows || [], { maxRows: 24, mask: maskCell });
  return `검색 SQL이 실행되었습니다. 결과를 사용자가 질문한 언어로 짧게 설명하세요.
숫자는 결과에만 근거하고, 없는 사실은 추측하지 마세요.
범위는 아래 SQL과 "${scopeNote}"가 실제로 본 범위입니다. 질문이 다른 학교·다른 학기·다른 사람까지 포함해 달라고 했어도, 결과는 이 범위 기준으로 말하고 질문의 전제와 다르면 그렇다고 밝히세요.
질문이 평균·합계·점수를 묻는데 어떤 수업·평가 항목·학년인지 말하지 않았으면(예: "학생 평균 점수"), 결과 숫자를 단정하지 말고 무엇을 기준으로 몇 건을 셌는지 밝힌 뒤, 마지막 줄에 원하는 수업·평가 항목을 반드시 되물으세요.
합·평균·총 시간은 확정 계산이 있으면 그 값만 쓰세요. 표본을 다시 더하거나 어림하지 마세요.
민감정보(주민번호·연락처·주소)는 반복하지 마세요.

질문: ${message}

SQL:
${sql}

행 수: ${rowCount}${truncated ? " (저장·표시는 일부만)" : ""}
${aggregateNote ? `\n확정 계산:\n${aggregateNote}\n` : ""}
표본(탭 구분, ${table.shown}행):
${table.text}

${
  wantViz
    ? `사용자가 통계·차트·커스텀 출력을 원합니다. 이어서 \`\`\`js 펜스에
function render(rows) { /* rows: 객체 배열. document.body에 HTML을 그리세요 */ }
만 넣으세요. fetch·parent·eval·네트워크는 쓰지 마세요. rows만 사용하세요. 합계 숫자는 확정 계산을 쓰세요.`
    : "코드 펜스는 넣지 마세요."
}`;
};

/**
 * 설명 모델 없이 에이전트에 넘기는 결과 글. SQL은 넣지 않는다(에이전트는 SQL을 말하면 안 된다).
 * 숫자 합·평균은 코드 계산만 싣는다.
 */
export const buildResultText = ({
  columns,
  rows,
  rowCount,
  truncated,
  aggregateNote = "",
  scopeLabel = "",
  question = "",
  notes = [],
  header = (c) => c,
}) => {
  if (!rowCount) return [`조건에 맞는 행이 없습니다. (범위: ${scopeLabel})`, ...notes].join("\n");
  const tableOpts = { maxRows: AGENT_TABLE_ROWS, maxChars: AGENT_TABLE_CHARS, mask: maskCell, header };
  const table = formatRowsTable(columns || [], rows || [], tableOpts);
  const partial = table.shown < rowCount || truncated;
  const lines = [
    `검색 결과 ${rowCount}행${partial ? ` (아래는 ${table.shown}행만)` : ""}. 범위: ${scopeLabel}, 권한 있는 행만.`,
    ...notes,
    table.text,
  ];
  // 한 행짜리 결과의 합·평균은 표 숫자와 같아 되풀이일 뿐이다.
  if (aggregateNote && rowCount > 1) lines.push(`확정 계산(이 값만 쓰세요):\n${aggregateNote}`);
  // 한 행은 여러 수업·평가 항목을 섞은 숫자일 수 있다(2026-12-17 측정: 「학생 평균 점수 알려 줘」에 섞인 평균 2.06점).
  if (AMBIGUOUS_AVG.test(question)) lines.push(rowCount === 1 ? AVG_ONE_ROW : AVG_ROWS);
  return lines.join("\n");
};

const toDraft = ({ sql, columns, rows, vizCode, tableTruncated = false }) => {
  const stored = (rows || []).slice(0, SEARCH_STORE_CAP);
  return {
    kind: "search",
    sql: sql || "",
    columns: (columns || []).map((key) => ({ key, label: key })),
    rows: stored,
    rowCount: rows?.length || 0,
    truncated: tableTruncated || (rows?.length || 0) > stored.length,
    vizCode: vizCode ? String(vizCode).slice(0, 20000) : "",
  };
};

const searchError = (message, code = AI_ERRORS.GENERATION_FAILED) => {
  const err = new Error(message);
  err.status = 400;
  err.code = code;
  return err;
};

/**
 * @param {object} args executeSearchSkill과 같은 인자 + explain
 * @param {object} deps { generateText, resolveProvider, resolveModel, logAIUsage, buildSearchCatalog,
 *   peekSearchSchema, loadCatalogTables, countCatalogTable, runSelect, isSearchStaff }
 */
export const runSearch = async (
  {
    academyId,
    user,
    academy,
    season,
    school,
    registration,
    context = {},
    message = "",
    history = [],
    guidelines = "",
    onEvent,
    omitSubmissionTables = false,
    explain = true,
  },
  deps
) => {
  const profile = FEATURE_PROFILES.search;
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  const provider = deps.resolveProvider(academy.aiProvider);
  const modelName = deps.resolveModel(provider, academy.aiModel);
  let tokenUsage = null;
  let llmCalls = 0;
  const logUsage = (success, errorCode) =>
    deps.logAIUsage(academyId, {
      user,
      provider,
      model: modelName,
      feature: profile.feature,
      success,
      ...(errorCode ? { errorCode } : {}),
      tokenUsage,
    });
  const fail = (err) => {
    if (!err.code) err.code = AI_ERRORS.GENERATION_FAILED;
    if (tokenUsage && !err.tokenUsage) err.tokenUsage = tokenUsage;
    if (!err.searchLogged) logUsage(false, err.code);
    err.searchLogged = true;
    return err;
  };

  const userQuestion = maskSensitiveText(String(message || "").trim()).text;
  if (!userQuestion) throw searchError("검색할 내용을 입력해 주세요.");

  emit("step", { message: "검색할 데이터 범위를 준비하는 중..." });
  const seasonScope = normalizeSeasonScope(context.seasonScope);
  const seasonId = String(context.seasonId || "").trim();
  const grade = normalizeSearchGrade(context.grade);
  const { specs, seasonIds, evalColumns, formTables, overflowFormTitles } = await deps.buildSearchCatalog({
    academyId,
    user,
    school,
    season,
    registration,
    seasonScope,
    seasonId,
    grade,
    omitSubmissionTables: omitSubmissionTables === true, timeZone: schoolTimeZone({ academy }),
  });
  const searchSchema = await deps.peekSearchSchema({
    academyId,
    user,
    registration,
    seasonIds,
    grade,
    evalColumns,
    formTables,
    overflowFormTitles,
    school,
  });
  const valueHint = formatSearchSchemaHint(searchSchema, seasonScope, { compact: true });
  const allowedNames = specs.map((s) => s.name);
  const picked = pickSearchSpecs(specs, userQuestion);
  // 프롬프트에 DDL을 싣는 표. 모델이 NEED로 청하거나 보지 못한 표를 쓰면 그 표만 더한다.
  const shown = new Set(picked.specs.map((s) => s.name));
  const shownDdl = () => formatCatalogDdl(specs.filter((s) => shown.has(s.name)));
  const otherTables = () => formatOtherTables(specs.filter((s) => !shown.has(s.name)));
  const userNote = buildSearchUserNote({ user, registration, staff: deps.isSearchStaff(user, school) });
  const scopeLabel =
    seasonScope === "activated"
      ? "활성 학기 전부"
      : seasonScope === "season"
        ? "선택한 활성 학기"
        : `현재 학기 year=${JSON.stringify(season?.year || "")} term=${JSON.stringify(season?.term || "")}`;
  const scopeText =
    seasonScope === "activated" || seasonScope === "season"
      ? scopeLabel
      : `현재 학기(${[season?.year, season?.term].filter(Boolean).join(" ") || "학기 미지정"})`;
  const seasonNote = `범위: ${scopeLabel}${grade ? ` 학년=${JSON.stringify(grade)}` : ""}. 권한 있는 행만.`;
  const schoolGuidelines = truncateText(guidelines || "", 4000);

  const recent = [];
  for (const m of closeUnanswered(history).slice(-6)) {
    recent.push({
      role: m.role === "assistant" ? "assistant" : "user",
      content: maskSensitiveText(String(m.content)).text.slice(0, 800),
    });
  }

  const runLlm = async (systemInstruction, userContent, { withHistory = true } = {}) => {
    llmCalls += 1;
    const { text, tokenUsage: usage } = await deps.generateText({
      provider,
      apiKey: academy.aiApiKey,
      model: modelName,
      systemInstruction,
      messages: [...(withHistory ? recent : []), { role: "user", content: userContent }],
      temperature: profile.temperature,
      maxTokens: profile.maxTokens,
    });
    tokenUsage = mergeTokenUsage(tokenUsage, usage);
    return maskSensitiveText(text || "").text;
  };

  let sqlCalls = 0;
  /** SQL 한 번 작성. 문법이 틀리거나 표를 청하면 남은 횟수 안에서 다시 묻는다. */
  const writeSql = async (hint = "") => {
    let lastErr = "";
    let extra = hint;
    while (sqlCalls < MAX_SQL_CALLS) {
      sqlCalls += 1;
      let llmText = "";
      try {
        llmText = await runLlm(
          "검색 SQL만 작성합니다.",
          buildSqlPrompt({
            ddl: shownDdl(),
            message: userQuestion,
            guidelines: schoolGuidelines,
            seasonNote, userNote, valueHint,
            otherTables: otherTables(),
          }) + extra
        );
      } catch (err) {
        if (!err.code) err.code = mapProviderError(err);
        throw fail(err);
      }
      const needed = parseNeededTables(llmText, allowedNames).filter((name) => !shown.has(name));
      let sql = parseSqlFromText(llmText);
      if (!sql && needed.length) {
        needed.forEach((name) => shown.add(name));
        extra = `\n요청한 표(${needed.join(", ")})의 열을 스키마에 넣었습니다. 이제 SELECT를 작성하세요.`;
        continue;
      }
      try {
        sql = assertSelectOnly(sql);
      } catch (e) {
        lastErr = e.message || "SQL이 올바르지 않습니다.";
        extra = `\n이전 SQL 오류:\n${lastErr}\n고친 SELECT만 다시 작성하세요.`;
        continue;
      }
      const unseen = unseenTables(extractReferencedTables(sql, allowedNames), [...shown]);
      if (unseen.length && sqlCalls < MAX_SQL_CALLS) {
        unseen.forEach((name) => shown.add(name));
        extra = `\n직전 SQL이 열을 보지 못한 표(${unseen.join(", ")})를 썼습니다. 그 표의 열을 스키마에 넣었으니 실제 열로 다시 작성하세요.\n직전 SQL:\n${sql}`;
        continue;
      }
      return sql;
    }
    throw fail(searchError(lastErr || "검색 SQL을 만들지 못했습니다. 질문을 조금 더 구체적으로 적어 주세요."));
  };

  const resolveTables = (sqlText) => {
    let tables = extractReferencedTables(sqlText, allowedNames);
    if (!tables.length) tables = allowedNames.filter((name) => sqlText.includes(name));
    if (!tables.length) {
      tables = ["enrollments", "syllabi", "registrations"].filter((n) => allowedNames.includes(n));
    }
    return tables;
  };

  /** SQL이 읽는 표 가운데 이 사용자에게 일부 행만 보이는 표. */
  const scopedSpecs = (sqlText) => {
    const tables = resolveTables(sqlText);
    return specs.filter((spec) => spec.scope && tables.includes(spec.name));
  };

  const runLoadedSelect = async (sqlText) => {
    const tables = resolveTables(sqlText);
    const rawFilters = extractPushdownFilters(sqlText);
    const filtersByTable = filterPushdownByDict(rawFilters, searchSchema);
    const countTable = parseSimpleCountTable(sqlText);
    if (
      countTable &&
      canCountInMongo(sqlText, countTable) &&
      samePushdown(rawFilters[countTable], filtersByTable[countTable])
    ) {
      const spec = specs.find((s) => s.name === countTable);
      if (spec) {
        const n = await deps.countCatalogTable(spec, { grade, mongoFilter: filtersByTable[countTable] || {} });
        return {
          loaded: [],
          queryResult: { columns: ["count"], rows: [{ count: n }], rowCount: 1 },
          tableTruncated: false,
        };
      }
    }
    const loaded = await deps.loadCatalogTables(specs, tables, { grade, filtersByTable });
    if (!loaded.length) throw searchError("질문에 맞는 조회 가능한 표가 없습니다.");
    const result = await deps.runSelect(sqlText, loaded);
    return { loaded, queryResult: result, tableTruncated: loaded.some((t) => t.truncated) };
  };

  emit("step", { message: "검색 SQL을 작성하는 중..." });
  let sql = await writeSql();

  emit("step", { message: "권한 있는 데이터를 조회하는 중..." });
  let ran = null;
  try {
    try {
      ran = await runLoadedSelect(sql);
    } catch (err) {
      // 없는 열·문법 같은 실행 오류는 오류 문장을 주고 한 번 다시 쓴다. 전에는 바로 실패했다.
      if (err.code || !EXEC_RETRY.test(String(err.message || "")) || sqlCalls >= MAX_SQL_CALLS) throw err;
      emit("step", { message: "검색 SQL을 고치는 중..." });
      sql = await writeSql(
        `\n직전 SQL 실행 오류: ${String(err.message).slice(0, 300)}\n스키마의 실제 열로 고친 SELECT만 다시 작성하세요.\n직전 SQL:\n${sql}`
      );
      ran = await runLoadedSelect(sql);
    }
    if (ran.queryResult.rowCount === 0 && sqlCalls < MAX_SQL_CALLS) {
      // 0건은 조건 값이 저장값에 없을 때만 다시 쓴다. 값이 모두 있으면 진짜 0건이다.
      const missing = findMissingLiterals(sql, ran.loaded);
      if (missing.length) {
        emit("step", { message: "조건이 저장값과 달라 검색 SQL을 다시 작성하는 중..." });
        const retrySql = await writeSql(
          `\n직전 SQL은 0건이었습니다. 다음 조건 값이 데이터에 없습니다:\n${formatMissingLiterals(missing)}\n실제 값으로 SELECT를 다시 작성하세요.\n직전 SQL:\n${sql}`
        );
        const retried = await runLoadedSelect(retrySql);
        sql = retrySql;
        ran = retried;
      }
    }
    // 범위가 좁은 표(교사의 수강 표 등)에서 사람 수가 0이면 그 범위 때문일 수 있다. 수업 표로 한 번 다시 묻는다(#900).
    const narrow = scopedSpecs(sql);
    if (
      narrow.length &&
      sqlCalls < MAX_SQL_CALLS &&
      isZeroResult(ran.queryResult) &&
      (ASKS_HEADCOUNT.test(userQuestion) || ran.queryResult.rowCount === 1)
    ) {
      emit("step", { message: "보이는 범위가 좁아 검색 SQL을 다시 작성하는 중..." });
      const retrySql = await writeSql(
        `\n직전 SQL의 결과는 0이었습니다. ${narrow.map((spec) => `${spec.name} 표 범위: ${spec.scope}`).join("; ")}(학기 전체 아님). 범위 밖 수업은 0으로 나옵니다. 수업별 수강생 수를 물었으면 syllabi.student_count로 SELECT를 다시 작성하세요. 이 범위 안의 수를 물은 것이면 같은 SELECT를 다시 써도 됩니다.\n직전 SQL:\n${sql}`
      );
      ran = await runLoadedSelect(retrySql);
      sql = retrySql;
    }
  } catch (err) {
    if (err.searchLogged) throw err;
    if (err.code === "SEARCH_SQL_INVALID") err.code = AI_ERRORS.GENERATION_FAILED;
    if (!err.code) err.message = `SQL 실행에 실패했습니다: ${err.message}`;
    err.status = 400;
    throw fail(err);
  }

  const queryResult = blankGroupsLast(ran.queryResult);
  const scopeNotes = [...scopedSpecs(sql).map(tableScopeNote), ...missedFormsNote(userQuestion, resolveTables(sql)), ...unreadTablesNote(userQuestion, specs, resolveTables(sql)), ...hiddenFilterNote(sql, specs, ran.queryResult.columns), ...cutTablesNote(ran.loaded)];
  const tableTruncated = ran.tableTruncated;
  emit("step", { message: "검색 결과를 정리하는 중..." });
  const wantViz = explain && wantsViz(userQuestion);
  const storedRows = (queryResult.rows || []).slice(0, SEARCH_STORE_CAP);
  const truncated = tableTruncated || (queryResult.rows?.length || 0) > storedRows.length;
  const counted = splitTotalRows(queryResult.columns, storedRows); // 합계 행은 빼고 셈(#1402)
  const aggregates = summarizeNumericColumns(queryResult.columns, counted.rows);
  const aggregateNote = formatAggregateNote(aggregates, { rowCount: counted.rows.length, truncated, totalRows: counted.totals.length });
  const fallbackSummary = queryResult.rowCount
    ? `${queryResult.rowCount}건을 찾았습니다.${formatFallbackTotals(aggregates)}`
    : "조건에 맞는 행이 없습니다.";

  let summary = "";
  let vizCode = "";
  if (explain) {
    try {
      const explained = await runLlm(
        "검색 결과를 설명합니다. 없는 숫자는 만들지 마세요. 합·평균은 확정 계산만 쓰세요.",
        buildSummaryPrompt({
          message: userQuestion,
          sql,
          columns: queryResult.columns,
          rows: queryResult.rows,
          rowCount: queryResult.rowCount,
          truncated,
          wantViz,
          aggregateNote,
          scopeNote: [`${scopeLabel}, 이 학교, 권한 있는 행만`, ...scopeNotes].join(" "),
        }),
        { withHistory: false }
      );
      summary = explained.replace(SQL_FENCE, "").replace(JS_FENCE, "").trim();
      if (wantViz) vizCode = extractFence(explained, JS_FENCE);
    } catch {
      summary = fallbackSummary;
    }
  } else {
    summary = buildResultText({
      columns: queryResult.columns,
      rows: queryResult.rows,
      rowCount: queryResult.rowCount,
      truncated,
      aggregateNote,
      scopeLabel: scopeText,
      question: userQuestion,
      notes: scopeNotes,
      // 영문 열 이름(user_login 등)은 SQL용이다. 에이전트가 화면 이름처럼 말하지 않게 열 설명으로 보인다(#1180).
      header: resultHeader(specs.filter((spec) => resolveTables(sql).includes(spec.name)), queryResult.columns),
    });
  }
  if (!summary) summary = fallbackSummary;

  const draft = toDraft({ sql, columns: queryResult.columns, rows: queryResult.rows, vizCode, tableTruncated });
  logUsage(true);
  const facts = [...((await deps.quotedTitleFacts?.({ question: userQuestion, specs, tables: resolveTables(sql), grade, load: deps.loadCatalogTables })) || []), ...searchAnswerFacts({ aggregates, rowCount: counted.rows.length, truncated, season, seasonScope })]; // 따옴표 이름 사실을 앞에(#1242: 답 확인은 앞 3줄만 봄)
  return {
    text: summary,
    draft,
    tokenUsage,
    llmCalls,
    ...(explain ? {} : { resultTable: true }),
    ...(facts.length ? { facts } : {}),
  };
};
