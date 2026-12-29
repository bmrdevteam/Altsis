import { z } from "zod";
import { registerAuditPort } from "../../skills/auditPort.js";
import { loadRecord, setPlan } from "../../skills/confirmationStore.js";
import { redeemDispatch, resetDispatchState } from "../../skills/dispatch.js";
import { finishResume, prepareResume } from "../../skills/planResume.js";
import { cancelMyTask, listMyTasks } from "../../skills/taskActions.js";
import { closeConversationTasks, loadTask, resumableTask, taskFromPlan, TASK_KEEP_MS } from "../../skills/taskStore.js";
import { buildPlan, PLAN_TTL_MS, STEP_LIMIT } from "../../core/stepPlan.js";
import { defineTool } from "../defineTool.js";
import { getTool } from "../registry.js";
import { writeDeps } from "../writeConfirm.js";

const user = { _id: "teacher-1", auth: "member", userId: "t1", userName: "교사" };
const message = "공지 글 써서 올리고 공개로 바꿔 줘. 끝나면 내 수업 목록 보여 줘";

const commit = jest.fn(async () => ({ summary: "글을 저장했습니다.", saved: { kind: "post", id: "post1" } }));
const writeTool = defineTool({
  name: "test_task_write",
  mcp: "off",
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

const turnCtx = () => ({
  academyId: "acad",
  user,
  seasonId: "season-1",
  mode: "chat",
  conversationId: "conv-1",
  userMessage: message,
  taskRequest: message,
  writeTurn: { issued: false },
});
const steps = [
  { tool: "write_post", purpose: "공개로 바꾸기", quote: "공개로 바꿔 줘" },
  { tool: "get_my_courses", purpose: "수업 목록 보여 주기", quote: "내 수업 목록 보여 줘" },
];

/** 처음 카드를 내고 남은 단계를 붙인 뒤 누른다. */
const startTask = async () => {
  const ctx = turnCtx();
  const card = await writeTool.handler(ctx, { title: "공지", next_steps: steps });
  await redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: card.confirmation.id, action: "proceed" });
  const record = await loadRecord("acad", card.confirmation.id);
  return { cardId: card.confirmation.id, taskId: record.payload.plan.id };
};

