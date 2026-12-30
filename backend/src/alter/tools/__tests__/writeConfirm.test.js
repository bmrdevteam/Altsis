import { AlterError } from "../../core/errors.js";
import { z } from "zod";
import { registerAuditPort } from "../../skills/auditPort.js";
import { redeemDispatch, resetDispatchState } from "../../skills/dispatch.js";
import { defineTool } from "../defineTool.js";
import { getTool, listTools, runTool } from "../registry.js";
import { commitWrite, writeDeps } from "../writeConfirm.js";
import { mustSayLines, stated } from "../../core/counts.js";

const user = { _id: "teacher-1", auth: "member", userId: "t1", userName: "교사" };
const ctx = { academyId: "acad", user, seasonId: "season-1", message: "내일 3시 회의 잡아 줘", mode: "chat" };

const writeSpec = (commit) => ({
  name: "test_write_note",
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

describe("쓰기 도구 계약", () => {
  it("확인 없이 실행하는 쓰기 도구는 정의할 수 없다", () => {
    const commit = async () => ({ summary: "ok" });
    expect(() => defineTool({ ...writeSpec(commit), name: "w_no_confirm", needsConfirm: false })).toThrow();
    expect(() => defineTool({ ...writeSpec(undefined), name: "w_no_commit" })).toThrow();
    expect(() =>
      defineTool({ ...writeSpec(commit), name: "w_handler", handler: async () => ({ summary: "x" }) })
    ).toThrow();
    expect(() => defineTool({ ...writeSpec(commit), name: "w_unattended", chatOnly: false })).toThrow();
    expect(() => defineTool({ ...writeSpec(commit), name: "w_no_refresh", refresh: undefined })).toThrow(/refresh/);
  });

  it("일정 쓰기 도구는 저장 뒤 캘린더를 다시 읽게 한다(2026-12-12 이슈 #703: 승인 뒤 캘린더 그대로)", () => {
    const byName = Object.fromEntries(listTools().map((tool) => [tool.name, tool]));
    for (const name of ["create_calendar_event", "update_my_calendar_event", "delete_my_calendar_event"]) {
      expect(byName[name].refresh).toBe("calendar");
    }
  });

  it("도구가 결과에 범위를 주지 않으면 도구에 적힌 기본 범위로 화면을 다시 읽게 한다", async () => {
    const commit = jest.fn(async () => ({ summary: "저장" }));
    defineTool({ ...writeSpec(commit), name: "test_write_default_refresh", refresh: "calendar" });
    const out = await commitWrite(
      { academyId: "acad", user, record: { skillId: "test_write_default_refresh", payload: { input: { title: "회의" } } } },
      { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) }
    );
    expect(out).toMatchObject({ ok: true, refresh: "calendar" });
  });

  it("등록된 쓰기 도구는 모두 확인 카드를 거친다", () => {
    const writes = listTools().filter((tool) => tool.meta.kind === "write");
    expect(writes.map((tool) => tool.name).sort()).toEqual([
      "change_setting",
      "comment_post",
      "confirm_course",
      "copy_activity",
      "create_activity",
      "create_calendar_event",
      "create_course",
      "create_google_calendar_event",
      "create_reminder",
      "decide_approvals",
      "delete_board",
      "delete_my_calendar_event",
      "edit_activity",
      "grade_responses",
      "manage_ai_library",
      "manage_board",
      "manage_course",
      "manage_drive",
      "manage_form",
      "manage_goal_display",
      "manage_permission_exceptions",
      "manage_post",
      "manage_record_form",
      "manage_registrations",
      "manage_reminder",
      "manage_school_ai",
      "manage_school_links",
      "manage_school_user",
      "manage_season",
      "remember",
      "remind_responses",
      "remove_student_records",
      "save_course_evaluations",
      "save_student_records",
      "save_syllabus_info",
      "send_direct_message",
      "set_grading",
      "submit_form_response",
      "update_my_calendar_event",
      "use_template",
      "write_post",
    ]);
    for (const tool of writes) {
      expect(tool.needsConfirm).toBe(true);
      expect(tool.meta.confirmation).toBe("both");
      // 본인 일정·리마인더·설정 바꾸기만 학생 모드에서 열린다(설정은 권한 검사로 본인 설정만).
      // 학생 기록은 양식이 학생에게 연 자기 기록만 판정으로 걸러 연다(#1149, services/archiveAuthority.js).
      // 기억, 1:1 메시지, 구글 캘린더, 보드에 활동 만들기는 학생에게 열지 않는다.
      expect(tool.meta.studentAllowed).toBe(
        ![
          "create_activity",
          "copy_activity",
          "use_template",
          "edit_activity",
          "grade_responses",
          "set_grading",
          "manage_board",
          "delete_board",
          "decide_approvals",
          "remind_responses",
          "manage_course",
      "manage_drive",
          "manage_form",
          "manage_post",
          "manage_season",
          "manage_permission_exceptions",
          "manage_school_ai",
          "manage_ai_library",
          "manage_school_links",
          "manage_goal_display",
          "manage_registrations",
          "manage_school_user",
          "confirm_course",
          "create_course",
          "manage_record_form",
          "write_post",
          "save_course_evaluations",
          "save_syllabus_info",
          "remember",
          "send_direct_message",
          "create_google_calendar_event",
        ].includes(tool.name)
      );
      expect(tool.chatOnly).toBe(true);
    }
  });
});

describe("제안 → 확인 → 실행", () => {
  const audits = [];
  afterEach(() => {
    writeDeps.current = null;
  });
  beforeEach(() => {
    resetDispatchState();
    audits.length = 0;
    registerAuditPort((entry) => audits.push(entry));
  });

  it("도구를 부르면 카드만 생기고, 확인을 두 번 눌러도 한 번만 저장한다", async () => {
    const commit = jest.fn(async () => ({ summary: "저장했습니다." }));
    const tool = defineTool({ ...writeSpec(commit), name: "test_write_once" });
    const out = await tool.handler(ctx, { title: "회의" });
    expect(commit).not.toHaveBeenCalled();
    expect(out.confirmation.stage).toBe("before_execute");
    expect(out.summary).toContain("아직 저장하지 않았습니다");

    writeDeps.current = { resolveAccess: async () => ({
      school: { _id: "school-1" },
      registration: { role: "teacher" },
      role: "teacher",
      academy: {},
    }) };

    const args = { academyId: "acad", actorId: "teacher-1", user, confirmationId: out.confirmation.id };
    const first = await redeemDispatch({ ...args, action: "proceed" });
    const second = await redeemDispatch({ ...args, action: "proceed" });
    expect(first).toMatchObject({ ok: true, applied: true, text: "저장했습니다." });
    expect(second).toMatchObject({ ok: false, code: "CONSUMED" });
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0][0]).toMatchObject({ schoolId: "school-1", mode: "chat" });
    expect(audits.map((entry) => entry.decision)).toEqual(["propose", "execute"]);
  });

  it("followUp은 카드에 싣지 않고 모델에게 가는 요약에만 붙인다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    const tool = defineTool({
      ...writeSpec(commit),
      name: "test_write_follow_up",
      propose: async () => ({ summary: "상담을 옮깁니다.", followUp: "상대에게 알릴지 물으세요." }),
    });
    const out = await tool.handler(ctx, { title: "상담" });
    expect(out.summary).toContain("상대에게 알릴지 물으세요.");
    expect(JSON.stringify(out.confirmation)).not.toContain("상대에게 알릴지");
  });

  it("도구가 준 표 항목은 카드에 다듬어 실리고, 묶음 카드는 가지마다 한 덩이다 (#706)", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    const tool = defineTool({
      ...writeSpec(commit),
      name: "test_write_card_fields",
      propose: async (_ctx, data) => ({
        summary: `「${data.title}」을 저장합니다.`,
        card: {
          danger: data.title === "지우기",
          fields: [
            { label: "일정명", value: data.title },
            { label: "일시", value: "12월 16일 16:00", before: "12월 15일 16:00" },
            { label: "메모", value: "" },
            { label: "같음", value: "a", before: "a" },
          ],
          note: "겹치는 일정은 없습니다.",
        },
      }),
    });
    const turn = { ...ctx, writeTurn: {} };
    const one = await tool.handler(turn, { title: "회의" });
    expect(one.confirmation.details).toEqual([
      {
        fields: [
          { label: "일정명", value: "회의" },
          { label: "일시", value: "12월 16일 16:00", before: "12월 15일 16:00" },
          { label: "같음", value: "a" },
        ],
        note: "겹치는 일정은 없습니다.",
      },
    ]);
    const two = await tool.handler(turn, { title: "지우기" });
    expect(two.confirmation.details.map((group) => [group.title, Boolean(group.danger)])).toEqual([
      ["테스트 쓰기", false],
      ["테스트 쓰기", true],
    ]);
    // 한 도구가 반대 일도 하면(지정·해제) 이번 일의 이름이 카드 제목·단추 글이 된다(#1159 피클 재확인).
    const named = defineTool({
      ...writeSpec(commit),
      name: "test_write_card_title",
      propose: async () => ({ summary: "해제합니다.", title: "학교 관리자 해제", card: { fields: [{ label: "사람", value: "이관리" }] } }),
    });
    expect((await named.handler({ ...ctx, writeTurn: {} }, { title: "x" })).confirmation.title).toBe("학교 관리자 해제");
    const plain = defineTool({ ...writeSpec(commit), name: "test_write_card_plain" });
    const mixed = await plain.handler(turn, { title: "보통" });
    expect(mixed.confirmation.details).toBeUndefined();
  });

  it("돌려보내는 propose의 redo는 모델 결과로 넘어가고 카드는 없다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    const tool = defineTool({
      ...writeSpec(commit),
      name: "test_write_redo",
      propose: async () => ({ error: "THIN", summary: "다시 쓰세요.", redo: true }),
    });
    const out = await tool.handler(ctx, { title: "상담" });
    expect(out).toMatchObject({ error: "THIN", redo: true });
    // 다른 도구로 가라는 redoWith도 넘긴다(#845: 같은 이름 활동은 edit_activity로).
    const other = defineTool({
      ...writeSpec(commit),
      name: "test_write_redo_with",
      propose: async () => ({ error: "SAME", summary: "고치기로.", redo: true, redoWith: "edit_activity" }),
    });
    expect(await other.handler(ctx, { title: "상담" })).toMatchObject({ error: "SAME", redo: true, redoWith: "edit_activity" });
    expect(out.confirmation).toBeUndefined();
  });

  it("읽기로 끝난 propose의 answerFacts는 모델 결과로 넘어간다(#1261 17라운드)", async () => {
    const tool = defineTool({
      ...writeSpec(jest.fn(async () => ({ summary: "x" }))),
      name: "test_write_read_facts",
      propose: async () => ({ read: true, summary: "옮길 수 있는 보드는 0곳입니다.", mustSay: [stated("옮길 수 있는 보드: 0곳")] }),
    });
    const out = await tool.handler(ctx, { title: "상담" });
    expect(out).toMatchObject({ readOnly: true, mustSay: [stated("옮길 수 있는 보드: 0곳")] });
    expect(out.confirmation).toBeUndefined();
  });

  it("다른 계정은 누를 수 없고, 취소하면 저장하지 않는다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    const tool = defineTool({ ...writeSpec(commit), name: "test_write_cancel" });
    const out = await tool.handler(ctx, { title: "회의" });
    const other = await redeemDispatch({
      academyId: "acad",
      actorId: "teacher-2",
      user: { _id: "teacher-2" },
      confirmationId: out.confirmation.id,
      action: "proceed",
    });
    expect(other).toMatchObject({ ok: false, code: "FORBIDDEN" });
    const cancelled = await redeemDispatch({
      academyId: "acad",
      actorId: "teacher-1",
      user,
      confirmationId: out.confirmation.id,
      action: "cancel",
    });
    expect(cancelled).toMatchObject({ ok: true, cancelled: true });
    expect(commit).not.toHaveBeenCalled();
    expect(audits.map((entry) => entry.decision)).toEqual(["propose", "cancel"]);
  });

  it("카드를 만든 뒤 학기가 닫혔으면 저장하지 않는다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    defineTool({ ...writeSpec(commit), name: "test_write_closed_season" });
    const denied = await commitWrite(
      { academyId: "acad", user, record: { skillId: "test_write_closed_season", payload: { input: { title: "a" } } } },
      {
        resolveAccess: async () => ({
          school: { _id: "school-1" },
          season: { _id: "s", isActivated: false },
          registration: { role: "teacher" },
          academy: {},
        }),
      }
    );
    expect(denied).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(denied.message).toContain("활성화되지 않은 학기");
    expect(commit).not.toHaveBeenCalled();
  });

  it("확인 시점에 권한이 없어졌으면 저장하지 않는다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    defineTool({ ...writeSpec(commit), name: "test_write_revoked" });
    const denied = await commitWrite(
      { academyId: "acad", user, record: { skillId: "test_write_revoked", payload: { input: { title: "a" } } } },
      {
        resolveAccess: async () => {
          const err = new Error("권한이 없습니다.");
          err.status = 403;
          throw err;
        },
      }
    );
    expect(denied).toMatchObject({ ok: false, code: "FORBIDDEN", message: "권한이 없습니다." });
    expect(commit).not.toHaveBeenCalled();
  });

  it("확인 시점의 역할 판정으로 학생이 되었으면 저장하지 않는다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    defineTool({ ...writeSpec(commit), name: "test_write_role" });
    const denied = await commitWrite(
      { academyId: "acad", user, record: { skillId: "test_write_role", payload: { input: { title: "a" } } } },
      { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "student" } }) }
    );
    expect(denied).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(commit).not.toHaveBeenCalled();
  });

  it("한 턴의 두 번째 쓰기는 앞 쓰기와 함께 새 카드 하나에 담고, 앞 카드는 누를 수 없게 한다", async () => {
    const commit = jest.fn(async (_ctx, data) => ({ summary: `「${data.title}」 저장`, refresh: "calendarSettings" }));
    const tool = defineTool({ ...writeSpec(commit), name: "test_write_turn" });
    const turn = { ...ctx, writeTurn: { issued: false } };
    const first = await tool.handler(turn, { title: "a" });
    const second = await tool.handler(turn, { title: "b" });
    expect(first.confirmation).toBeTruthy();
    expect(second.error).toBeUndefined();
    expect(second.confirmation.id).not.toBe(first.confirmation.id);
    expect(second.confirmation.title).toBe("테스트 쓰기 2건");
    // 제목 글은 그대로, 옆에 종류와 값(다른 언어 화면이 그 언어의 도구 이름으로 그린다)
    // 합친 요약에도 종류가 붙는다(항목 요약에 종류가 없으면 more — 화면이 원문을 펼쳐 보인다)
    expect(second.confirmation.i18n).toEqual({ title: { key: "say.title.batchTool", params: { title: "테스트 쓰기", n: 2, tool: "test_write_turn" } }, summary: { parts: [{ key: "say.summary.batch", params: { n: 2 } }], more: true } });
    expect(first.confirmation.i18n).toBeUndefined();
    expect(second.confirmation.summary).toBe("2가지를 함께 저장합니다.\n1. 「a」을 저장합니다.\n2. 「b」을 저장합니다.");
    expect(second.summary).toMatch(/카드를 한 번 누르면 모두 저장됩니다/);

    writeDeps.current = { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) };
    const old = await redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: first.confirmation.id, action: "proceed" });
    expect(old.ok).toBe(false);
    expect(commit).not.toHaveBeenCalled();

    const done = await redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: second.confirmation.id, action: "proceed" });
    expect(done).toMatchObject({ ok: true, applied: true, refresh: "calendarSettings" });
    expect(done.text).toBe("1. 「a」 저장\n2. 「b」 저장");
    expect(commit.mock.calls.map((call) => call[1])).toEqual([{ title: "a" }, { title: "b" }]);
  });

  it("같은 대상을 다시 고치면 앞 카드에 한 건 더 담지 않고 그 항목을 바꾼다(#788)", async () => {
    const commit = jest.fn(async (_ctx, data) => ({ summary: `「${data.title}」 저장` }));
    const tool = defineTool({
      ...writeSpec(commit),
      name: "test_write_target",
      propose: async (_ctx, data) => ({ summary: `「${data.title}」을 저장합니다.`, target: data.title.slice(0, 1) }),
    });
    const turn = { ...ctx, writeTurn: { issued: false } };
    const first = await tool.handler(turn, { title: "a1" });
    const second = await tool.handler(turn, { title: "a2" });
    expect(second.confirmation.id).not.toBe(first.confirmation.id);
    expect(second.confirmation.title).toBe("테스트 쓰기");
    expect(second.confirmation.summary).toBe("「a2」을 저장합니다.");
    expect(second.summary).toMatch(/앞 카드의 같은 항목을 이 내용으로 바꿨습니다/);
    const third = await tool.handler(turn, { title: "b1" });
    expect(third.confirmation.title).toBe("테스트 쓰기 2건");
    expect(third.confirmation.summary).toBe("2가지를 함께 저장합니다.\n1. 「a2」을 저장합니다.\n2. 「b1」을 저장합니다.");

    writeDeps.current = { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) };
    const old = await redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: first.confirmation.id, action: "proceed" });
    expect(old.ok).toBe(false);
    const done = await redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: third.confirmation.id, action: "proceed" });
    expect(done.ok).toBe(true);
    expect(commit.mock.calls.map((call) => call[1])).toEqual([{ title: "a2" }, { title: "b1" }]);
  });

  it("저장한 내용을 보여 달라고 한 요청이면 도구가 다시 읽은 저장본을 결과에 붙인다(#787)", async () => {
    const commit = jest.fn(async () => ({ summary: "글을 만들었습니다.", readBack: "저장된 글\n제목: 안내" }));
    const tool = defineTool({ ...writeSpec(commit), name: "test_write_readback" });
    writeDeps.current = { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) };
    const run = async (userMessage) => {
      const out = await tool.handler({ ...ctx, userMessage, writeTurn: { issued: false } }, { title: "안내" });
      return redeemDispatch({ academyId: "acad", actorId: "teacher-1", user, confirmationId: out.confirmation.id, action: "proceed" });
    };
    expect((await run("글 올리고 만든 글을 다시 찾아 제목과 본문을 보여줘")).text).toBe("글을 만들었습니다.\n\n저장된 글\n제목: 안내");
    expect((await run("글 올려 줘. 저장하기 전에는 확인을 받아줘")).text).toBe("글을 만들었습니다.");
  });

  it("사용자가 말한 점수가 카드에 없으면 카드를 만들지 않고 한 번 되돌린다(2026-12-12 햇살중: 4점이 1점으로)", async () => {
    const tool = defineTool({ ...writeSpec(jest.fn()), name: "test_write_stated" });
    const turn = { ...ctx, userMessage: "나머지는 문항당 4점으로", writeTurn: { issued: false } };
    const first = await tool.handler(turn, { title: "1점" });
    expect(first).toMatchObject({ error: "STATED_VALUE_MISSING", redo: true });
    expect(first.confirmation).toBeUndefined();
    expect(first.summary).toMatch(/사용자가 말한 점수\(4점\)가 확인 카드에 없어/);
    const fixed = await tool.handler(turn, { title: "1점" });
    expect(fixed.confirmation).toBeTruthy();
    const shown = await tool.handler({ ...ctx, userMessage: "문항당 4점", writeTurn: { issued: false } }, { title: "4점" });
    expect(shown.confirmation).toBeTruthy();
  });

  it("함께 담은 카드는 한 가지마다 카드 한 장 몫의 글자를 써서 긴 사실도 잘리지 않는다", async () => {
    const tool = defineTool({ ...writeSpec(jest.fn()), name: "test_write_long" });
    const turn = { ...ctx, writeTurn: { issued: false } };
    const long = "가".repeat(200);
    await tool.handler(turn, { title: `a${long}` });
    const second = await tool.handler(turn, { title: `b${long}` });
    expect(second.error).toBeUndefined();
    expect(second.confirmation.summary.length).toBeGreaterThan(400);
    expect(second.confirmation.summary.endsWith("을 저장합니다.")).toBe(true);
  });

  it("같은 쓰기를 또 부르면 카드를 새로 만들지 않고, 네 번째부터는 담지 않는다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    const tool = defineTool({ ...writeSpec(commit), name: "test_write_limit" });
    const turn = { ...ctx, writeTurn: { issued: false } };
    await tool.handler(turn, { title: "a" });
    const again = await tool.handler(turn, { title: "a" });
    expect(again.confirmation).toBeUndefined();
    expect(again.error).toBeUndefined();
    await tool.handler(turn, { title: "b" });
    const third = await tool.handler(turn, { title: "c" });
    expect(third.confirmation.title).toBe("테스트 쓰기 3건");
    const fourth = await tool.handler(turn, { title: "d" });
    expect(fourth.confirmation).toBeUndefined();
    expect(fourth.error).toBe("ONE_CARD_PER_TURN");
  });

  it("함께 담은 카드에서 하나가 실패하면 저장한 것과 못 한 것을 번호로 알린다", async () => {
    const good = jest.fn(async () => ({ summary: "첫째 저장" }));
    const bad = jest.fn(async () => {
      throw new AlterError("INVALID_INPUT", 409, "그사이 값이 바뀌어 저장하지 않았습니다.");
    });
    defineTool({ ...writeSpec(good), name: "test_batch_good" });
    defineTool({ ...writeSpec(bad), name: "test_batch_bad" });
    const access = { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) };
    const record = {
      skillId: "write_batch",
      payload: { kind: "tool", items: [{ toolName: "test_batch_good", input: { title: "a" } }, { toolName: "test_batch_bad", input: { title: "b" } }] },
    };
    const out = await commitWrite({ academyId: "acad", user, record }, access);
    expect(out).toMatchObject({ ok: true });
    expect(out.text).toBe("1. 첫째 저장\n2. 저장하지 못했습니다. 그사이 값이 바뀌어 저장하지 않았습니다.");
    const allBad = await commitWrite(
      { academyId: "acad", user, record: { ...record, payload: { ...record.payload, items: [record.payload.items[1]] } } },
      access
    );
    expect(allBad).toMatchObject({ ok: false, code: "INVALID" });
  });

  it("교사 등록이 없는 학교 관리자도 자기 카드를 저장할 수 있다", async () => {
    const commit = jest.fn(async () => ({ summary: "저장" }));
    defineTool({ ...writeSpec(commit), name: "test_write_manager" });
    const manager = { ...user, schools: [{ school: "s", schoolAuth: "manager" }] };
    const out = await commitWrite(
      { academyId: "acad", user: manager, record: { skillId: "test_write_manager", payload: { input: { title: "회의" } } } },
      { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "staff" }, role: "teacher" }) }
    );
    expect(out).toMatchObject({ ok: true });
    expect(commit).toHaveBeenCalledTimes(1);
  });

  it("한 카드에서 같은 대상을 바꾸는 둘째 항목은 첫째 저장에 걸려 멈추지 않는다(#1196)", async () => {
    let state = "p1";
    const commit = jest.fn(async (_ctx, data, { pin } = {}) => {
      if (pin && pin !== state) throw new AlterError("CHANGED_SINCE_CARD", 409, "카드를 만든 뒤 바뀌었습니다.");
      state = `${state}+${data.title}`;
      return { summary: `${data.title} 저장` };
    });
    defineTool({ ...writeSpec(commit), name: "test_batch_same" });
    const access = { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) };
    const items = [
      { toolName: "test_batch_same", input: { title: "칸" }, pin: "p1" },
      { toolName: "test_batch_same", input: { title: "권한" }, pin: "p1" },
    ];
    const out = await commitWrite({ academyId: "acad", user, record: { skillId: "write_batch", payload: { kind: "tool", items } } }, access);
    expect(out.text).toBe("1. 칸 저장\n2. 권한 저장");
    expect(commit.mock.calls.map((call) => call[2])).toEqual([{ pin: "p1" }, { pin: undefined }]);
    // 남이 카드 뒤에 바꿨으면 첫째가 멈추고, 상태가 그대로라 둘째도 제 지문으로 멈춘다.
    state = "other";
    const stale = await commitWrite({ academyId: "acad", user, record: { skillId: "write_batch", payload: { kind: "tool", items } } }, access);
    expect(stale).toMatchObject({ ok: false });
    expect(commit.mock.calls.slice(2).map((call) => call[2])).toEqual([{ pin: "p1" }, { pin: "p1" }]);
  });

  it("카드를 만들 때 남긴 상태(pin)를 실행할 때 도구에 넘긴다", async () => {
    const commit = jest.fn(async () => ({ summary: "저장" }));
    defineTool({ ...writeSpec(commit), name: "test_write_pin" });
    await commitWrite(
      { academyId: "acad", user, record: { skillId: "test_write_pin", payload: { input: { title: "a" }, pin: "p1" } } },
      { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) }
    );
    expect(commit).toHaveBeenCalledWith(expect.any(Object), { title: "a" }, { pin: "p1" });
  });

  it("카드에 담긴 입력도 실행 직전에 다시 검증한다", async () => {
    const commit = jest.fn(async () => ({ summary: "x" }));
    defineTool({ ...writeSpec(commit), name: "test_write_reparse" });
    const bad = await commitWrite(
      { academyId: "acad", user, record: { skillId: "test_write_reparse", payload: { input: { title: "" } } } },
      { resolveAccess: async () => ({ school: { _id: "s" }, registration: { role: "teacher" } }) }
    );
    expect(bad).toMatchObject({ ok: false, code: "INVALID" });
    expect(commit).not.toHaveBeenCalled();
  });

  it("입력이 틀리면 어느 인자가 왜 틀렸는지 한국어로 답한다", async () => {
    // 등록된 쓰기 도구 전부에 빈 입력과 모르는 인자를 넣어 본다. zod 기본 영문 문구가 나가면 안 된다.
    const writes = listTools().filter((tool) => tool.meta.kind === "write");
    // 빈 입력으로 내 평가 활동을 찾는 도구(grade_responses)는 볼 수 있는 활동이 없을 때 이유를 말한다.
    const noPairs = { readableFormPairs: async () => ({ visible: [], hiddenClass: [] }) };
    for (const tool of writes) {
      for (const input of [{}, { notAnArgument: 1 }]) {
        const out = await runTool(tool, { ...ctx, deps: noPairs, writeTurn: {} }, input);
        expect(out.confirmation).toBeUndefined();
        // 보드 지우기는 사용자 말에 보드 지우기가 없으면 입력보다 먼저 돌려보낸다(routing/rules/writeAsk.js, #1159).
        // 모르는 인자만 틀린 입력은 그 인자를 빼고 읽으니(#1927 parseLenient) 빈 입력과 같다.
        const refusedFirst = tool.name === "delete_board";
        expect([tool.name, out.error]).toEqual([tool.name, refusedFirst ? "NOT_ASKED" : "INVALID_INPUT"]);
        expect(out.summary).toMatch(/[가-힣]/);
        expect(out.summary).not.toMatch(/Invalid|expected|received|Unrecognized/);
      }
    }
    const missing = await runTool(getTool("create_reminder"), { ...ctx, writeTurn: {} }, { title: "출석" });
    expect(missing.summary).toMatch(/^(date|time|at|when|remindAt|startsAt)\S* 값이 필요합니다\.$/);
  });

  it("예약·이벤트 모드에서 불려도 카드를 만들지 않는다", async () => {
    const out = await runTool(getTool("create_reminder"), { ...ctx, mode: "schedule" }, {
      title: "출석",
      date: "2099-01-01",
      time: "08:00",
    });
    expect(out.confirmation).toBeUndefined();
    expect(out.error).toBe("FORBIDDEN");
  });
});

