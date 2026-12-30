import {
  ACTIVITY_EDITOR_FILING,
  OFF_SCREEN_FILING,
  RESPONSE_SCREEN_UNREAD,
  resolveFormResponseDraftContext,
  resolveFormResponseDraftWithForms,
} from "../lib/formResponseDraftTarget.js";
import { FILING_ASK_TAIL } from "../lib/filingAsk.js";

const fields = [{ fieldId: "f1", label: "기안문", type: "docResponse" }];

describe("응답 초안이 일할 자리(#829 #830)", () => {
  test("칸을 보낸 응답 화면이면 화면 문맥을 그대로 쓴다", () => {
    const ctx = { message: "조퇴 기안 써 줘", pageContext: { pageType: "form-response", formId: "f", fields } };
    expect(resolveFormResponseDraftContext({ ctx, hints: { material: "3교시 병원 조퇴" } })).toBeNull();
  });

  test("응답 화면인데 칸이 없으면 내부 오류 대신 다시 요청하라는 사실을 넘긴다", () => {
    const out = resolveFormResponseDraftContext({ ctx: { pageContext: { pageType: "form-response", formId: "f" } } });
    expect(out).toEqual({ stop: RESPONSE_SCREEN_UNREAD });
  });

  test("양식 목록 화면에서는 실행하지 않고 find_my_form 바로가기로 잇게 한다", () => {
    const out = resolveFormResponseDraftContext({
      ctx: { message: "별무리학교 결재 시스템 양식에 응답을 작성해줘", pageContext: { pageType: "forms" } },
    });
    expect(out).toEqual({ stop: OFF_SCREEN_FILING });
    expect(out.stop).toContain("find_my_form");
    expect(out.stop).not.toContain("필드");
  });

  test("활동 편집 화면에서는 활동을 고치지 말고 그 활동의 응답 화면으로 잇게 한다", () => {
    const out = resolveFormResponseDraftContext({
      ctx: { message: "이 영수증으로 결재 양식 작성해줘", pageContext: { pageType: "activity", formId: "f", boardId: "b" } },
    });
    expect(out).toEqual({ stop: ACTIVITY_EDITOR_FILING });
    expect(out.stop).toMatch(/새 활동이나 양식 초안을 만들지/);
  });

  test("바로가기로 온 응답 화면은 앞 말의 사진(영수증)을 자료로 함께 읽는다", () => {
    const receipt = { kind: "image", key: "alt/alter/r.png", name: "영수증.png", mimeType: "image/png", carried: true };
    const out = resolveFormResponseDraftContext({
      ctx: {
        message: "이 영수증으로 결재 양식 작성해줘",
        pageContext: { pageType: "form-response", formId: "f", fields, carriedImages: [receipt] },
      },
    });
    expect(out.ctx.pageContext.attachments).toEqual([
      { kind: "image", key: "alt/alter/r.png", name: "영수증.png", mimeType: "image/png" },
    ]);
  });

  test("이번 말에 사진이 있으면 앞 사진을 더하지 않는다", () => {
    const now = { kind: "image", key: "alt/alter/n.png" };
    const ctx = {
      message: "기안 써 줘",
      pageContext: { pageType: "form-response", formId: "f", fields, attachments: [now], carriedImages: [{ kind: "image", key: "alt/alter/old.png" }] },
    };
    expect(resolveFormResponseDraftContext({ ctx })).toBeNull();
  });
});

