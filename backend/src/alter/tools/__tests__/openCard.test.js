/** 누르지 않은 확인 카드를 말로 고치기(#2862, #2863). */
import { z } from "zod";
import { openCardFrom, openCardTools, openCardTurnData, cardChanges, keptShare } from "../../core/openCard.js";
import { judgeSystem, ON_CARD_LINE } from "../../routing/writeJudge.js";
import { loadRecord } from "../../skills/confirmationStore.js";
import { resetDispatchState } from "../../skills/dispatch.js";
import { defineTool } from "../defineTool.js";
import { createAgentTools } from "../registry.js";
import { proposeWrite } from "../writeConfirm.js";

const user = { _id: "teacher-1", auth: "member", userId: "t1", userName: "교사" };
const quiz = {
  title: "일차함수 짧은 퀴즈",
  questions: [
    { type: "choice", text: "기울기는?", options: ["1", "2", "3", "6"], answer: "2" },
    { type: "number", text: "y의 값은?", answer: "1" },
  ],
};
const without6 = { ...quiz, questions: [{ ...quiz.questions[0], options: ["1", "2", "3"] }, quiz.questions[1]] };

const tool = defineTool({
  name: "test_make_quiz",
  mcp: "off",
  label: "퀴즈 만들기",
  description: "테스트",
  input: z.object({ title: z.string(), questions: z.array(z.any()) }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "",
  meta: { kind: "write", channel: "tool", confirmation: "both", studentAllowed: false },
  promptHints: ["테스트"],
  propose: async (_ctx, data) => ({ summary: `「${data.title}」을 만듭니다.` }),
  commit: async () => ({ summary: "ok" }),
});

const turn = (message, pageContext = {}) => ({ academyId: "acad", user, seasonId: "s1", mode: "chat", message, userMessage: message, pageContext, turnFacts: {}, writeTurn: { issued: false } });
const firstCard = async () => {
  const out = await proposeWrite(tool, turn("퀴즈 만들어 줘"), quiz);
  return openCardFrom(await loadRecord("acad", out.confirmation.id), { userId: user._id });
};

describe("누르지 않은 확인 카드 고치기", () => {
  beforeEach(() => resetDispatchState());

  it("카드에 담긴 값을 그대로 이번 턴 자료로 싣고, 그 도구를 쓸 수 있게 한다", async () => {
    const card = await firstCard();
    expect(card.items).toEqual([{ toolName: "test_make_quiz", input: quiz }]);
    expect(openCardTurnData(card)).toContain('"options":["1","2","3","6"]');
    expect(openCardTools({ pageContext: { openCard: card } })).toEqual(["test_make_quiz"]);
    expect(createAgentTools({ work: [], cardTools: ["create_activity"] }).map((one) => one.name)).toContain("create_activity");
  });

  it("남의 카드·쓴 카드·지난 카드·너무 긴 카드는 싣지 않는다", async () => {
    const card = await firstCard();
    const record = await loadRecord("acad", card.id);
    expect(openCardFrom(record, { userId: "other" })).toBeNull();
    expect(openCardFrom({ ...record, consumed: true }, { userId: user._id })).toBeNull();
    expect(openCardFrom(record, { userId: user._id, now: Date.now() + 25 * 60 * 60 * 1000 })).toBeNull();
    expect(openCardTurnData({ id: "x", items: [{ toolName: "a", input: { text: "가".repeat(17000) } }] })).toBe("");
  });

  it("취소한 카드의 값도 싣고, 고친 카드가 나와도 닫을 앞 카드는 없다(#2847 43묶음)", async () => {
    const card = await firstCard();
    const record = await loadRecord("acad", card.id);
    const openCard = openCardFrom({ ...record, consumed: true, status: "cancelled" }, { userId: user._id });
    expect(openCard).toMatchObject({ cancelled: true, items: [{ toolName: "test_make_quiz", input: quiz }] });
    expect(openCardTurnData(openCard)).toContain("사용자가 취소한 확인 카드");
    const out = await proposeWrite(tool, turn("1번 보기에서 6은 빼 줘", { openCard }), without6);
    expect(out.confirmation.replaces).toBeUndefined();
    expect(out.summary).toContain("questions[1].options[4]: 6 → (없음)");
  });

  it("고친 카드가 나오면 앞 카드를 닫고, 달라진 곳을 모델에게 알린다", async () => {
    const openCard = await firstCard();
    const out = await proposeWrite(tool, turn("1번 보기에서 6은 빼 줘", { openCard }), without6);
    expect(out.confirmation.replaces).toBe(openCard.id);
    expect(await loadRecord("acad", openCard.id)).toMatchObject({ consumed: true, status: "cancelled", closedBy: "revised" });
    expect(out.summary).toContain("questions[1].options[4]: 6 → (없음)");
  });

  it("같은 턴에 되돌려 다시 부르면 카드 하나로 바뀐다(제목이 달라도)", async () => {
    const openCard = await firstCard();
    const ctx = turn("1번 보기에서 6은 빼 줘", { openCard });
    await proposeWrite(tool, ctx, { ...without6, title: "다른 제목" });
    const again = await proposeWrite(tool, ctx, without6);
    expect(ctx.writeTurn.items).toHaveLength(1);
    expect(again.confirmation.replaces).toBe(openCard.id);
  });

  it("하나 더 만들라는 말이거나 다른 내용이면 앞 카드를 두고 닫지 않는다", async () => {
    const openCard = await firstCard();
    const more = await proposeWrite(tool, turn("비슷한 퀴즈 하나 더 만들어 줘", { openCard }), { ...quiz, title: "둘째" });
    const other = await proposeWrite(tool, turn("영어 퀴즈 만들어 줘", { openCard }), { title: "영어 단어", questions: [{ type: "choice", text: "apple?", options: ["사과", "배"], answer: "사과" }] });
    expect([more.confirmation.replaces, other.confirmation.replaces]).toEqual([undefined, undefined]);
    expect((await loadRecord("acad", openCard.id)).consumed).toBe(false);
  });

  it("앞 카드의 두 가지 가운데 하나만 고치면 앞 카드를 닫지 않고 알린다", async () => {
    const one = await firstCard();
    const openCard = { ...one, items: [...one.items, { toolName: "write_post", input: { title: "안내", text: "글" } }] };
    const out = await proposeWrite(tool, turn("1번 보기에서 6은 빼 줘", { openCard }), without6);
    expect(out.confirmation.replaces).toBeUndefined();
    expect(out.summary).toContain("앞 카드에 함께 있던 1가지는 이 카드에 없어");
  });

  it("여럿 가운데 하나를 빼면 앞 카드를 닫고 빠진 것을 알린다(#3223 83묶음)", async () => {
    const one = await firstCard();
    const openCard = { ...one, items: [...one.items, { toolName: "test_make_quiz", input: { title: "독서 골든벨", questions: [{ text: "주인공은?" }] } }] };
    const out = await proposeWrite(tool, turn("독서 골든벨은 빼 줘", { openCard }), quiz);
    expect(out.confirmation.replaces).toBe(one.id);
    expect((await loadRecord("acad", one.id)).consumed).toBe(true);
    expect(out.summary).toContain("「독서 골든벨」");
    expect(out.guide || "").not.toContain("글자까지 같습니다");
  });

  it("고쳐 달라는데 카드가 그대로면, 또는 앞 값이 남았으면 모델에게 알린다(#2847 30묶음)", async () => {
    const openCard = await firstCard();
    const same = await proposeWrite(tool, turn("1장으로 줄여 줘", { openCard }), quiz);
    expect(same.guide).toContain("앞 카드와 글자까지 같습니다");
    const plan = { title: "이동은 45인승 버스 2대", questions: [{ text: "버스 45인승 2대", answer: "1" }, { text: "입장료", answer: "10,000원" }] };
    const first = await proposeWrite(tool, turn("만들어 줘"), plan);
    const card = openCardFrom(await loadRecord("acad", first.confirmation.id), { userId: user._id });
    const out = await proposeWrite(tool, turn("40인승으로 바꿔 줘", { openCard: card }), { ...plan, questions: [{ ...plan.questions[0], text: "버스 40인승 2대" }, plan.questions[1]] });
    expect(out.guide).toContain("앞 값이 남아 있습니다");
  });

  it("값이 남은 몫과 달라진 곳을 센다", () => {
    expect(keptShare(quiz, quiz)).toBe(1);
    expect(keptShare(quiz, without6)).toBeGreaterThan(0.8);
    expect(cardChanges(quiz, quiz)).toEqual([]);
  });

  it("판단기는 카드가 있다는 사실만 받고 카드 값은 받지 않는다", () => {
    expect(judgeSystem(tool, [], [], { onCard: true })).toContain(ON_CARD_LINE);
    expect(judgeSystem(tool)).not.toContain(ON_CARD_LINE);
  });
});
