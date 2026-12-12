import {
  ACTIVITY_EDITOR_FILING,
  OFF_SCREEN_FILING,
  RESPONSE_SCREEN_UNREAD,
  resolveFormResponseDraftContext,
} from "../lib/formResponseDraftTarget.js";

const fields = [{ fieldId: "f1", label: "기안문", type: "docResponse" }];

describe("응답 초안이 일할 자리(#829 #830)", () => {
  test("칸을 보낸 응답 화면이면 화면 문맥을 그대로 쓴다", () => {
    const ctx = { message: "조퇴 기안 써 줘", pageContext: { pageType: "form-response", formId: "f", fields } };
    expect(resolveFormResponseDraftContext({ ctx })).toBeNull();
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
