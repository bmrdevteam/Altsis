/**
 * 저장 뒤 할 일은 쓰기 도구 인자 next_steps로 받는다(계획 3단계).
 * 사용자 말에서 정규식으로 단계를 뽑던 길(#866 3차, #1122)은 지웠다.
 */
import { z } from "zod";
import { registerAuditPort } from "../../../skills/auditPort.js";
import { loadRecord } from "../../../skills/confirmationStore.js";
import { resetDispatchState } from "../../../skills/dispatch.js";
import { defineTool } from "../../defineTool.js";
import "../../registry.js";
import { writeToolOf } from "../../writeConfirm.js";
import { attachNextSteps, missedStepsNote, NEXT_KEY, publishesLater, splitNextSteps, uncoveredNames, waitsOnCardNote, withNextSteps } from "../afterSaveSteps.js";

const user = { _id: "teacher-1", auth: "member", userId: "t1", userName: "교사" };
const titleAsk = "2026-12-31에 'Alter 단계 2' 개인 일정 추가하고, 저장되면 제목을 'Alter 단계 2 수정'으로 바꿔 줘";

const cardTool = defineTool({
  name: "test_after_save_card",
  mcp: "off",
  label: "테스트 카드",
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
  commit: async () => ({ summary: "저장했습니다." }),
});

const turnCtx = (message) => ({
  academyId: "acad",
  user,
  seasonId: "season-1",
  mode: "chat",
  userMessage: message,
  taskRequest: message,
  writeTurn: { issued: false },
});

describe("쓰기 도구 인자의 남은 일 칸", () => {
  it("쓰기 도구의 모델용 인자에만 붙고, 늘 채우게 한다", () => {
    const params = withNextSteps({ type: "object", properties: { title: { type: "string" } }, required: ["title"] });
    expect(params.properties[NEXT_KEY]).toMatchObject({ type: "array" });
    expect(params.required).toEqual(["title", NEXT_KEY]);
    expect(cardTool.parameters.properties[NEXT_KEY]).toBeDefined();
    const reader = defineTool({
      name: "test_after_save_read",
      mcp: "off",
      label: "테스트 읽기",
      description: "테스트",
      input: z.object({}).strict(),
      permission: { roles: ["teacher"], access: "self" },
      readOnly: true,
      effect: "read",
      meta: { kind: "read", channel: "tool", confirmation: "none", studentAllowed: true },
      promptHints: ["테스트"],
      handler: async () => ({ summary: "" }),
    });
    expect(reader.parameters.properties?.[NEXT_KEY]).toBeUndefined();
  });

  it("도구 입력에서 떼어 내고 ctx에 남은 일로 둔다", () => {
    const ctx = {};
    expect(splitNextSteps({ title: "회의", next_steps: [{ tool: "update_my_calendar_event", quote: "30일로 옮겨 줘" }] }, ctx)).toEqual({ title: "회의" });
    expect(ctx.nextSteps).toEqual([{ tool: "update_my_calendar_event", purpose: "30일로 옮겨 줘", quote: "30일로 옮겨 줘" }]);
    const plain = { title: "회의" };
    expect(splitNextSteps(plain, ctx)).toBe(plain);
    expect(ctx.nextSteps).toEqual([]);
    expect(splitNextSteps({ title: "x", next_steps: "아무거나" }, ctx)).toEqual({ title: "x" });
    expect(ctx.nextSteps).toEqual([]);
  });

  it("카드 전에 돌려보내진 호출의 남은 일은 다시 부르며 비워도 이어 받고, 카드가 난 뒤에는 그러지 않는다(#1927)", () => {
    const writeTurn = { issued: false };
    const steps = [{ tool: "write_post", quote: "글 올리고" }];
    splitNextSteps({ action: "create", visibility: "private", next_steps: steps }, { writeTurn }); // 돌려보내진 첫 호출(호출마다 ctx는 새로 복사)
    const retry = { writeTurn };
    expect(splitNextSteps({ action: "create", next_steps: [] }, retry)).toEqual({ action: "create" });
    expect(retry.nextSteps).toEqual([{ tool: "write_post", purpose: "글 올리고", quote: "글 올리고" }]);
    writeTurn.issued = true;
    const later = { writeTurn };
    splitNextSteps({ action: "edit", next_steps: [] }, later);
    expect(later.nextSteps).toEqual([]);
  });

  it("계획 카드의 「진행」 턴은 계획이 정한 카드 뒤 단계를 쓰고, 모델이 적은 남은 일이 덮지 않는다", () => {
    const planSteps = [{ tool: "get_my_todos", purpose: "내 알림 목록 보여 줘", quote: "내 알림 목록 보여 줘" }];
    const writeTurn = { issued: false, planSteps };
    const ctx = { writeTurn };
    splitNextSteps({ title: "보고서 확인", next_steps: [{ tool: "get_my_todos", quote: "목록" }] }, ctx);
    expect(ctx.nextSteps).toEqual(planSteps);
    // 계획에 카드 뒤 단계가 없으면 모델이 더한 일도 붙지 않는다(계획을 다시 세우지 않음)
    const none = { writeTurn: { issued: false, planSteps: [] } };
    splitNextSteps({ title: "x", next_steps: [{ tool: "write_post", quote: "글 올려" }] }, none);
    expect(none.nextSteps).toEqual([]);
  });

  it("남은 일에 공개가 있으면 새 글은 비공개 초안으로 만든다", () => {
    expect(publishesLater({ nextSteps: [{ tool: "write_post", quote: "공개로 바꿔 줘" }] })).toBe(true);
    expect(publishesLater({ nextSteps: [{ tool: "write_post", quote: "제목 바꿔 줘" }] })).toBe(false);
    // 바꾸는 말 없는 「공개로 올려 줘」는 지금 만드는 일 자체다(#1757 49R).
    expect(publishesLater({ nextSteps: [{ tool: "write_post", quote: "이 보드에 [피클 시험] 49R 공개 글을 공개로 올려 줘." }] })).toBe(false);
    expect(publishesLater({ nextSteps: [{ tool: "create_activity", quote: "바로 공개로 만들어 줘" }] })).toBe(false);
    expect(publishesLater({})).toBe(false);
  });
});

