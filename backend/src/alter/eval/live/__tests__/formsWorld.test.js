/** 양식 채우기 묶음(cases/forms.js): 가상 활동이 도구까지 닿고, 화면 요청으로는 넣을 수 없는가. */
import { readFileSync } from "node:fs";
import submitFormResponse from "../../../tools/defs/submitFormResponse.tool.js";
import { EVAL_CASE_SETS } from "../cases/index.js";
import { inProcessTurn } from "../inProcessTurn.js";
import { checkCase } from "../qualityScore.js";
import { worldOf } from "../worlds/index.js";

test("문제마다 가상 활동이 있고, 그 활동을 도구가 읽는다", async () => {
  for (const one of EVAL_CASE_SETS.forms.cases) expect(typeof worldOf(one.world)?.deps.respondFormById).toBe("function");
  const { context, deps } = worldOf("proposal");
  const out = await submitFormResponse.propose({ user: { _id: "u", academyId: "a", userName: "김하늘" }, academyId: "a", timeZone: "Asia/Seoul", pageContext: context, deps }, {});
  expect(out.summary).toContain("행정(회람)");
  expect(worldOf("constructor")).toBeNull();
});

test("자료는 요청 본문이 아니라 서버 안 칸으로 넘긴다", async () => {
  let seen;
  const deps = { a: 1 };
  await inProcessTurn(async (req, res) => { seen = req; res.status(200).send({ text: "x" }); })({ user: {}, message: "가", deps });
  expect(seen._alterEvalDeps).toBe(deps);
  expect(JSON.stringify(seen.body)).not.toContain("deps");
});

test("카드 항목의 글까지 채점한다", () => {
  const done = { message: "카드를 확인하세요.", confirmation: { skill: "submit_form_response", details: [{ fields: [{ label: "본문", value: "합계 129,000원  끝." }], note: "임시 저장" }] } };
  const expectOf = { anyOf: ["confirm:submit_form_response"], includes: ["129,000", "임시 저장"] };
  expect(checkCase({ id: "x", world: "proposal", expect: expectOf }, { done }).reasons).toEqual([]);
  expect(checkCase({ id: "x", expect: expectOf }, { done }).pass).toBe(false);
});

test("측정 요청이 받는 묶음 이름과 서버의 묶음이 같다(이름을 빠뜨리면 요청이 읽히지 않는다)", () => {
  const file = readFileSync(new URL("../../../../../../.github/scripts/alterEvalRequest.mjs", import.meta.url), "utf8");
  const names = [...file.match(/SETS = Object\.freeze\(\[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  expect(names.sort()).toEqual(Object.keys(EVAL_CASE_SETS).sort());
});