describe("진행 중 작업(#877)", () => {
  beforeEach(() => {
    resetDispatchState();
    registerAuditPort(() => {});
    writeDeps.current = { resolveAccess: async () => ({ school: { _id: "school-1" }, registration: { role: "teacher" }, academy: {} }) };
  });
  afterAll(() => {
    writeDeps.current = null;
  });

  it("단계는 8개까지, 계획은 7일, 작업 사본은 30일 남는다", () => {
    expect(STEP_LIMIT).toBe(8);
    expect(PLAN_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(TASK_KEEP_MS).toBe(30 * 24 * 60 * 60 * 1000);
  });

  it("계획을 건 카드는 작업 사본을 남기고, 모델이 적은 quote와 도구 이름은 싣지 않는다", async () => {
    const { cardId, taskId } = await startTask();
    const task = await loadTask("acad", taskId);
    expect(task).toMatchObject({ taskId, cardId, userId: "teacher-1", seasonId: "season-1", conversationId: "conv-1", state: "open" });
    expect(task.title).toBe(message);
    expect(task.steps.map((step) => [step.n, step.purpose, step.status])).toEqual([
      [1, "공개로 바꿔 줘", "pending"],
      [2, "내 수업 목록 보여 줘", "pending"],
    ]);
    expect(task.steps.every((step) => !("quote" in step) && !("tool" in step))).toBe(true);
    // 계획을 건 첫 카드는 눌렀으니 완료다(완료 수가 요청 전체를 센다).
    expect(task.head).toEqual({ n: 0, purpose: "처음 확인 카드", status: "done" });
    expect(JSON.stringify(task)).not.toContain("write_post");

    const listed = await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-1" });
    expect(listed).toEqual([expect.objectContaining({ id: taskId, cardId, conversationId: "conv-1" })]);
    expect(listed[0].lines[0]).toBe("1. 공개로 바꿔 줘: 대기");
    // 다른 사람, 다른 학기에는 보이지 않는다.
    expect(await listMyTasks({ academyId: "acad", userId: "teacher-2", seasonId: "season-1" })).toEqual([]);
    expect(await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-2" })).toEqual([]);
  });

  it("단계를 이어 하면 사본도 따라 바뀌고, 다 하면 목록에서 빠진다", async () => {
    const { cardId, taskId } = await startTask();
    const resume = await prepareResume({ academyId: "acad", userId: "teacher-1", cardId, seasonId: "season-1", conversationId: "conv-1" });
    expect(resume.n).toBe(1);
    // 쓰기 단계가 카드를 내지 못하면 실패로 적고 뒤 단계는 건너뛴다.
    await finishResume({ academyId: "acad", resume, ok: true });
    const task = await loadTask("acad", taskId);
    expect(task.steps.map((step) => step.status)).toEqual(["failed", "skipped"]);
    expect(task.state).toBe("closed");
    expect(await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-1" })).toEqual([]);
  });

  it("그만두면 기다리던 단계를 건너뛰고, 만든 사람만 그만둘 수 있다", async () => {
    const { taskId } = await startTask();
    await expect(cancelMyTask({ academyId: "acad", userId: "teacher-2", taskId })).rejects.toMatchObject({ status: 404 });
    await expect(cancelMyTask({ academyId: "acad", userId: "teacher-1", taskId: "../x" })).rejects.toMatchObject({ status: 400 });
    const plan = await cancelMyTask({ academyId: "acad", userId: "teacher-1", taskId });
    expect(plan.state).toBe("cancelled");
    expect(plan.steps.every((step) => step.status === "skipped")).toBe(true);
    expect((await loadTask("acad", taskId)).state).toBe("cancelled");
    expect(await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-1" })).toEqual([]);
  });

  it("다른 턴이 단계를 하는 동안에는 그만두지 않는다", async () => {
    const { cardId, taskId } = await startTask();
    await prepareResume({ academyId: "acad", userId: "teacher-1", cardId, seasonId: "season-1", conversationId: "conv-1" });
    await expect(cancelMyTask({ academyId: "acad", userId: "teacher-1", taskId })).rejects.toMatchObject({ status: 409 });
  });

  it("계획 시간이 지난 작업은 이어 할 수 없다", () => {
    const now = Date.now();
    const task = taskFromPlan(
      { id: "c", actorId: "u", request: "x", payload: {} },
      { id: "p", state: "open", expiresAt: new Date(now + 1000).toISOString(), steps: [{ n: 1, purpose: "가", status: "pending" }] },
      now
    );
    expect(resumableTask(task, now)).toBe(true);
    expect(resumableTask(task, now + 2000)).toBe(false);
    expect(resumableTask({ ...task, steps: [{ n: 1, purpose: "가", status: "done" }] }, now)).toBe(false);
  });

  it("쓰기 단계가 카드를 내면 작업은 승인 필요로 목록에 남고, 카드 id는 싣지 않는다", async () => {
    const { cardId, taskId } = await startTask();
    const one = await prepareResume({ academyId: "acad", userId: "teacher-1", cardId, seasonId: "season-1", conversationId: "conv-1" });
    const card = await writeTool.handler({ ...turnCtx(), writeTurn: one.writeTurn }, { title: "공지 공개" });
    await finishResume({ academyId: "acad", resume: one, ok: true });

    const [listed] = await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-1" });
    expect(listed).toMatchObject({ id: taskId, steps: [{ n: 0, status: "done" }, { n: 1, status: "awaiting" }, { n: 2, status: "pending" }] });
    expect(listed.lines[0]).toContain("승인 필요");
    expect(JSON.stringify(listed)).not.toContain(card.confirmation.id);
    expect((await loadTask("acad", taskId)).steps[0]).not.toHaveProperty("cardId");

    // 카드를 누르면 다음 단계가 대기가 된다.
    await redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: card.confirmation.id, action: "proceed" });
    const [after] = await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-1" });
    expect(after.steps.map((step) => step.status)).toEqual(["done", "done", "pending"]);
  });

  it("같은 카드에 계획을 다시 걸면 예전 사본은 닫히고, 남은 옛 사본도 그만두기로 지워진다(#1306)", async () => {
    const ctx = turnCtx();
    const card = await writeTool.handler(ctx, { title: "회의", next_steps: steps.slice(0, 1) });
    const first = (await loadRecord("acad", card.confirmation.id)).payload.plan.id;
    const again = buildPlan({ steps, own: message, toolKind: (name) => (name === "get_my_courses" ? "read" : "write") });
    await setPlan("acad", card.confirmation.id, again.plan);
    const second = (await loadRecord("acad", card.confirmation.id)).payload.plan.id;
    expect(second).not.toBe(first);
    expect((await loadTask("acad", first)).state).toBe("replaced");
    const rows = await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-1" });
    expect(rows.map((row) => row.id)).toEqual([second]);
    // 닫힌 옛 사본을 그만둬도 오류 없이 닫힌 채로 둔다.
    const out = await cancelMyTask({ academyId: "acad", userId: "teacher-1", taskId: first });
    expect(out.state).toBe("replaced");
  });

  it("대화를 지우면 그 대화의 작업이 닫힌다(#1306)", async () => {
    const { taskId } = await startTask();
    expect(await closeConversationTasks("acad", "teacher-1", ["conv-1"])).toBe(1);
    expect((await loadTask("acad", taskId)).state).toBe("dropped");
    expect(await listMyTasks({ academyId: "acad", userId: "teacher-1", seasonId: "season-1" })).toEqual([]);
  });
});
