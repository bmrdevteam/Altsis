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

// #796 재검증: 홍길동 17명에 보기 버튼 6개만 보여 몇 명 중 몇 명인지 알 수 없었다.
test("후보가 보기보다 많으면 카드가 후보 수를 알리고 직접 입력을 연다", async () => {
  const six = Array.from({ length: 6 }, (_, i) => ({ label: `홍길동0${i + 1} 2학년` }));
  const ctx = { turnFacts: { candidatePool: { query: "홍길동", total: 17, more: false } } };
  const result = await askUser.handler(ctx, { question: "누구를 초대할까요?", options: six, allowText: false });
  expect(result.ask.facts).toBe("「홍길동」 후보가 17명이라 6명만 보기로 보입니다. 다른 사람은 이름과 번호를 직접 입력해 주세요.");
  expect(result.ask.allowText).toBe(true);
  // 사람을 고르는 카드에는 "알아서 정해 줘"가 없다(#796 그록 12/15).
  expect(result.ask.decideForMe).toBe(false);
  const fits = await askUser.handler({ turnFacts: { candidatePool: { query: "하늘", total: 2 } } }, { question: "누구?", options });
  expect(fits.ask.facts).toBeUndefined();
  expect(fits.ask.decideForMe).toBe(false);
  const plain = await askUser.handler({ turnFacts: {} }, { question: "어떤 글?", options });
  expect(plain.ask.decideForMe).toBe(true);
});

// #821: 점검할 문장을 적어 주었는데 "어느 수업의 생활기록부 문장을 점검할까요?"를 되물었다.
test("점검할 문장을 요청 글에 적어 준 턴에는 되묻기 카드를 내지 않는다", async () => {
  const ctx = { userMessage: "생활기록부 문장을 점검해줘. 문장은 '수업에 적극적으로 참여함'이야", turnFacts: {} };
  const result = await askUser.handler(ctx, { question: "어느 수업의 생활기록부 문장을 점검할까요?", options });
  expect(result.ask).toBeUndefined();
  expect(result.error).toContain("되묻지 않았습니다");
  const plain = await askUser.handler({ userMessage: "생활기록부 점검해 줘", turnFacts: {} }, { question: "어느 수업?", options });
  expect(plain.ask).toBeDefined();
});
