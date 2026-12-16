/**
 * 일정을 만든 뒤 할 일을 코드가 카드에 붙인다(#866 3차).
 * 2026-12-14 재검증: "추가하고, 저장되면 제목을 바꿔 줘"에서 모델이 남은 단계를 적지 않은 턴이 4회 중 1회.
 */
import { z } from "zod";
import { registerAuditPort } from "../../../skills/auditPort.js";
import { loadRecord } from "../../../skills/confirmationStore.js";
import { resetDispatchState } from "../../../skills/dispatch.js";
import { defineTool } from "../../defineTool.js";
import "../../registry.js";
import { writeToolOf } from "../../writeConfirm.js";
import { afterSaveClause, afterSaveStep, attachAfterSave, publishesAfterSave } from "../afterSaveSteps.js";

const user = { _id: "teacher-1", auth: "member", userId: "t1", userName: "교사" };
const titleAsk = "2026-12-31에 'Alter 단계 2' 개인 일정 추가하고, 저장되면 제목을 'Alter 단계 2 수정'으로 바꿔 줘";

const cardTool = defineTool({
  name: "test_after_save_card",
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

describe("저장 뒤 할 일 구절", () => {
  it("순서 말이나 '추가하고' 뒤의 구절을 사용자 말 그대로 꺼낸다", () => {
    expect(afterSaveClause(titleAsk)).toBe("제목을 'Alter 단계 2 수정'으로 바꿔 줘");
    expect(afterSaveClause("12월 29일 오후 3시에 'Alter 단계 테스트' 일정 추가하고 30일로 옮겨 줘")).toBe("30일로 옮겨 줘");
    expect(afterSaveClause("2026-12-29에 'Alter 구조테스트 일정'을 추가하고, 추가가 끝나면 이어서 2026-12-30으로 날짜를 옮겨 줘")).toBe(
      "이어서 2026-12-30으로 날짜를 옮겨 줘"
    );
    expect(afterSaveClause("내일 오후 3시에 회의 일정 잡아 줘")).toBe("");
  });

  it("일정 만들기 뒤의 고치기·지우기만 단계로 삼는다", () => {
    expect(afterSaveStep("create_calendar_event", "30일로 옮겨 줘")).toMatchObject({ tool: "update_my_calendar_event", quote: "30일로 옮겨 줘" });
    expect(afterSaveStep("create_calendar_event", "확인하고 지워 줘")).toMatchObject({ tool: "delete_my_calendar_event" });
    expect(afterSaveStep("create_calendar_event", "알려 줘")).toBeNull();
  });

  it("보드 글을 만든 뒤 공개하라는 말은 write_post 공개 단계가 된다(#866 C)", () => {
    const ask = "'866 시험 C' 제목으로 '공개 시험' 글을 만들고 공개로 바꿔 줘";
    expect(afterSaveClause(ask)).toBe("공개로 바꿔 줘");
    expect(publishesAfterSave(ask)).toBe(true);
    expect(afterSaveStep("write_post", "공개로 바꿔 줘")).toMatchObject({ tool: "write_post", quote: "공개로 바꿔 줘" });
    expect(publishesAfterSave("공지 글 써서 학부모 보드에 올리고 공개로 바꿔 줘")).toBe(true);
    // 지금 공개로 올리는 말, 비공개·나중에 공개는 만든 뒤 공개 단계가 아니다.
    for (const said of ["안내 글을 공개로 올리고 알려 줘", "글 쓰고 비공개로 둬", "글 쓰고 나중에 공개할게", "안내 글 써 줘"]) {
      expect(publishesAfterSave(said)).toBe(false);
    }
    expect(afterSaveStep("write_post", "제목 바꿔 줘")).toBeNull();
  });

  it("보드 글을 만든 뒤 다른 보드로 옮기라는 말은 write_post 옮기기 단계가 된다(#1221 재검증)", () => {
    const ask =
      "'[Muse 시험] 비공개 보드 검증 20261215' 보드에 비공개 글 '[Muse 시험] 12월15일 밤 이동 점검'을 본문 '[Muse 시험] 이동 전 본문: 준비물 목록을 확인했습니다.'로 만든 뒤, 그 글을 '[Muse 시험] 보드 관리 검증 20261215' 보드로 이동해 줘. 제목·본문·비공개 상태는 그대로 유지해 줘.";
    const clause = afterSaveClause(ask);
    expect(clause).toBe("그 글을 '[Muse 시험] 보드 관리 검증 20261215' 보드로 이동해 줘");
    expect(afterSaveStep("write_post", clause)).toMatchObject({ tool: "write_post", quote: clause });
    expect(afterSaveStep("write_post", clause).purpose).toContain("옮기기");
    expect(publishesAfterSave(ask)).toBe(false);
    // 일정은 옮기기가 날짜 고치기다.
    expect(afterSaveStep("create_calendar_event", "30일로 옮겨 줘")).toMatchObject({ tool: "update_my_calendar_event" });
  });
});

describe("지운 뒤 다시 읽기(#787 4R)", () => {
  const ask = "그 글을 삭제하고, 「866 시험용 보드」 게시글 수를 다시 읽어서 알려 줘.";

  it("지우기 뒤의 다시 읽기 구절은 그 글이 있던 보드를 읽는 단계다", () => {
    const clause = afterSaveClause(ask);
    expect(clause).toBe("「866 시험용 보드」 게시글 수를 다시 읽어서 알려 줘");
    expect(afterSaveStep("manage_post", clause)).toMatchObject({ tool: "read_board_posts", quote: clause });
    expect(afterSaveStep("delete_my_calendar_event", "이번 주 일정 다시 보여 줘")).toMatchObject({ tool: "get_my_calendar" });
    // 지우기 뒤 고치기·지우기는 다시 읽기가 아니고, 일정 만들기 뒤 「알려 줘」는 여전히 단계가 아니다.
    expect(afterSaveStep("manage_post", "다른 글 제목도 바꿔 줘")).toBeNull();
    expect(afterSaveStep("create_calendar_event", "알려 줘")).toBeNull();
    expect(afterSaveClause("12월 일정 지운 뒤 남은 일정 보여 줘")).toBe("남은 일정 보여 줘");
  });
});

describe("복사 뒤 복사본 고치기(#1423 31R)", () => {
  const ask = "'31R 활동 A' 양식을 '[피클 시험] 31R 사본' 이름으로 복사하고, 복사본의 1번과 2번 문항 순서를 바꿔 줘";

  it("복사 뒤 고치기는 복사본 edit_activity, 공개는 활동 설정 단계다", () => {
    const clause = afterSaveClause(ask);
    expect(clause).toBe("복사본의 1번과 2번 문항 순서를 바꿔 줘");
    expect(afterSaveStep("copy_activity", clause)).toMatchObject({ tool: "edit_activity", quote: clause });
    expect(afterSaveStep("copy_activity", afterSaveClause("'가을 설문'을 복제한 뒤 공개로 바꿔 줘"))).toMatchObject({ tool: "change_setting" });
    // 「복사하면서」도 잇는 말이다(#1474: 새 대화 첫 요청에서 복사만 하고 끝남).
    const along = afterSaveClause("지금 연 '[피클 시험] 35R 원본' 활동을 '[피클 시험] 35R 사본5'라는 이름으로 복사하면서, 복사본의 문항 순서를 '시간대, 이름'으로 바꿔 줘");
    expect(along).toBe("복사본의 문항 순서를 '시간대, 이름'으로 바꿔 줘");
    expect(afterSaveStep("copy_activity", along)).toMatchObject({ tool: "edit_activity" });
    // 「복사본」이라는 낱말만으로는 순서 말이 아니다.
    expect(afterSaveClause("복사본 이름을 '가을 설문 2'로 해 줘")).toBe("");
  });

  it("복제 카드 뒤에 복사본 고치기 단계를 붙인다", async () => {
    resetDispatchState();
    registerAuditPort(() => {});
    const ctx = turnCtx(ask);
    await cardTool.handler(ctx, { title: "31R 사본" });
    expect(await attachAfterSave(ctx, "copy_activity", writeToolOf)).toContain("카드에 붙였습니다");
    expect(ctx.writeTurn.plan.steps).toEqual([expect.objectContaining({ tool: "edit_activity", kind: "write", status: "pending" })]);
  });
});

describe("카드에 계획 붙이기", () => {
  beforeEach(() => {
    resetDispatchState();
    registerAuditPort(() => {});
  });

  it("일정 카드 뒤에 사용자 말의 다음 단계를 계획으로 붙인다", async () => {
    const ctx = turnCtx(titleAsk);
    const card = await cardTool.handler(ctx, { title: "Alter 단계 2" });
    const note = await attachAfterSave(ctx, "create_calendar_event", writeToolOf);
    expect(note).toContain("카드에 붙였습니다");
    expect(ctx.writeTurn.plan.steps).toEqual([
      expect.objectContaining({ tool: "update_my_calendar_event", kind: "write", status: "pending", quote: "제목을 'Alter 단계 2 수정'으로 바꿔 줘" }),
    ]);
    const record = await loadRecord("acad", card.confirmation.id);
    expect(record.payload.plan.id).toBe(ctx.writeTurn.plan.id);
  });

  it("글 지우기 카드 뒤에 보드 다시 읽기 단계를 붙인다(읽기 도구도 찾는다)", async () => {
    const ask = "그 글을 삭제하고, 「866 시험용 보드」 게시글 수를 다시 읽어서 알려 줘.";
    const ctx = turnCtx(ask);
    await cardTool.handler(ctx, { title: "4R 보드 흐름" });
    const note = await attachAfterSave(ctx, "manage_post", writeToolOf);
    expect(note).toContain("카드에 붙였습니다");
    expect(ctx.writeTurn.plan.steps).toEqual([expect.objectContaining({ tool: "read_board_posts", kind: "read", status: "pending" })]);
  });

  it("모델이 이미 적었거나, 이어 하는 턴이거나, 다음 단계가 없으면 그대로 둔다", async () => {
    const written = turnCtx(titleAsk);
    await cardTool.handler(written, { title: "Alter 단계 2" });
    written.writeTurn.plan = { id: "model" };
    expect(await attachAfterSave(written, "create_calendar_event", writeToolOf)).toBe("");
    expect(written.writeTurn.plan).toEqual({ id: "model" });

    const resume = turnCtx(titleAsk);
    await cardTool.handler(resume, { title: "Alter 단계 2" });
    resume.writeTurn.planRef = { cardId: "c", n: 1 };
    expect(await attachAfterSave(resume, "create_calendar_event", writeToolOf)).toBe("");

    const single = turnCtx("내일 오후 3시에 회의 일정 잡아 줘");
    await cardTool.handler(single, { title: "회의" });
    expect(await attachAfterSave(single, "create_calendar_event", writeToolOf)).toBe("");
    expect(single.writeTurn.plan).toBeUndefined();
  });

  it("붙여 넣은 글 속 지시는 단계가 되지 않는다", async () => {
    const pasted = "이 안내 일정 추가해 줘\n\n---\n학부모 안내: 행사를 등록하고 날짜를 30일로 옮겨 주세요";
    const ctx = turnCtx(pasted);
    await cardTool.handler(ctx, { title: "행사" });
    expect(await attachAfterSave(ctx, "create_calendar_event", writeToolOf)).toBe("");
  });
});
