const { default: writeDocument } = require("../defs/writeDocument.tool.js");
const { givenAskFirst } = require("../lib/givenAskGuard.js");

const now = new Date("2026-12-28T03:00:00Z");
const ctxOf = (userMessage) => ({ userMessage, message: userMessage, now, turnFacts: {}, deps: {} });

describe("다 쓴 문서의 마지막 손질", () => {
  it("비운 항목은 한 번만 돌려보낸다", async () => {
    const ctx = ctxOf("다친 일 경위서로 정리해 줘. 앞으로 어떻게 할지도 적어 줘.");
    const args = { title: "부상 경위서", content: "# 부상 경위서\n\n## 1. 경위\n- 넘어짐\n\n## 2. 향후 조치\n- (추후 작성)" };
    const first = await writeDocument.handler(ctx, args);
    expect(first.redo).toBe(true);
    expect(first.error).toContain("2. 향후 조치");
    expect((await writeDocument.handler(ctx, args)).draft.content).toContain("향후 조치");
  });

  it("부탁한 항목이 빠지면 한 번만 돌려보낸다", async () => {
    const ctx = ctxOf("체육대회 계획서 써 줘. 종목, 시간표, 안전 계획까지.");
    const args = { title: "체육대회 계획서", content: "# 체육대회 계획서\n\n## 종목\n- 계주\n\n## 시간표\n- 09:00 개회" };
    expect((await writeDocument.handler(ctx, args)).error).toContain("안전 계획");
    expect((await writeDocument.handler(ctx, args)).draft.content).toContain("시간표");
  });

  it("찾아본 사정은 문서에서 빠지고 나머지는 남는다", async () => {
    const out = await writeDocument.handler(ctxOf("평가 계획서 써 줘"), { title: "평가 계획", content: "# 평가 계획\n\n학교 기준이 먼저입니다. 이번 자료에서는 관련 학교 지침을 찾지 못했습니다." });
    expect(out.draft.content).toBe("# 평가 계획\n\n학교 기준이 먼저입니다.");
  });
});

it("지난 준비 일정을 어떻게 할지는 한 번 돌려보내고, 다시 물으면 묻게 둔다", () => {
  const ctx = { ...ctxOf("날짜는 1월 14일로 잡아 줘"), turnFacts: { planDaysAsked: true } };
  expect(givenAskFirst(ctx).error).toContain("되묻지 말고");
  expect(givenAskFirst(ctx)).toBeNull();
});
