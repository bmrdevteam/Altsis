import askUser, { decisionFactsLine } from "../defs/askUser.tool.js";

// 2026-12-11 4차 측정: 수강신청을 열지 되물으면서 지금 열렸는지 닫혔는지를 빼서 모른 채 고르게 했다.
const facts = [
  { text: "수강신청 권한(교사) (2026-2학기) 닫힘", value: "닫힘" },
  { text: "수강신청 권한(학생) (2026-2학기) 닫힘", value: "닫힘" },
];
const options = [{ label: "교사 권한" }, { label: "학생 권한" }];

test("이 턴에 읽은 지금 값을 되묻기 카드에 붙인다", async () => {
  const ctx = { turnFacts: { decisionFacts: facts } };
  const result = await askUser.handler(ctx, { question: "어느 쪽을 열까요?", options });
  expect(result.ask.question).toBe("어느 쪽을 열까요?");
  expect(result.ask.facts).toBe("지금: 수강신청 권한(교사) (2026-2학기) 닫힘, 수강신청 권한(학생) (2026-2학기) 닫힘");
});

test("질문이 이미 지금 값을 말하거나 읽은 값이 없으면 붙이지 않는다", async () => {
  expect(decisionFactsLine(facts, "둘 다 닫힘인데 어느 쪽을 열까요?")).toBe("");
  expect(decisionFactsLine([], "어느 쪽을 열까요?")).toBe("");
  const result = await askUser.handler({ turnFacts: {} }, { question: "어느 쪽을 열까요?", options });
  expect(result.ask.facts).toBeUndefined();
});