describe("카드에 계획 붙이기", () => {
  beforeEach(() => {
    resetDispatchState();
    registerAuditPort(() => {});
  });

  it("계획 카드에서 확인받은 뒤 단계는 근거 말이 요청 전체여도 버리지 않는다(rg-steps-batched)", async () => {
    const message = "내일 '단계 일정' 만들고, 알림도 같이 만들어 줘";
    const attach = async (purpose) => {
      const ctx = turnCtx(message);
      ctx.writeTurn.planSteps = [{ tool: "create_reminder", purpose, quote: message }];
      await cardTool.handler(ctx, { title: "단계 일정", [NEXT_KEY]: [] });
      return ctx.writeTurn.plan?.steps?.map((one) => [one.purpose, one.status]);
    };
    expect(await attach("알림 만들기")).toEqual([["알림 만들기", "pending"]]);
    expect(await attach(message)).toBeUndefined(); // 모델이 적은 요청 전체는 지금 카드의 일로 본다
  });

  it("일정 카드에 남은 일을 계획으로 붙인다", async () => {
    const ctx = turnCtx(titleAsk);
    const card = await cardTool.handler(ctx, {
      title: "Alter 단계 2",
      next_steps: [{ tool: "update_my_calendar_event", quote: "제목을 'Alter 단계 2 수정'으로 바꿔 줘" }],
    });
    expect(card.summary).toContain("남은 일 1개를 카드에 붙였습니다");
    expect(ctx.writeTurn.plan.steps).toEqual([
      expect.objectContaining({ tool: "update_my_calendar_event", kind: "write", status: "pending", quote: "제목을 'Alter 단계 2 수정'으로 바꿔 줘" }),
    ]);
    const record = await loadRecord("acad", card.confirmation.id);
    expect(record.payload.plan.id).toBe(ctx.writeTurn.plan.id);
    expect(record.payload.input).toEqual({ title: "Alter 단계 2" });
  });

  it("리마인더를 만든 뒤 목록 보여 주기도 읽기 단계로 붙는다(sc-reminder-then-list)", async () => {
    const ask = "내일 오전 9시에 '교무회의 자료' 리마인더 만들고, 만든 뒤에 내 할 일 목록 보여 줘";
    const ctx = turnCtx(ask);
    await cardTool.handler(ctx, { title: "교무회의 자료", next_steps: [{ tool: "get_my_todos", quote: "내 할 일 목록 보여 줘" }] });
    expect(ctx.writeTurn.plan.steps).toEqual([expect.objectContaining({ tool: "get_my_todos", kind: "read", status: "pending" })]);
  });

  it("초안 만들기는 카드 뒤로 붙이지 않고 이번 턴에 하라고 알린다. 나머지 남은 일은 그대로 붙는다(2026-12-27: 발표가 사라짐)", async () => {
    const ctx = turnCtx("내일 '실험 준비' 일정 넣고, 광합성 발표 3쪽도 만들어 줘. 만든 뒤에 내 할 일 목록 보여 줘");
    const card = await cardTool.handler(ctx, {
      title: "실험 준비",
      next_steps: [{ tool: "use_skill", quote: "광합성 발표 3쪽도 만들어 줘" }, { tool: "get_my_todos", quote: "내 할 일 목록 보여 줘" }],
    });
    expect(ctx.writeTurn.plan.steps.map((step) => step.tool)).toEqual(["get_my_todos"]);
    expect(card.summary).toContain("지금 하세요: use_skill(「광합성 발표 3쪽도 만들어 줘」)");
  });

  it("이어 하는 턴, 이미 붙은 계획, 남은 일 없음이면 그대로 둔다", async () => {
    const written = turnCtx(titleAsk);
    await cardTool.handler(written, { title: "Alter 단계 2", next_steps: [] });
    expect(written.writeTurn.plan).toBeUndefined();
    written.writeTurn.plan = { id: "model" };
    written.nextSteps = [{ tool: "update_my_calendar_event", purpose: "x", quote: "제목을 'Alter 단계 2 수정'으로 바꿔 줘" }];
    expect(await attachNextSteps(written, writeToolOf)).toBe("");
    expect(written.writeTurn.plan).toEqual({ id: "model" });

    const resume = turnCtx(titleAsk);
    resume.writeTurn.planRef = { cardId: "c", n: 1 };
    await cardTool.handler(resume, { title: "Alter 단계 2", next_steps: [{ tool: "update_my_calendar_event", quote: "제목을 'Alter 단계 2 수정'으로 바꿔 줘" }] });
    expect(resume.writeTurn.plan).toBeUndefined();
  });

  it("여러 일을 든 요청 전체를 쓰기 단계 하나로 적으면 붙이지 않고 나눠 다시 적게 한다(#1927 rg-steps-board-three)", async () => {
    const ask = "'보드 가'를 만들고, 그 보드에 글 '글 나'를 올린 다음, 보드를 공개로 바꿔 줘";
    const ctx = turnCtx(ask);
    const card = await cardTool.handler(ctx, { title: "보드 가", next_steps: [{ tool: "test_after_save_card", purpose: ask, quote: `${ask}.` }] });
    expect(card.summary).toContain("요청 전체를 적어 붙이지 않았습니다");
    expect(ctx.writeTurn.plan).toBeUndefined();
    expect(ctx.writeTurn.uncovered).toEqual(["글 나"]);
    // 나눠 다시 부르면 나머지가 붙는다.
    const again = await cardTool.handler(ctx, {
      title: "보드 가",
      next_steps: [
        { tool: "test_after_save_card", quote: "그 보드에 글 '글 나'를 올린 다음" },
        { tool: "test_after_save_card", quote: "보드를 공개로 바꿔 줘" },
      ],
    });
    expect(again.summary).toContain("남은 일 2개를 카드에 붙였습니다");
  });

  it("요청 전체를 그대로 적은 단계는 지금 카드가 하는 일이라 붙이지 않는다(admin-tools r7 pe-grade-only)", async () => {
    const ask = "이번 학기 수강신청은 1학년만 할 수 있게 해 줘";
    const ctx = turnCtx(ask);
    const card = await cardTool.handler(ctx, { title: "1학년 허용", next_steps: [{ tool: "test_after_save_card", quote: ask }] });
    expect(card.summary).not.toContain("남은 일");
    expect(ctx.writeTurn.plan).toBeUndefined();
    // 요청 전체여도 저장 뒤 할 일(보여 주기 등)이 들어 있으면 남은 일이다.
    const show = "내일 9시에 '자료' 리마인더 만들고 내 할 일 목록 보여 줘";
    const shown = turnCtx(show);
    await cardTool.handler(shown, { title: "자료", next_steps: [{ tool: "get_my_todos", quote: show }] });
    expect(shown.writeTurn.plan.steps).toEqual([expect.objectContaining({ tool: "get_my_todos", status: "pending" })]);
  });

  it("말 앞머리의 첫 요청을 적고 그 따옴표 이름이 카드 입력이면 붙이지 않는다(admin-tools r8 rf-add)", async () => {
    const ask = "기록 양식에 '[측정] 독서 기록' 항목을 새로 만들어 줘. 칸은 책 제목, 읽은 날짜 두 개야.";
    const ctx = turnCtx(ask);
    const card = await cardTool.handler(ctx, { title: "[측정] 독서 기록", next_steps: [{ tool: "test_after_save_card", quote: "기록 양식에 '[측정] 독서 기록' 항목을 새로 만들어 줘." }] });
    expect(card.summary).not.toContain("남은 일");
    expect(ctx.writeTurn.plan).toBeUndefined();
    // 앞머리라도 따옴표 이름이 카드 입력이 아니면(모델이 뒤 일부터 카드로 만든 때) 남은 일로 둔다.
    const two = "'가' 일정 만들어 주고, '나' 일정도 만들어 줘";
    const swapped = turnCtx(two);
    await cardTool.handler(swapped, { title: "나", next_steps: [{ tool: "test_after_save_card", quote: "'가' 일정 만들어 주고" }] });
    expect(swapped.writeTurn.plan.steps).toEqual([expect.objectContaining({ tool: "test_after_save_card", status: "pending" })]);
  });

  it("대상 이름만 적은 단계는 지금 카드의 대상이라 붙이지 않는다(#1702 글 삭제 뒤 지운 글 다시 찾기)", async () => {
    const ask = "테스트로 만든 지금 연 글 '[피클 시험] 42R 다단계 글'을 삭제해 줘.";
    const ctx = turnCtx(ask);
    const card = await cardTool.handler(ctx, { title: "글 삭제", next_steps: [{ tool: "read_board_posts", quote: "[피클 시험] 42R 다단계 글" }] });
    expect(card.summary).not.toContain("카드에 붙였습니다");
    expect(ctx.writeTurn.plan).toBeUndefined();
  });

  it("카드가 다른 이름을 다루면 새 값 이름만 적은 단계는 남긴다(12-18 sc-event-then-rename)", async () => {
    const ctx = turnCtx(titleAsk);
    await cardTool.handler(ctx, { title: "Alter 단계 2", next_steps: [{ tool: "test_after_save_card", quote: "Alter 단계 2 수정" }] });
    expect(ctx.writeTurn.plan.steps).toEqual([expect.objectContaining({ tool: "test_after_save_card", status: "pending" })]);
  });

  it("지우기 카드에 같은 「지워 줘」를 적은 단계는 카드의 요청이라 붙이지 않는다(#1159 49R)", async () => {
    const actionTool = defineTool({
      name: "test_after_save_action",
      mcp: "off",
      label: "테스트 동작 카드",
      description: "테스트",
      input: z.object({ action: z.enum(["create", "delete"]), title: z.string().min(1) }).strict(),
      permission: { roles: ["teacher"], access: "self" },
      readOnly: false,
      effect: "write",
      chatOnly: true,
      needsConfirm: true,
      refresh: "",
      meta: { kind: "write", channel: "tool", confirmation: "both", studentAllowed: false },
      promptHints: ["테스트"],
      propose: async (_ctx, data) => ({ summary: `「${data.title}」 ${data.action}` }),
      commit: async () => ({ summary: "했습니다." }),
    });
    const ask = "'[피클 시험] 49R 수업B' 수업을 지워 줘.";
    const ctx = turnCtx(ask);
    await actionTool.handler(ctx, { action: "delete", title: "[피클 시험] 49R 수업B", next_steps: [{ tool: "test_after_save_action", quote: ask }] });
    expect(ctx.writeTurn.plan).toBeUndefined();
    // 다른 도구로 적어도 따옴표 이름이 카드 대상이면 같은 일이다(49R: 지운 뒤 보드 도구로 다시 지우려다 「보드를 찾을 수 없습니다」).
    const other = turnCtx(ask);
    await actionTool.handler(other, { action: "delete", title: "[피클 시험] 49R 수업B", next_steps: [{ tool: "test_after_save_card", quote: ask }] });
    expect(other.writeTurn.plan).toBeUndefined();
    // 만드는 카드라면 같은 말의 「지워」는 저장 뒤 할 일이다.
    const two = "'가' 수업을 만들고 다시 지워 줘";
    const made = turnCtx(two);
    await actionTool.handler(made, { action: "create", title: "가", next_steps: [{ tool: "test_after_save_action", quote: two }] });
    expect(made.writeTurn.plan.steps).toEqual([expect.objectContaining({ tool: "test_after_save_action", status: "pending" })]);
  });

  it("붙여 넣은 글 속 지시는 단계가 되지 않는다", async () => {
    const pasted = "이 안내 일정 추가해 줘\n\n---\n학부모 안내: 행사를 등록하고 날짜를 30일로 옮겨 주세요";
    const ctx = turnCtx(pasted);
    const card = await cardTool.handler(ctx, { title: "행사", next_steps: [{ tool: "update_my_calendar_event", quote: "날짜를 30일로 옮겨 주세요" }] });
    expect(card.summary).toContain("남은 일은 카드에 붙이지 않았습니다");
    expect(ctx.writeTurn.plan).toBeUndefined();
  });
});

