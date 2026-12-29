/**
 * 검색 1건의 모델 호출 수와 프롬프트 크기를 잰다(가짜 학교, 대본 모델).
 *
 * executeSearch는 executeSearchSkill과 같은 인자를 받는 함수다. 모델·DB 자리는 hooks로 바꿔 끼운다:
 * hooks.generateText / hooks.runSelect를 실행 흐름의 deps 또는 스텁이 부르게 한다.
 * 실제 토큰은 모델마다 다르므로 여기서는 글자 수를 잰다(같은 글의 전후 비교라 비율은 그대로다).
 */

import { SCRIPTED_SUMMARY, SEARCH_COST_CASES, UI_GUIDELINES, UI_HISTORY } from "./searchCostCases.js";
import { buildCostSchool } from "./searchCostSchool.js";

const SQL_SYSTEM = "검색 SQL만 작성합니다.";

const charsOf = ({ systemInstruction = "", messages = [] }) =>
  String(systemInstruction).length + messages.reduce((n, m) => n + String(m?.content || "").length, 0);

/**
 * 한 경로·한 학교·한 질문을 실행하고 호출 기록을 돌려준다.
 * @param {{ executeSearch: Function, hooks: object, school: object, testCase: object, path: "agent"|"ui" }} args
 */
export const measureOne = async ({ executeSearch, hooks, school, testCase, path }) => {
  const calls = [];
  let sqlCalls = 0;
  hooks.generateText = async (req) => {
    const prompt = (req.messages || []).map((m) => m.content).join("\n");
    const isSql = req.systemInstruction === SQL_SYSTEM;
    const text = isSql ? testCase.sql(prompt, sqlCalls++) : SCRIPTED_SUMMARY;
    const promptChars = charsOf(req);
    calls.push({ kind: isSql ? "sql" : "summary", promptChars, outputChars: text.length });
    return {
      text,
      tokenUsage: { promptTokens: promptChars, candidatesTokens: text.length, thoughtsTokens: 0, totalTokens: promptChars + text.length },
    };
  };
  hooks.runSelect = async (sql) => {
    const r = testCase.result(sql);
    return { columns: r.columns, rows: r.rows, rowCount: r.rows.length };
  };
  hooks.school = school;
  const agent = path === "agent";
  let result = null;
  let error = "";
  try {
    result = await executeSearch({
      academyId: "eval",
      user: { _id: "t1", userName: "나교사", auth: "member" },
      academy: { aiProvider: "openai", aiModel: "", aiApiKey: "fake" },
      season: school.season,
      school: { _id: "school" },
      registration: { role: "teacher" },
      context: {},
      message: testCase.question,
      history: agent ? [] : UI_HISTORY,
      guidelines: agent ? "" : UI_GUIDELINES,
      omitSubmissionTables: agent,
      ...(agent ? { explain: false } : {}),
    });
  } catch (err) {
    error = err.message;
  }
  return {
    calls,
    llmCalls: calls.length,
    promptChars: calls.reduce((n, c) => n + c.promptChars, 0),
    outputChars: calls.reduce((n, c) => n + c.outputChars, 0),
    // 에이전트가 한 번 더 읽는 도구 결과. 전에는 설명 모델의 글, 이제는 결과 표 글.
    toolResultChars: agent && result ? String(result.text || "").length : 0,
    rowCount: result?.draft?.rowCount ?? null,
    text: result?.text || "",
    error,
  };
};

/** 모든 질문 × 경로 × 학교 규모. form_* 질문은 에이전트 경로에 없다(제출 표를 빼고 검색). */
export const measureSearchCost = async ({ executeSearch, hooks, sizes = ["small", "large"], paths = ["agent", "ui"] }) => {
  const out = [];
  for (const size of sizes) {
    const school = buildCostSchool(size);
    for (const path of paths) {
      for (const testCase of SEARCH_COST_CASES) {
        if (path === "agent" && testCase.submissionTables) continue;
        const r = await measureOne({ executeSearch, hooks, school, testCase, path });
        out.push({ size, path, id: testCase.id, type: testCase.type, ...r });
      }
    }
  }
  return out;
};

/** 검색 실행 흐름(runSearch)에 넣을 deps. hooks로 모델·실행만 바꾼다. */
export const costDeps = (hooks) => ({
  generateText: (req) => hooks.generateText(req),
  resolveProvider: () => "openai",
  resolveModel: () => "gpt-4o-mini",
  logAIUsage: () => {},
  buildSearchCatalog: (args) => hooks.school.buildSearchCatalog(args),
  peekSearchSchema: (args) => hooks.school.peekSearchSchema(args),
  loadCatalogTables: (specs, names, ctx) => hooks.school.loadCatalogTables(specs, names, ctx),
  countCatalogTable: (spec, ctx) => hooks.school.countCatalogTable(spec, ctx),
  runSelect: (sql, loaded) => hooks.runSelect(sql, loaded),
  isSearchStaff: () => false,
});
