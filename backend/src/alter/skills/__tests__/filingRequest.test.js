import useSkill, { FILING_GUIDE, RESPONSE_FORM_IS_ACTIVITY } from "../../tools/defs/useSkill.tool.js";
import { isFilingRequest, isResponseFormRequest, matchDispatchIntent } from "../../routing/rules/intent.js";

describe("신청서·기안 작성 요청", () => {
  it("이미 있는 양식에 낼 글을 쓰는 요청을 알아본다", () => {
    expect(isFilingRequest("오늘 조퇴 기안을 써주세요")).toBe(true);
    // 2026-12-21 선생님 시험: 「만들어줘」가 동사 목록에 없어 일반 문서 초안으로 갔다.
    expect(isFilingRequest("병원비 기안문 만들어줘")).toBe(true);
    expect(matchDispatchIntent("병원비 기안문 만들어줘")).toBe("form-response-draft");
    expect(matchDispatchIntent("조퇴 사유서 준비해 줘")).toBe("form-response-draft");
    expect(isFilingRequest("기안 양식 만들어줘")).toBe(false);
    expect(isFilingRequest("결재 연습 활동 만들어 줘")).toBe(false);
    expect(matchDispatchIntent("결재 대기 보여줘")).not.toBe("form-response-draft");
    expect(isFilingRequest("결석 신청서 작성해 줘")).toBe(true);
    expect(isFilingRequest("조퇴 신청서 양식을 새로 만들어 줘")).toBe(false);
    expect(isFilingRequest("시간표 양식을 만들어줘")).toBe(false);
    // 칸과 글자 수를 말로 준 공모 신청서는 학교 양식에 내는 글이 아니다(2027-01-01). 체험학습처럼 학교에 내는 일이면 그대로다.
    expect(isFilingRequest("구청 텃밭 공모 신청서 써 줘. 칸은 신청 사유(공백 포함 500자 이내), 예산표")).toBe(false);
    expect(isFilingRequest("체험학습 신청서 써 줘. 칸은 사유(공백 포함 200자 이내)")).toBe(true);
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
    // 「질문은 N개」처럼 문항을 말하는 새 양식도 답을 받는 양식이다(#1194 41R: 양식 목록 화면에서 시간표 초안이 나옴).
    expect(isResponseFormRequest("새 양식 '점검 양식'을 만들어 줘. 질문은 2개야: 단답형 필수, 선택형 옵션은 좋음·보통")).toBe(true);
  });

  it("모델이 form-draft를 골라도 보드 활동으로 돌려보낸다", async () => {
    const dispatch = jest.fn();
    const ctx = { message: "참가 신청 양식 만들어 줘. 이름이랑 연락처를 받는 걸로", skillGate: { dispatch }, academyId: "a" };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: "참가 신청 양식" });
    expect(out).toMatchObject({ summary: RESPONSE_FORM_IS_ACTIVITY, redo: true, redoWith: "create_activity" });
    expect(dispatch).not.toHaveBeenCalled();
  });

  const openForm = (title) => ({
    pageType: "form-editor",
    chatSnapshot: { summary: `관리자 양식 — ${title}`, items: [{ title, fields: { 유형: "시간표" } }] },
  });

  it("열린 관리자 양식을 다듬는 것은 그대로 둔다", async () => {
    const ctx = {
      message: "신청 양식에 비고 칸 추가해 줘",
      skillGate: {},
      academyId: "a",
      pageContext: openForm("참가 신청 양식"),
    };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: "비고 칸 추가" }).catch(() => ({}));
    expect(out.summary).not.toBe(RESPONSE_FORM_IS_ACTIVITY);
  });

  it("양식 목록 화면에서 답을 받는 새 양식은 보드 활동으로 돌린다(#1194)", async () => {
    const dispatch = jest.fn();
    const message = "'[Muse 시험] 밤 점검 신청 양식'이라는 양식을 새로 만들어줘. 질문은 3개야: 1) 이름(짧은 글), 2) 희망 시간대(선택지 오전/오후)";
    const ctx = { message, skillGate: { dispatch }, academyId: "a", pageContext: { pageType: "form-editor", chatSnapshot: { summary: "관리자 양식 목록(…)", items: [] } } };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: message });
    expect(out).toMatchObject({ summary: RESPONSE_FORM_IS_ACTIVITY, redoWith: "create_activity" });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("열린 관리자 양식에 응답을 내라는 말은 양식 초안을 만들지 않고 응답을 받지 않는 양식이라고 한다(#1195)", async () => {
    const dispatch = jest.fn();
    const message = "지금 연 '[Muse 시험] 신청 양식 2' 양식에 응답을 제출해줘. 이름은 '[Muse 시험] 뮤즈', 희망 시간대는 오후로 해줘.";
    expect(isFilingRequest(message)).toBe(true);
    const ctx = { message, skillGate: { dispatch }, academyId: "a", pageContext: openForm("[Muse 시험] 신청 양식 2") };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: message });
    expect(out.summary).toContain("「[Muse 시험] 신청 양식 2」는 관리자 양식(시간표 틀)입니다");
    expect(out.summary).toContain("응답을 받거나 제출할 수 없고");
    expect(dispatch).not.toHaveBeenCalled();
    // 응답 제출 현황을 묻는 말은 응답 초안 규칙으로 넘기지 않는다.
    expect(matchDispatchIntent("응답 제출 현황 알려줘")).not.toBe("form-response-draft");
  });
});