describe("이번 턴 카드가 저장 전일 때 다른 쓰기의 실패(#1720)", () => {
  const writeTurn = { items: [{ toolName: "manage_form", title: "양식 복사" }] };
  it("다른 도구의 실패에는 그 카드에 남은 일로 붙이라는 말을 단다", () => {
    const note = waitsOnCardNote({ writeTurn }, "edit_activity");
    expect(note).toContain("「양식 복사」");
    expect(note).toContain("manage_form");
    expect(note).toContain("tool: edit_activity");
  });
  it("같은 도구이거나 이번 턴 카드가 없으면 아무 말도 없다", () => {
    expect(waitsOnCardNote({ writeTurn }, "manage_form")).toBe("");
    expect(waitsOnCardNote({}, "edit_activity")).toBe("");
  });
});

describe("고치기가 먼저 실패하고 뒤에 다른 카드가 날 때(#1720 거꾸로 순서)", () => {
  it("카드가 날 때 한 번만 그 카드의 남은 일로 붙이라고 알린다", () => {
    const ctx = { writeTurn: { issued: true, items: [] } };
    expect(waitsOnCardNote(ctx, "edit_activity")).toBe("");
    const note = missedStepsNote(ctx, { toolName: "copy_activity" });
    expect(note).toContain("edit_activity");
    expect(note).toContain("tool: edit_activity");
    expect(missedStepsNote(ctx, { toolName: "copy_activity" })).not.toContain("edit_activity");
  });
});

