import { z } from "zod";
import { registerAuditPort, resetAuditPort } from "../../skills/auditPort.js";
import { loadRecord } from "../../skills/confirmationStore.js";
import { redeemDispatch, resetDispatchState } from "../../skills/dispatch.js";
import { confirmationReply } from "../../skills/confirmationReply.js";
import { defineTool } from "../defineTool.js";
import { writeDeps } from "../writeConfirm.js";
import { RECHECK_OK_TEXT } from "../writeRecheck.js";
import { UNCHECKED_TEXT, UNCONFIRMED_TEXT } from "../lib/verifySaved.js";

const user = { _id: "teacher-1", auth: "member", userId: "t1", userName: "교사" };
const ctx = { academyId: "acad", user, seasonId: "season-1", message: "회의 메모 저장해 줘", mode: "chat" };
const access = { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" }, academy: {} }) };

const spec = (name, verify) => ({
  name,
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
  commit: async (_ctx, data) => ({ summary: `「${data.title}」을 저장했습니다.`, saved: { kind: "note", id: "n1" }, expect: { title: data.title } }),
  verify,
});

const run = (id, action, actorId = "teacher-1") =>
  redeemDispatch({ academyId: "acad", actorId, user: { ...user, _id: actorId }, confirmationId: id, action });

describe("저장 확인 다시 하기(#879 Q1 B)", () => {
  const audits = [];
  beforeEach(() => {
    resetDispatchState();
    audits.length = 0;
    registerAuditPort((entry) => audits.push(entry));
    writeDeps.current = access;
  });
  afterEach(() => {
    writeDeps.current = null;
    resetAuditPort();
  });

  it("확인되지 않은 저장은 카드에 남고, 다시 확인이 같은 확인을 다시 돌린다", async () => {
    const answers = [{ ok: false, note: "메모가 목록에 없습니다." }, { ok: true }];
    const verify = jest.fn(async () => answers.shift());
    const tool = defineTool(spec("test_recheck_later_ok", verify));
    const card = await tool.handler(ctx, { title: "회의" });
    const first = await run(card.confirmation.id, "proceed");
    expect(first).toMatchObject({ ok: true, check: "failed" });
    // 다른 언어 화면용 종류에도 「확인되지 않음」이 실린다(글은 그대로) — 화면이 그 사실을 빠뜨리지 않는다
    expect(first.said).toEqual([expect.objectContaining({ key: "say.result.saved", check: "failed" })]);
    expect(first.text).toContain(UNCONFIRMED_TEXT);
    expect(confirmationReply(first)).toMatchObject({ check: "failed" });
    const stored = await loadRecord("acad", card.confirmation.id);
    expect(stored.payload.recheck).toEqual([
      { toolName: "test_recheck_later_ok", input: { title: "회의" }, done: { expect: { title: "회의" }, saved: { kind: "note", id: "n1" } } },
    ]);

    const again = await run(card.confirmation.id, "recheck");
    expect(again).toMatchObject({ ok: true, recheck: true, check: "ok", text: RECHECK_OK_TEXT, said: [{ key: "say.check.recheckOk", params: {} }] });
    expect(confirmationReply(again)).toMatchObject({ check: "ok", recheck: true, message: RECHECK_OK_TEXT });
    // 다시 확인은 저장하지 않는다. 같은 입력과 저장 결과로 verify만 다시 부른다.
    expect(verify).toHaveBeenCalledTimes(2);
    expect(verify.mock.calls[1][1]).toEqual({ title: "회의" });
    expect(verify.mock.calls[1][2]).toEqual({ expect: { title: "회의" }, saved: { kind: "note", id: "n1" } });
    expect((await loadRecord("acad", card.confirmation.id)).payload.recheck).toBeNull();
    expect(audits.find((entry) => entry.decision === "recheck")).toMatchObject({ check: "ok", reasonCode: "OK", kind: "write" });
    // 모두 확인되면 더 다시 확인할 것이 없다.
    expect(await run(card.confirmation.id, "recheck")).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });

  it("이번에도 맞지 않으면 사실과 함께 확인되지 않았다고 말하고 다시 확인할 수 있게 둔다", async () => {
    const tool = defineTool(spec("test_recheck_still_bad", async () => ({ ok: false, note: "제목이 다릅니다." })));
    const card = await tool.handler(ctx, { title: "회의" });
    await run(card.confirmation.id, "proceed");
    const again = await run(card.confirmation.id, "recheck");
    // 무엇이 맞지 않는지(note)는 종류의 글에 없다 — more로 표시해 화면이 원문을 펼쳐 보이게 한다
    expect(again).toMatchObject({ ok: true, check: "failed", said: [{ key: "say.check.unconfirmed", params: {}, more: true }] });
    expect(again.text).toContain("제목이 다릅니다.");
    expect(again.text).toContain("제목이 다릅니다.");
    expect(again.text).toContain(UNCONFIRMED_TEXT);
    expect((await loadRecord("acad", card.confirmation.id)).payload.recheck).toHaveLength(1);
  });

  it("다시 읽기가 또 실패하면 확인하지 못했다고 말한다", async () => {
    const tool = defineTool(spec("test_recheck_error", async () => {
      throw new Error("db down");
    }));
    const card = await tool.handler(ctx, { title: "회의" });
    expect(await run(card.confirmation.id, "proceed")).toMatchObject({ check: "error" });
    const again = await run(card.confirmation.id, "recheck");
    expect(again).toMatchObject({ ok: true, check: "error", text: UNCHECKED_TEXT, said: [{ key: "say.check.unchecked", params: {} }] });
  });

  it("확인된 저장은 다시 확인할 것이 없고, 카드를 누른 사람만 다시 확인한다", async () => {
    const okTool = defineTool(spec("test_recheck_fine", async () => ({ ok: true })));
    const okCard = await okTool.handler(ctx, { title: "회의" });
    expect(await run(okCard.confirmation.id, "proceed")).toMatchObject({ check: "ok" });
    expect((await loadRecord("acad", okCard.confirmation.id)).payload.recheck).toBeUndefined();
    expect(await run(okCard.confirmation.id, "recheck")).toMatchObject({ ok: false, code: "NOT_FOUND" });

    const badTool = defineTool(spec("test_recheck_other_user", async () => ({ ok: false })));
    const badCard = await badTool.handler(ctx, { title: "회의" });
    await run(badCard.confirmation.id, "proceed");
    expect(await run(badCard.confirmation.id, "recheck", "teacher-2")).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });

  it("아직 누르지 않은 카드는 다시 확인하지 않는다", async () => {
    const tool = defineTool(spec("test_recheck_pending", async () => ({ ok: false })));
    const card = await tool.handler(ctx, { title: "회의" });
    expect(await run(card.confirmation.id, "recheck")).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await run("missing-card", "recheck")).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});
