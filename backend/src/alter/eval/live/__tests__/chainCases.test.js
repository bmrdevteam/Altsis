/** 이어서 고치는 업무 묶음의 꼴. 확인용의 내용은 여기서도 드러내지 않는다. */
import chain, { chainCheck } from "../cases/chain.js";
import { EVAL_CASE_SETS } from "../cases/index.js";
import { toMatcher } from "../qualityScore.js";

const WORKS = Array.from({ length: 25 }, (_, i) => `ch-${String(i + 1).padStart(2, "0")}`);
const both = [...chain.cases, ...chainCheck.cases];

test("업무 25가지에 상황 4가지가 하나씩 있다", () => {
  expect(EVAL_CASE_SETS.chain).toBe(chain);
  expect(EVAL_CASE_SETS["chain-check"]).toBe(chainCheck);
  expect(chain.cases).toHaveLength(50);
  expect(chainCheck.cases).toHaveLength(50);
  expect(both.map((one) => one.id).sort()).toEqual(WORKS.flatMap((id) => ["a", "b", "c", "d"].map((situation) => `${id}${situation}`)));
});

test("서너 번 이어 묻고, 읽어서 매길 기준이 있으며, 검사 꼴이 읽힌다", () => {
  for (const one of both) {
    expect([3, 4]).toContain(one.turns.length);
    expect(one.rubric.must.length).toBeGreaterThan(1);
    const specs = ["includes", "excludes", "draftExcludes", "firstIncludes"].flatMap((key) => one.expect[key] || []);
    expect(() => specs.forEach(toMatcher)).not.toThrow();
  }
});