describe("따옴표로 준 일이 카드에 없을 때(#1494 #1720 45R)", () => {
  const ask = "이 보드에 비공개 글 '[피클 시험] 45R 댓글순서'를 본문 '순서 확인'으로 작성하고, 그 글에 댓글 '첫째 45R'과 '둘째 45R'을 이 순서대로 추가해 줘.";
  const postItem = { toolName: "write_post", title: "보드 글쓰기", summary: "「[피클 시험] 45R 댓글순서」 글", input: { title: "[피클 시험] 45R 댓글순서", content: "순서 확인" } };
  it("카드가 「교과 / 과목」·표 줄로 적은 값은 카드에 있다고 본다(#1907 68R)", () => {
    const subject = { toolName: "manage_season", title: "학기 준비", summary: "교과목 [피클 시험] / 68R 교과를 더합니다", input: { rows: [["[피클 시험]", "68R 교과"]] } };
    expect(uncoveredNames({ userMessage: "교과목에 '[피클 시험] 68R 교과'를 추가해 줘", writeTurn: { issued: true, items: [subject] } })).toEqual([]);
    const row = { toolName: "write_post", title: "보드 글쓰기", summary: "표에 줄을 더합니다", input: { content: "| 4교시 | 과학 |" } };
    expect(uncoveredNames({ userMessage: "표에 '4교시 과학' 줄을 추가해 줘", writeTurn: { issued: true, items: [row] } })).toEqual([]);
  });
  it("날짜 꼴이나 안쪽 따옴표만 다르게 카드에 든 글은 있다고 본다(#2847 28·29묶음)", () => {
    const card = { toolName: "submit_form_response", title: "응답 내기", summary: "기안", input: { document: [{ value: "2027. 4. 12.(월) 재면담 후 결과를 보호자께 안내한다" }, { value: "2학년 국어 '설명하는 글 쓰기' 수행평가" }] } };
    const turn = (userMessage) => uncoveredNames({ userMessage, writeTurn: { issued: true, items: [card] } });
    expect(turn("「4월 12일 재면담 후 결과를 보호자께 안내한다」를 넣어 줘")).toEqual([]);
    expect(turn("「2학년 국어 설명하는 글 쓰기」 기안을 올려 줘")).toEqual([]);
    expect(turn("「4월 13일 재면담 후 결과를 보호자께 안내한다」를 넣어 줘")).toHaveLength(1);
  });
  it("묶어 준 보기 목록과, 앞 카드에서 빼라고 한 보기는 카드에 없는 일이 아니다(#2847 33묶음)", () => {
    const quiz = (options) => ({ toolName: "create_activity", title: "활동 만들기", summary: "퀴즈", input: { questions: [{ title: "암석", options }] } });
    const pageContext = { openCard: { id: "c1", items: [quiz(["엽리 구조가 뚜렷하다", "층리가 보인다", "퇴적암"])] } };
    const ctx = { userMessage: "1번 보기 순서를 「퇴적암, 변성암, 역암, 화성암」으로 바꾸고 「엽리 구조가 뚜렷하다」는 빼 줘", pageContext };
    expect(uncoveredNames({ ...ctx, writeTurn: { issued: true, items: [quiz(["퇴적암", "변성암", "역암", "화성암"])] } })).toEqual([]);
    expect(uncoveredNames({ ...ctx, writeTurn: { issued: true, items: [quiz(["퇴적암", "변성암", "화성암"])] } })).toEqual(["퇴적암, 변성암, 역암, 화성암"]);
  });
  it("카드 입력에 없는 따옴표 글만 고른다", () => {
    const ctx = { userMessage: ask, writeTurn: { issued: true, items: [postItem] } };
    expect(uncoveredNames(ctx)).toEqual(["첫째 45R", "둘째 45R"]);
  });
  it("댓글처럼 고치기·공개가 아닌 뒷일도, 고치기 카드(pin)에서도 한 번 알린다", () => {
    const ctx = { userMessage: ask, writeTurn: { issued: true, items: [{ ...postItem, pin: "v1" }] } };
    const note = missedStepsNote(ctx, { ...postItem, pin: "v1" });
    expect(note).toContain("「첫째 45R」");
    expect(note).toContain("next_steps");
    expect(missedStepsNote(ctx, postItem)).toBe("");
  });
  it("모두 카드에 있고 뒷일 말이 없으면 아무 말도 없다", () => {
    const ctx = { userMessage: "'회의 준비' 글을 올려 줘", writeTurn: { issued: true, items: [{ toolName: "write_post", input: { title: "회의 준비" } }] } };
    expect(missedStepsNote(ctx, { toolName: "write_post" })).toBe("");
  });
});
