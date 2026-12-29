/** 추천 글을 답과 함께 받기(agent/nextAsk.js): 모델을 따로 부르지 않고, 보여도 되는 것만 남긴다. */
import { createNextAsk, nextAskNote } from "../nextAsk.js";
import { runAlterAgent } from "../runAlterAgent.js";

const answers = (...texts) => {
  const box = { calls: 0, systems: [] };
  box.provider = {
    generate: async ({ systemInstruction }) => {
      box.systems.push(systemInstruction);
      const text = texts[Math.min(box.calls, texts.length - 1)];
      box.calls += 1;
      return { text, toolCalls: [] };
    },
  };
  return box;
};

const run = (box, { ctx = {}, message = "이번 주 일정 알려 줘", mode = "chat" } = {}) =>
  runAlterAgent({
    ctx: { academy: {}, user: { _id: "u1" }, findStudentNames: async () => ["김하늘별"], ...ctx },
    input: { message },
    mode,
    tools: [],
    provider: box.provider,
  });

const taken = async (line, { ctx = {}, message = "이번 주 일정 알려 줘", result = {} } = {}) => {
  const nextAsk = createNextAsk({ ctx: { findStudentNames: async () => ["김하늘별"], ...ctx }, input: { message } });
  await nextAsk.wrap(async () => ({ text: `답\n<next>${line}</next>`, toolCalls: [] }))({});
  return nextAsk.take({ text: "답", ...result });
};

describe("답과 함께 받기", () => {
  it("한 번의 호출에서 답과 추천을 나누고, 답에는 표시가 남지 않는다", async () => {
    const box = answers("이번 주 일정은 세 개예요.\n<next>다음 주 일정도 보여 줘</next>");
    const result = await run(box);
    expect(box.calls).toBe(1);
    expect(result.text).toBe("이번 주 일정은 세 개예요.");
    expect(result.nextAsk).toBe("다음 주 일정도 보여 줘");
    expect(box.systems[0]).toContain(nextAskNote("ko"));
  });

  it("추천이 없으면 빈 글이다", async () => {
    expect((await run(answers("이번 주 일정은 세 개예요."))).nextAsk).toBe("");
  });

  it("사람이 보지 않는 예약 실행에는 안내도 추천도 없다", async () => {
    const box = answers("이번 주 일정은 세 개예요.\n<next>다음 주 일정도 보여 줘</next>");
    const result = await run(box, { mode: "schedule" });
    expect(box.systems[0]).not.toContain("<next>");
    expect(result.text).not.toContain("<next>");
    expect(result.nextAsk).toBe("");
  });

  it("도구를 부른 응답의 추천은 남기지 않고 마지막 답의 것만 쓴다", async () => {
    const nextAsk = createNextAsk({ ctx: {}, input: { message: "일정 알려 줘" } });
    await nextAsk.wrap(async () => ({ text: "<next>먼저 것을 보여 줘</next>", toolCalls: [{ name: "x" }] }))({});
    expect(await nextAsk.take({ text: "답" })).toBe("");
  });
});

describe("보여도 되는 추천만", () => {
  it("저장·전송을 시키는 추천은 버린다", async () => {
    expect(await taken("이 글을 보드에 올려 줘")).toBe("");
    expect(await taken("표로 정리해서 보여 줘")).toBe("표로 정리해서 보여 줘");
  });

  it("학생 이름이 든 추천은 버리고, 이름 명단을 못 읽어도 버린다", async () => {
    expect(await taken("김하늘별 학생 출결도 보여 줘")).toBe("");
    const findStudentNames = async () => { throw new Error("db"); };
    expect(await taken("다음 주 일정도 보여 줘", { ctx: { findStudentNames } })).toBe("");
  });

  it("누를 카드나 고를 보기가 있는 답에는 추천하지 않는다", async () => {
    for (const result of [{ confirmation: { id: "c" } }, { ask: { id: "a" } }, { scheduleProposal: {} }, { text: "" }]) {
      expect(await taken("다음 주 일정도 보여 줘", { result })).toBe("");
    }
  });

  it("영어 화면에는 영어 추천만 보인다(한국어로 물었어도)", async () => {
    const ctx = { academy: { i18nEnabled: true }, user: { locale: "en" } };
    expect(await taken("다음 주 일정도 보여 줘", { ctx })).toBe("");
    expect(await taken("Summarize the notes from last week", { ctx })).toBe("Summarize the notes from last week");
    expect(createNextAsk({ ctx, input: { message: "일정 알려 줘" } }).note).toBe(nextAskNote("en"));
  });
});