describe("개인 일정·리마인더 입력", () => {
  beforeEach(() => resetDispatchState());

  it("시각이 있는 일정은 한국 시간으로 카드에 적는다", async () => {
    const out = await getTool("create_calendar_event").handler(ctx, {
      title: "학부모 상담",
      date: "2099-03-02",
      startTime: "15:00",
      endTime: "16:00",
    });
    expect(out.confirmation).toBeTruthy();
    expect(out.summary).toContain("학부모 상담");
    expect(out.summary).toContain("15:00");
  });

  it("저장될 메모는 카드에 전부 보이고, 너무 긴 메모는 받지 않는다", async () => {
    const shown = await getTool("create_reminder").handler(ctx, {
      title: "출석",
      date: "2099-01-05",
      time: "08:00",
      memo: "3반 먼저",
    });
    expect(shown.confirmation.summary).toContain("메모: 3반 먼저");
    const long = await getTool("create_reminder").handler(ctx, {
      title: "출석",
      date: "2099-01-05",
      time: "08:00",
      memo: "가".repeat(121),
    });
    expect(long.confirmation).toBeUndefined();
  });

  it("끝이 시작보다 이르거나 지난 시각 리마인더는 카드를 만들지 않는다", async () => {
    const event = await getTool("create_calendar_event").handler(ctx, {
      title: "회의",
      date: "2099-03-02",
      startTime: "15:00",
      endTime: "14:00",
    });
    expect(event.confirmation).toBeUndefined();
    expect(event.error).toBe("INVALID_INPUT");
    const past = await getTool("create_reminder").handler(ctx, { title: "a", date: "2000-01-01", time: "08:00" });
    expect(past.confirmation).toBeUndefined();
    expect(past.summary).toContain("지난 시각");
    const noDay = await getTool("create_reminder").handler(ctx, { title: "a", date: "2099-02-30", time: "08:00" });
    expect(noDay.summary).toBe("없는 날짜입니다.");
  });
});

