import { z } from "zod";
import { registerAuditPort } from "../../skills/auditPort.js";
import { loadRecord } from "../../skills/confirmationStore.js";
import { redeemDispatch, resetDispatchState } from "../../skills/dispatch.js";
import { finishResume, prepareResume, resumeCardId } from "../../skills/planResume.js";
import { CLAIM_STALE_MS } from "../../core/stepResume.js";
import { defineTool } from "../defineTool.js";
import { getTool } from "../registry.js";
import { writeDeps } from "../writeConfirm.js";

const user = { _id: "teacher-1", auth: "member", userId: "t1", userName: "교사" };
const message = "공지 글 써서 올리고 공개로 바꿔 줘. 끝나면 내 수업 목록 보여 줘";

let nextId = 0;
const commit = jest.fn();
const writeTool = defineTool({
  name: "test_resume_write",
  label: "테스트 쓰기",
  description: "테스트",
  input: z.object({ title: z.string().min(1) }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: false,
  effect: "write",
  chatOnly: true,
  needsConfirm: true,
  refresh: "",
  meta: { kind: "write", channel: "tool", confirmation: "both", studentAllowed: false },
  promptHints: ["테스트"],
  propose: async (_ctx, data) => ({ summary: `「${data.title}」을 저장합니다.` }),
  commit,
});

const turnCtx = (extra = {}) => ({
  academyId: "acad",
  user,
  seasonId: "season-1",
  mode: "chat",
  userMessage: message,
  taskRequest: message,
  writeTurn: { issued: false },
  ...extra,
});
const steps = [
  { tool: "write_post", purpose: "공개로 바꾸기", quote: "공개로 바꿔 줘" },
  { tool: "get_my_courses", purpose: "수업 목록 보여 주기", quote: "내 수업 목록 보여 줘" },
];
const redeem = (id, action = "proceed") => redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: id, action });
const resumeOf = (cardId, extra = {}) =>
  prepareResume({ academyId: "acad", userId: "teacher-1", cardId, seasonId: "season-1", conversationId: "", ...extra });

/** 처음 카드를 내고 남은 단계를 붙인 뒤 누른다. */
const firstCard = async () => {
  const ctx = turnCtx();
  const card = await writeTool.handler(ctx, { title: "공지" });
  await getTool("defer_steps").handler(ctx, { steps });
  const done = await redeem(card.confirmation.id);
  return { cardId: card.confirmation.id, done };
};