describe("응답 작성 화면의 에이전트 턴 안내(#868 재검증)", () => {
  const { formResponseScreenNote } = jest.requireActual("../lib/formResponseDraftTarget.js");
  const { buildTurnNotes, TURN_NOTES } = jest.requireActual("../../agent/turnNotes/index.js");
  const page = { pageType: "form-response", label: "[Muse 시험] 게시판 · 별무리학교 결재 시스템", fields: [{ id: "f1", label: "제목" }] };

  it("응답 화면이고 칸이 왔으면 응답 칸 채우기·바꾸기는 응답 초안이라고 알린다", () => {
    const note = formResponseScreenNote(page);
    expect(note).toContain("별무리학교 결재 시스템");
    expect(note).toContain("use_skill skillId form-response-draft");
    expect(note).toContain("결재자·회람");
    expect(formResponseScreenNote({ ...page, fields: [] })).toBe("");
    expect(formResponseScreenNote({ pageType: "activity", fields: page.fields })).toBe("");
  });

  it("대화에 올린 파일이 칸에 없으면 넣을 길을 알리고, 모델이 고르면 화면에 넣으라고 알린다", () => {
    const { putFormFilesTurn } = jest.requireActual("../lib/formResponseDraftTarget.js");
    const withFile = { ...page, formFiles: ["안내.pdf"] };
    expect(formResponseScreenNote(withFile)).toContain("안내.pdf");
    expect(formResponseScreenNote(page)).not.toContain("files true");
    expect(formResponseScreenNote({ ...withFile, fields: [] })).toContain("files true");
    const call = (pageContext, more) => {
      const turnFacts = {};
      return [putFormFilesTurn({ pageContext, turnFacts }, { skillId: "form-response-draft", material: "", files: true, ...more }), turnFacts.formFiles === true];
    };
    expect(call(withFile)).toEqual([expect.objectContaining({ endWith: "첨부한 파일을 양식의 파일 칸에 넣을게요." }), true]);
    expect(call(withFile, { material: "제목: 서버 이용료" })).toEqual([null, true]);
    expect(call(withFile, { files: undefined })).toEqual([null, false]);
    expect(call(page)).toEqual([null, false]);
  });

  it("대화 턴에 use_skill이 있을 때만 붙는다", () => {
    const turn = (runnable, mode = "chat") => ({
      message: "결재자와 회람은 관리자뮤즈 선생님으로 지정해 줘.",
      input: {},
      ctx: { pageContext: page },
      mode,
      runnable,
      skillGate: { actor: {} },
    });
    const only = TURN_NOTES.filter((one) => one.id === "form-response-screen");
    const ids = (t) => buildTurnNotes(t, only).applied.map((one) => one.id);
    expect(ids(turn([{ name: "use_skill" }]))).toContain("form-response-screen");
    expect(ids(turn([]))).not.toContain("form-response-screen");
  });

  test("화면 밖이면 낼 수 있는 양식과 결재 칸 있는 양식을 코드가 세어 붙인다(#1159 44R)", async () => {
    const board = { _id: "b1", name: "교무", members: [], writers: [], creator: "u1" };
    const make = (forms) => ({
      academyId: "a",
      school: { _id: "s" },
      user: { _id: "u1", auth: "teacher" },
      message: "결재 초안을 하나 만들어 줘",
      pageContext: { pageType: "document" },
      deps: { loadAccessibleAltBoardFormsContext: async () => ({ boards: [board], forms, schoolRole: "teacher" }) },
    });
    const none = await resolveFormResponseDraftWithForms({ ctx: make([]) });
    expect(none.stop.startsWith(OFF_SCREEN_FILING)).toBe(true);
    expect(none.stop).toContain("낼 수 있는 보드 양식이 하나도 없습니다");
    expect(none.stop).toContain("양식이나 화면을 열어 달라고 하지 말고");
    const form = (id, title, extra = {}) => ({ _id: id, board: "b1", title, kind: "form", fields: [], ...extra });
    const some = await resolveFormResponseDraftWithForms({ ctx: make([form("f1", "조퇴신청서"), form("f2", "물품 품의서", { fields: [{ type: "approval" }] })]) });
    expect(some.stop).toContain("낼 수 있는 보드 양식 2개: 「조퇴신청서」, 「물품 품의서」");
    expect(some.stop).toContain("결재 칸이 있는 양식 1개: 「물품 품의서」");
    // 응답 화면이면 그대로(양식을 읽지 않음).
    expect(await resolveFormResponseDraftWithForms({ ctx: { pageContext: { pageType: "form-response", formId: "f", fields } }, hints: { material: "3교시 병원" } })).toBeNull();
  });

  test("앞 답이 빠진 사실 물음이면 다시 묻지 않게 표시하고, 답만 온 말은 처음 요청과 합친다", () => {
    const ctx = {
      message: "12월 10일, 24,300원",
      priorAnswer: `쓸 사실이 더 필요해요.\n- 진료 날짜\n${FILING_ASK_TAIL}`,
      taskRequest: "병원비 기안문 만들어 줘\n12월 10일, 24,300원",
      pageContext: { pageType: "form-response", formId: "f", fields },
    };
    const out = resolveFormResponseDraftContext({ ctx, request: "12월 10일, 24,300원", hints: { material: "12월 10일, 24,300원" } });
    expect(out.ctx.pageContext.askAnswered).toBe(true);
    expect(out.request).toBe("병원비 기안문 만들어 줘\n12월 10일, 24,300원");
    // 모델이 처음 요청 없이 길게 적은 request도 처음 요청을 앞에 붙인다(#2291 재검증).
    const longer = resolveFormResponseDraftContext({ ctx, request: "12월 10일 24,300원으로 결재 요청 초안을 만들어 주세요", hints: { material: "12월 10일, 24,300원" } });
    expect(longer.request.startsWith("병원비 기안문 만들어 줘")).toBe(true);
    const same = resolveFormResponseDraftContext({ ctx: { ...ctx, taskRequest: "12월 10일" }, request: "병원비 기안 12월 10일" });
    expect(same.request).toBeUndefined();
  });

  test("#2291 에이전트·「응답」 모드: 기안문 칸이 요구하는 날짜·금액이 말에 없으면 모델을 부르기 전에 묻는다", () => {
    const template = "| 항목 | 내용 |\n|---|---|\n| 진료일 | (작성) |\n| 금액 | (금액 작성) |";
    const pageContext = { pageType: "form-response", formId: "f", formTitle: "병원비 기안", fields: [{ fieldId: "d", type: "docResponse", label: "기안문", template }] };
    const out = resolveFormResponseDraftContext({ ctx: { message: "병원비 기안문 만들어줘", pageContext } });
    expect(out.ask.question).toContain("- 진료일\n- 금액");
    expect(out.stop).toBe(out.ask.question);
    expect(resolveFormResponseDraftContext({ ctx: { message: "12월 18일 진료, 3만 원 병원비 기안문 만들어줘", pageContext }, hints: { material: "12월 18일 진료, 3만 원" } })).toBeNull();
    const photo = { ...pageContext, attachments: [{ kind: "image", key: "k" }] };
    expect(resolveFormResponseDraftContext({ ctx: { message: "병원비 기안문 만들어줘", pageContext: photo } })?.ask).toBeUndefined();
  });

  test("#2291 재검증: 칸 이름이 사실을 말하지 않는 기안도 모델이 missing에 적은 사실을 초안 전에 묻는다", () => {
    const pageContext = { pageType: "form-response", formId: "f", formTitle: "결재 시스템", fields: [{ fieldId: "d", type: "docResponse", label: "기안문", template: "| 제목 | (작성) |\n| 본문 | (본문 작성) |" }] };
    const ctx = { message: "병원비 기안문 만들어줘", pageContext };
    expect(resolveFormResponseDraftContext({ ctx, hints: { material: "병원비" } })).toBeNull();
    const out = resolveFormResponseDraftContext({ ctx, hints: { material: "병원비", missing: ["진료일", "청구 금액"] } });
    expect(out.ask.question).toContain("- 진료일\n- 청구 금액");
    expect(out.ask.options[0].label).toBe("견본으로 먼저 써 줘");
    // 앞 답이 이 물음이면 다시 묻지 않는다.
    const again = resolveFormResponseDraftContext({ ctx: { ...ctx, priorAnswer: out.ask.question }, hints: { material: "12월 18일, 3만 원", missing: ["진료 기관"] } });
    expect(again.ask).toBeUndefined();
  });
});

describe("양식 이름만 말한 기안은 채울 칸을 모두 묻는다(rg-filing-bare-ask)", () => {
  const template = "| 품명 | (작성) |\n| 수량 | (작성) |\n| 금액 | (작성) |\n| 구입 사유 | (작성) |";
  const page = { pageType: "form-response", formTitle: "물품 구입 기안", fields: [{ fieldId: "d", label: "기안문", type: "docResponse", template }], responses: { d: template } };
  const ask = (message) => resolveFormResponseDraftContext({ ctx: { message, pageContext: page } });

  test("금액만 묻지 않는다", () => {
    const out = ask("물품 구입 기안 써 줘");
    expect(out.stop).toContain(FILING_ASK_TAIL);
    expect(out.stop).toContain("- 품명\n- 수량\n- 금액\n- 구입 사유");
  });

  test("내용을 말했으면 빠진 것만 묻는다", () => {
    expect(ask("물품 구입 기안 써 줘. 복사 용지 5박스").ask.question).toContain("필요해요.\n- 금액\n알려");
  });
});
