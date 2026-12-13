import useSkill, { FILING_GUIDE, RESPONSE_FORM_IS_ACTIVITY } from "../../tools/defs/useSkill.tool.js";
import { isFilingRequest, isResponseFormRequest, matchDispatchIntent } from "../../routing/rules/intent.js";

describe("신청서·기안 작성 요청", () => {
  it("이미 있는 양식에 낼 글을 쓰는 요청을 알아본다", () => {
    expect(isFilingRequest("오늘 조퇴 기안을 써주세요")).toBe(true);
    expect(isFilingRequest("결석 신청서 작성해 줘")).toBe(true);
    expect(isFilingRequest("조퇴 신청서 양식을 새로 만들어 줘")).toBe(false);
    expect(isFilingRequest("시간표 양식을 만들어줘")).toBe(false);
    // 낼 양식의 글은 응답 초안이다. 응답 화면이 아니면 문맥 단계가 바로가기로 잇게 한다(#829 #830).
    expect(matchDispatchIntent("오늘 조퇴 기안을 써주세요")).toBe("form-response-draft");
  });

  it("모델이 form-draft를 골라도 새 양식 초안을 만들지 않는다", async () => {
    const dispatch = jest.fn();
    const ctx = { message: "오늘 조퇴 기안을 써주세요", skillGate: { dispatch }, academyId: "a" };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: "조퇴 기안" });
    expect(out.summary).toBe(FILING_GUIDE);
    expect(out.draft).toBeUndefined();
    expect(out.confirmation).toBeUndefined();
  });
});

describe("답을 받는 신청 양식(#756)", () => {
  it("이름·날짜를 묻는 신청 양식은 관리자 양식 스킬로 보내지 않는다", () => {
    const said = "[Muse 시험] 신청 양식을 만들어줘. 이름과 희망 날짜를 묻는 양식으로 해줘";
    expect(isResponseFormRequest(said)).toBe(true);
    expect(matchDispatchIntent(said)).toBeNull();
    expect(matchDispatchIntent("시간표 양식을 만들어줘")).toBe("form-draft");
    expect(isResponseFormRequest("수강 희망 조사용 시간표 양식 만들어 줘")).toBe(false);
  });

  it("모델이 form-draft를 골라도 보드 활동으로 돌려보낸다", async () => {
    const dispatch = jest.fn();
    const ctx = { message: "참가 신청 양식 만들어 줘. 이름이랑 연락처를 받는 걸로", skillGate: { dispatch }, academyId: "a" };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: "참가 신청 양식" });
    expect(out).toMatchObject({ summary: RESPONSE_FORM_IS_ACTIVITY, redo: true, redoWith: "create_activity" });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("양식 편집 화면에서 다듬는 것은 그대로 둔다", async () => {
    const ctx = {
      message: "신청 양식에 비고 칸 추가해 줘",
      skillGate: {},
      academyId: "a",
      pageContext: { pageType: "form-editor" },
    };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: "비고 칸 추가" }).catch(() => ({}));
    expect(out.summary).not.toBe(RESPONSE_FORM_IS_ACTIVITY);
  });
});