describe("남은 단계를 카드 id로 잇는다(#866 2차)", () => {
  beforeEach(() => {
    resetDispatchState();
    registerAuditPort(() => {});
    nextId = 0;
    commit.mockImplementation(async () => ({ summary: "글을 저장했습니다.", saved: { kind: "post", id: `post${++nextId}` } }));
    writeDeps.current = { resolveAccess: async () => ({ school: { _id: "school-1" }, registration: { role: "teacher" }, academy: {} }) };
  });
  afterAll(() => {
    writeDeps.current = null;
  });

  it("본문의 resume 값은 카드 id 모양만 받는다", () => {
    expect(resumeCardId({})).toBeNull();
    expect(resumeCardId({ resume: { cardId: "a".repeat(32) } })).toBe("a".repeat(32));
    expect(() => resumeCardId({ resume: { cardId: "../x" } })).toThrow(/올바르지/);
    expect(() => resumeCardId({ resume: "a".repeat(32) })).toThrow(/올바르지/);
  });

  it("저장한 글 id를 계획에 남기고, 화면에는 이어 할 카드 id만 준다", async () => {
    const { cardId, done } = await firstCard();
    expect(done.plan).toMatchObject({ cardId, state: "open" });
    expect(JSON.stringify(done.plan)).not.toContain("post1");
    const record = await loadRecord("acad", cardId);
    expect(record.payload.plan.saved).toEqual({ kind: "post", id: "post1" });
  });

  it("다른 사용자·다른 학기·다른 대화의 카드는 잇지 않는다", async () => {
    const { cardId } = await firstCard();
    await expect(resumeOf(cardId, { userId: "teacher-2" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(resumeOf(cardId, { seasonId: "season-2" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const record = await loadRecord("acad", cardId);
    record.conversationId = "conv-1";
    await expect(resumeOf(cardId, { conversationId: "conv-2" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("쓰기 단계는 새 카드를 받고, 그 카드를 누르면 처음 카드의 계획에 적힌다. 읽기 단계는 턴이 끝나면 완료다", async () => {
    const { cardId } = await firstCard();
    const one = await resumeOf(cardId);
    expect(one.n).toBe(1);
    expect(one.message).toContain('"공개로 바꿔 줘"(write_post)');
    expect(one.message).toContain("post id post1");
    expect(one.label.startsWith("남은 단계 이어 하기 1/")).toBe(true);
    expect(one.label).not.toContain("post id");
    // 같은 단계를 겹쳐 이으면 하나만 통과한다.
    await expect(resumeOf(cardId)).rejects.toMatchObject({ code: "PLAN_BUSY" });

    // 이어 한 턴: 새 계획은 만들지 않고, 새 카드는 처음 카드를 가리킨다.
    const ctx = turnCtx({ writeTurn: one.writeTurn });
    expect((await getTool("defer_steps").handler(ctx, { steps })).error).toBe("IN_RESUME");
    const card = await writeTool.handler(ctx, { title: "공지 공개" });
    const second = await loadRecord("acad", card.confirmation.id);
    expect(second.payload.planRef).toEqual({ cardId, n: 1 });
    expect(second.payload.plan).toBeUndefined();
    const waiting = await finishResume({ academyId: "acad", resume: one, ok: true });
    // 카드를 누르기 전에는 승인 필요(#877). 같은 단계를 다시 잇지 않는다(10분이 지나도).
    expect(waiting).toMatchObject({ cardId, steps: [{ n: 1, status: "awaiting" }, { n: 2, status: "pending" }] });
    expect(waiting.lines[0]).toContain("승인 필요");
    const homePlan = (await loadRecord("acad", cardId)).payload.plan;
    expect(homePlan.steps[0]).toMatchObject({ status: "awaiting", cardId: card.confirmation.id });
    expect(homePlan.current).toBeUndefined();
    await expect(resumeOf(cardId, { now: Date.now() + CLAIM_STALE_MS + 1 })).rejects.toMatchObject({ code: "PLAN_AWAITING" });

    const pressed = await redeem(card.confirmation.id);
    expect(pressed.plan).toMatchObject({ cardId, steps: [{ n: 1, status: "done" }, { n: 2, status: "pending" }] });
    expect((await loadRecord("acad", cardId)).payload.plan.saved).toEqual({ kind: "post", id: "post2" });

    const two = await resumeOf(cardId);
    expect(two.n).toBe(2);
    const shown = await finishResume({ academyId: "acad", resume: two, ok: true });
    expect(shown).toMatchObject({ cardId, state: "open", steps: [{ status: "done" }, { status: "done" }] });
    const plan = (await loadRecord("acad", cardId)).payload.plan;
    expect(plan.steps.map((step) => step.status)).toEqual(["done", "done"]);
    await expect(resumeOf(cardId)).rejects.toMatchObject({ code: "PLAN_DONE" });
  });

  it("이어 한 턴의 카드를 취소하면 남은 단계를 모두 버린다", async () => {
    const { cardId } = await firstCard();
    const one = await resumeOf(cardId);
    const card = await writeTool.handler(turnCtx({ writeTurn: one.writeTurn }), { title: "공지 공개" });
    const cancelled = await redeem(card.confirmation.id, "cancel");
    expect(cancelled.plan).toMatchObject({ cardId, state: "cancelled" });
    expect(commit).toHaveBeenCalledTimes(1);
    await expect(resumeOf(cardId, { now: Date.now() + CLAIM_STALE_MS + 1 })).rejects.toMatchObject({ code: "PLAN_DONE" });
  });

  it("다른 사람의 카드를 가리키는 표시는 무시한다", async () => {
    const { cardId } = await firstCard();
    const one = await resumeOf(cardId);
    const card = await writeTool.handler(turnCtx({ user: { ...user, _id: "teacher-2" }, writeTurn: one.writeTurn }), { title: "남의 카드" });
    const pressed = await redeemDispatch({ academyId: "acad", actorId: "teacher-2", user: { ...user, _id: "teacher-2" }, confirmationId: card.confirmation.id, action: "proceed" });
    expect(pressed.plan).toBeUndefined();
    expect((await loadRecord("acad", cardId)).payload.plan.steps[0].status).toBe("pending");
  });

  it("승인 필요 단계의 카드가 만료되면 그 단계를 다시 잇고 새 카드를 받는다(#877)", async () => {
    const { cardId } = await firstCard();
    const one = await resumeOf(cardId);
    const card = await writeTool.handler(turnCtx({ writeTurn: one.writeTurn }), { title: "공지 공개" });
    await finishResume({ academyId: "acad", resume: one, ok: true });
    const expiresAt = new Date((await loadRecord("acad", card.confirmation.id)).expiresAt).getTime();

    const again = await resumeOf(cardId, { now: expiresAt + 1 });
    expect(again.n).toBe(1);
    const fresh = await writeTool.handler(turnCtx({ writeTurn: again.writeTurn }), { title: "공지 공개" });
    expect(fresh.confirmation.id).not.toBe(card.confirmation.id);
    await finishResume({ academyId: "acad", resume: again, ok: true });
    expect((await loadRecord("acad", cardId)).payload.plan.steps[0]).toMatchObject({ status: "awaiting", cardId: fresh.confirmation.id });
  });
  describe("#1176 #1177 카드가 이미 한 일은 다시 하지 않는다", () => {
    const own = "공지 글을 써 줘. 저장한 뒤에는 저장한 제목을 보여줘. 그다음 공개로 바꿔 줘";
    const showFirst = [
      { tool: "write_post", purpose: "저장한 제목 보여 주기", quote: "저장한 제목을 보여줘" },
      { tool: "write_post", purpose: "공개로 바꾸기", quote: "공개로 바꿔 줘" },
    ];
    const cardWith = async (planSteps) => {
      const ctx = turnCtx({ userMessage: own, taskRequest: own });
      const card = await writeTool.handler(ctx, { title: "공지" });
      await getTool("defer_steps").handler(ctx, { steps: planSteps });
      return card.confirmation.id;
    };

    it("보여 주기 단계는 쓰기 도구를 적어도 읽기이고, 다른 도구가 다시 읽은 값으로는 끝내지 않는다", async () => {
      commit.mockImplementation(async () => ({ summary: "글을 저장했습니다.", readBack: "제목: 공지", saved: { kind: "post", id: "post9" } }));
      const cardId = await cardWith(showFirst);
      expect((await loadRecord("acad", cardId)).payload.plan.steps[0]).toMatchObject({ kind: "read", show: true, status: "pending" });
      const done = await redeem(cardId);
      expect(done.text).toContain("제목: 공지");
      // 카드의 도구(test_resume_write)와 단계의 도구(write_post)가 달라 그 단계는 이어 하기로 남는다.
      expect(done.plan.steps.map((step) => step.status)).toEqual(["pending", "pending"]);
    });

    it("다시 읽은 값이 없으면 보여 주기 단계를 이어 하되, 그 턴은 저장 도구로 카드를 내지 않는다", async () => {
      const cardId = await cardWith(showFirst);
      await redeem(cardId);
      const one = await resumeOf(cardId);
      expect(one.message).toContain("이 단계는 보여 주기입니다");
      const refused = await writeTool.handler(turnCtx({ writeTurn: one.writeTurn }), { title: "공지" });
      expect(refused).toMatchObject({ error: "READ_STEP" });
      expect(refused.confirmation).toBeUndefined();
      const after = await finishResume({ academyId: "acad", resume: one, ok: true });
      expect(after.steps[0]).toMatchObject({ status: "done" });
      expect(commit).toHaveBeenCalledTimes(1);
    });

    it("앞 카드와 같은 저장을 다시 부르면 카드를 내지 않고 그 단계를 이미 된 것으로 적는다", async () => {
      const cardId = await cardWith([{ tool: "write_post", purpose: "카드에서 글 저장", quote: "공개로 바꿔 줘" }]);
      await redeem(cardId);
      const one = await resumeOf(cardId);
      const again = await writeTool.handler(turnCtx({ writeTurn: one.writeTurn }), { title: "공지" });
      expect(again.confirmation).toBeUndefined();
      expect(again.summary).toContain("앞 확인 카드가 이미 했습니다");
      const after = await finishResume({ academyId: "acad", resume: one, ok: true });
      expect(after.steps[0]).toMatchObject({ status: "done" });
      expect((await loadRecord("acad", cardId)).payload.plan.steps[0].note).toBe("이미 되어 있어 다시 저장하지 않음");
      expect(commit).toHaveBeenCalledTimes(1);
    });
  });
});
