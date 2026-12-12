/**
 * 검색 비용 회귀 시험(2026-12-12 검색 토큰 줄이기).
 * 가짜 학교에서 대본 모델로 검색 흐름을 돌려 모델 호출 수와 프롬프트 크기를 확인한다.
 */
import { runSearch } from "../../../../services/alterSearchRun.js";
import { costDeps, measureOne, measureSearchCost } from "../searchCost.js";
import { SEARCH_COST_CASES } from "../searchCostCases.js";
import { buildCostSchool } from "../searchCostSchool.js";

const hooks = {};
const deps = costDeps(hooks);
const executeSearch = (args) => runSearch(args, deps);
const caseOf = (id) => SEARCH_COST_CASES.find((c) => c.id === id);
const run = (id, { size = "small", path = "agent" } = {}) =>
  measureOne({ executeSearch, hooks, school: buildCostSchool(size), testCase: caseOf(id), path });

describe("에이전트 경로: 설명 모델 없이 결과 표를 넘긴다", () => {
  test("검색 1건이 SQL 작성 1번으로 끝난다", async () => {
    const r = await run("grade-counts");
    expect(r.error).toBe("");
    expect(r.calls.map((c) => c.kind)).toEqual(["sql"]);
    expect(r.text).toContain("학년\t학생 수");
    expect(r.text).toContain("합=60");
    expect(r.text).not.toMatch(/SELECT|FROM registrations/i);
  });

  test("모호한 평균 질문에는 되묻기 안내가 붙는다", async () => {
    const r = await run("ambiguous-average");
    expect(r.text).toMatch(/되물으세요/);
  });

  test("값이 모두 있는 0건은 다시 묻지 않는다", async () => {
    const r = await run("true-zero");
    expect(r.llmCalls).toBe(1);
    expect(r.rowCount).toBe(0);
  });

  test("저장값에 없는 조건 값은 실제 값을 알려 주고 한 번 다시 묻는다", async () => {
    const seen = [];
    const testCase = {
      ...caseOf("class-title-space"),
      sql: (prompt, n) => {
        seen.push(prompt);
        return caseOf("class-title-space").sql(prompt, n);
      },
    };
    const r = await measureOne({ executeSearch, hooks, school: buildCostSchool("small"), testCase, path: "agent" });
    expect(r.llmCalls).toBe(2);
    expect(r.rowCount).toBe(1);
    expect(seen[1]).toContain("class_title = '공통수학' → 저장값에 없음");
    expect(seen[1]).toContain("공통 수학");
  });
});

describe("화면 검색 경로: 고른 표만 싣고 나머지는 이름만", () => {
  test("활동 표가 60개여도 질문과 맞는 표의 DDL만 싣는다", async () => {
    const seen = [];
    const testCase = {
      ...caseOf("form-ratio"),
      sql: (prompt, n) => {
        seen.push(prompt);
        return caseOf("form-ratio").sql(prompt, n);
      },
    };
    const r = await measureOne({ executeSearch, hooks, school: buildCostSchool("large"), testCase, path: "ui" });
    expect(r.rowCount).toBe(2);
    expect(seen[0]).toContain(`CREATE TABLE "form_컴퓨터_신청" (`);
    expect(seen[0]).not.toContain(`CREATE TABLE "form_급식_만족도_설문" (`);
    expect(seen[0]).toContain("form_급식_만족도_설문");
  });

  test("이름만 알린 표를 모델이 청하면 그 표의 DDL을 더해 다시 묻는다", async () => {
    const r = await run("survey-generic", { size: "large", path: "ui" });
    expect(r.calls.map((c) => c.kind)).toEqual(["sql", "sql", "summary"]);
    expect(r.rowCount).toBe(1);
  });

  test("설명 프롬프트에는 대화 기록을 싣지 않는다", async () => {
    const r = await run("grade-counts", { path: "ui" });
    expect(r.calls.map((c) => c.kind)).toEqual(["sql", "summary"]);
    expect(r.calls[1].promptChars).toBeLessThan(r.calls[0].promptChars);
  });
});

test("전체 질문의 비용 상한(가짜 학교, 글자 수)", async () => {
  const all = await measureSearchCost({ executeSearch, hooks });
  for (const r of all) expect(r.error).toBe("");
  const per = (size, path) => {
    const sel = all.filter((r) => r.size === size && r.path === path);
    return {
      calls: sel.reduce((n, r) => n + r.llmCalls, 0) / sel.length,
      chars: sel.reduce((n, r) => n + r.promptChars + r.outputChars + r.toolResultChars, 0) / sel.length,
    };
  };
  // 2026-12-12 측정: 고치기 전 에이전트 2.33회·건당 6.4천(작은 학교)·8.0천(큰 학교) 글자, 화면 큰 학교 3.3만 글자.
  expect(per("small", "agent").calls).toBeLessThanOrEqual(1.3);
  expect(per("large", "agent").chars).toBeLessThan(5000);
  expect(per("large", "ui").chars).toBeLessThan(10000);
});
