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

test("#772 보기가 가리킨 대상 id(ref)를 카드에 함께 싣는다", async () => {
  const result = await askUser.handler(
    { turnFacts: {} },
    { question: "어느 글인가요?", options: [{ label: "댓글이 달린 글", ref: "6a1f0c2b9e8d7f6a5b4c3d2e" }, { label: "조회 14회 글" }] }
  );
  expect(result.ask.options).toEqual([
    { label: "댓글이 달린 글", description: undefined, ref: "6a1f0c2b9e8d7f6a5b4c3d2e" },
    { label: "조회 14회 글", description: undefined, ref: undefined },
  ]);
});