describe("함께 담은 카드의 항목끼리 겹침(#763)", () => {
  it("겹치는 일정 둘을 담으면 카드 글에 서로를 적는다", async () => {
    const spanSpec = {
      ...writeSpec(jest.fn(async () => ({ summary: "ok" }))),
      name: "test_write_span",
      input: z.object({ title: z.string(), from: z.string(), to: z.string() }).strict(),
      propose: async (_ctx, data) => ({
        summary: `「${data.title}」을 넣습니다. 이 시간에 겹치는 다른 일정은 없습니다.`,
        span: { start: `2026-12-24T${data.from}:00+09:00`, end: `2026-12-24T${data.to}:00+09:00`, title: data.title },
      }),
    };
    const tool = defineTool(spanSpec);
    const turn = { ...ctx, writeTurn: { issued: false } };
    await tool.handler(turn, { title: "회의 A", from: "10:00", to: "11:00" });
    const second = await tool.handler(turn, { title: "회의 B", from: "10:30", to: "11:30" });
    expect(second.confirmation.summary).toBe(
      "2가지를 함께 저장합니다.\n1. 「회의 A」을 넣습니다. 이 카드에 함께 담긴 일정과 시간이 겹칩니다: 「회의 B」(10:30~11:30).\n2. 「회의 B」을 넣습니다. 이 카드에 함께 담긴 일정과 시간이 겹칩니다: 「회의 A」(10:00~11:00)."
    );
    expect(second.summary).toContain("「회의 B」(10:30~11:30)");
    // 원래 항목은 그대로 둔다(셋째 쓰기를 합칠 때 다시 센다).
    expect(turn.writeTurn.items[0].summary).toContain("겹치는 다른 일정은 없습니다");
  });
});
