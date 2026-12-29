import { z } from "zod";
import { registerAuditPort, resetAuditPort } from "../../skills/auditPort.js";
import { redeemDispatch, resetDispatchState } from "../../skills/dispatch.js";
import { toAuditRecord } from "../../core/auditRetention.js";
import { defineTool } from "../defineTool.js";
import { listTools } from "../registry.js";
import { commitWrite, writeDeps } from "../writeConfirm.js";
import { checkSaved, checkText, mergeChecks, replanCheck, UNCHECKED_TEXT, UNCONFIRMED_TEXT } from "../lib/verifySaved.js";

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
  commit: async (_ctx, data) => ({ summary: `「${data.title}」을 저장했습니다.`, saved: { kind: "note", id: "n1" } }),
  ...(verify ? { verify } : {}),
});

const commitOne = (name, title = "회의") =>
  commitWrite({ academyId: "acad", user, record: { skillId: name, payload: { input: { title } } } }, access);

describe("저장 뒤 다시 읽기(#879)", () => {
  it("다시 읽어 맞으면 답에 덧붙이지 않고 ok로 남긴다", async () => {
    const verify = jest.fn(async () => ({ ok: true }));
    defineTool(spec("test_verify_ok", verify));
    const out = await commitOne("test_verify_ok");
    expect(out).toMatchObject({ ok: true, check: "ok", text: "「회의」을 저장했습니다." });
    // 도구는 저장 결과(done)를 받아 저장한 대상을 다시 읽는다.
    expect(verify.mock.calls[0][2]).toMatchObject({ saved: { kind: "note", id: "n1" } });
  });

  it("다시 읽어 다르면 사실과 함께 확인되지 않았다고 말한다", async () => {
    defineTool(spec("test_verify_failed", async () => ({ ok: false, note: "만든 메모가 목록에 없습니다." })));
    const out = await commitOne("test_verify_failed");
    expect(out.ok).toBe(true);
    expect(out.check).toBe("failed");
    expect(out.text).toContain("만든 메모가 목록에 없습니다.");
    expect(out.text).toContain(UNCONFIRMED_TEXT);
  });

  it("다시 읽기가 실패하면 저장은 성공으로 두되 확인하지 못했다고 말한다", async () => {
    defineTool(spec("test_verify_throws", async () => {
      throw new Error("db down");
    }));
    const out = await commitOne("test_verify_throws");
    expect(out).toMatchObject({ ok: true, check: "error" });
    expect(out.text).toContain(UNCHECKED_TEXT);
  });

  it("읽는 법이 없는 도구는 none으로 남기고 답은 그대로다", async () => {
    defineTool(spec("test_verify_none"));
    const out = await commitOne("test_verify_none");
    expect(out).toMatchObject({ ok: true, check: "none", text: "「회의」을 저장했습니다." });
  });

  it("함께 담은 카드는 하나라도 맞지 않으면 failed다", async () => {
    defineTool(spec("test_verify_batch_ok", async () => ({ ok: true })));
    defineTool(spec("test_verify_batch_bad", async () => ({ ok: false })));
    const out = await commitWrite(
      {
        academyId: "acad",
        user,
        record: {
          skillId: "write_batch",
          payload: {
            items: [
              { toolName: "test_verify_batch_ok", input: { title: "가" } },
              { toolName: "test_verify_batch_bad", input: { title: "나" } },
            ],
          },
        },
      },
      access
    );
    expect(out.check).toBe("failed");
    expect(out.text.split("\n")[0]).toContain("「가」");
    expect(out.text).toContain(UNCONFIRMED_TEXT);
  });

  it("카드를 누른 실행 기록에 다시 읽은 결과가 남는다", async () => {
    resetDispatchState();
    const audits = [];
    registerAuditPort((entry) => audits.push(entry));
    const tool = defineTool(spec("test_verify_audit", async () => ({ ok: false })));
    const card = await tool.handler(ctx, { title: "회의" });
    writeDeps.current = access;
    try {
      const out = await redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: card.confirmation.id, action: "proceed" });
      expect(out.text).toContain(UNCONFIRMED_TEXT);
    } finally {
      writeDeps.current = null;
      resetAuditPort();
    }
    const executed = audits.find((entry) => entry.decision === "execute");
    expect(executed).toMatchObject({ check: "failed" });
    expect(toAuditRecord({ ...executed, academyId: "acad" })).toMatchObject({ check: "failed", taskId: "", stepId: "" });
  });
});

describe("다시 읽기 도우미", () => {
  it("결과 값은 정해진 네 가지다", async () => {
    expect(await checkSaved({}, {}, {}, {})).toEqual({ check: "none" });
    expect(await checkSaved({ verify: async () => null }, {}, {}, {})).toEqual({ check: "none" });
    expect(checkText({ check: "ok" })).toBe("");
    expect(checkText({ check: "none" })).toBe("");
    expect(mergeChecks(["ok", "ok"])).toBe("ok");
    expect(mergeChecks(["ok", "none"])).toBe("none");
    expect(mergeChecks(["error", "ok"])).toBe("error");
    expect(mergeChecks([])).toBe("");
  });

  it("다시 계획해 '이미 그 값'이면 확인, 아직 바꿀 것이 있으면 실패, 못 읽으면 판단하지 않는다", async () => {
    const answers = { a: { same: true }, b: { summary: "바꿉니다" }, c: { error: "못 찾음" } };
    const verify = replanCheck(async (ctx, data) => answers[data.k], "아직 다릅니다.", (data) => data.k === "skip");
    expect(await verify({}, { k: "a" })).toEqual({ ok: true });
    expect(await verify({}, { k: "b" })).toEqual({ ok: false, note: "아직 다릅니다." });
    expect(await verify({}, { k: "c" })).toBeNull();
    expect(await verify({}, { k: "skip" })).toBeNull();
  });

  it("감사 기록은 정해지지 않은 결과 값을 버리고 작업·단계를 남긴다", () => {
    expect(toAuditRecord({ academyId: "a", check: "maybe" }).check).toBe("");
    expect(toAuditRecord({ academyId: "a", check: "ok", taskId: "plan-1", stepId: "2" })).toMatchObject({ check: "ok", taskId: "plan-1", stepId: "2" });
  });
});

/**
 * 다시 읽기를 갖춘 쓰기 도구. 나머지는 #879 다음 단계에서 하나씩 더한다.
 * 이 목록이 줄어들면 안 된다(다시 읽기를 뺀 도구가 생김).
 */
const VERIFIED = [
  "change_setting",
  "comment_post",
  "copy_activity",
  "create_activity",
  "create_calendar_event",
  "create_reminder",
  "delete_my_calendar_event",
  "decide_approvals",
  "edit_activity",
  "grade_responses",
  "manage_board",
  "manage_course",
  "manage_form",
  "manage_post",
  "manage_registrations",
  "manage_school_user",
  "confirm_course",
  "manage_record_form",
  "manage_season",
  "remember",
  "save_student_records",
  "save_course_evaluations",
  "save_syllabus_info",
  "send_direct_message",
  "set_grading",
  "update_my_calendar_event",
  "use_template",
  "write_post",
];

describe("다시 읽기를 갖춘 쓰기 도구", () => {
  it("일정·리마인더·기억·설정·보드 글·댓글·메시지·활동·평가·강의계획서 도구는 저장 뒤 다시 읽는다", () => {
    const byName = Object.fromEntries(listTools().map((tool) => [tool.name, tool]));
    for (const name of VERIFIED) expect(typeof byName[name]?.verify).toBe("function");
  });
});
