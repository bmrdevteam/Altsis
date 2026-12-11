import { docSpec, isBriefRequest, requestLanguage } from "../docContracts.js";

describe("문서 사양", () => {
  test("요청 언어", () => {
    expect(requestLanguage("Write a short notice to parents")).toBe("en");
    expect(requestLanguage("공지 써 줘 notice")).toBe("ko");
    expect(requestLanguage("PDF")).toBe("ko");
  });

  test("짧은 꼴을 정한 요청", () => {
    expect(isBriefRequest("송년 인사 문자 한 줄만")).toBe(true);
    expect(isBriefRequest("3줄로 줄여 줘")).toBe(true);
    expect(isBriefRequest("Write a short notice")).toBe(true);
    expect(isBriefRequest("상담 주간 가정통신문 써 줘. 신청은 담임에게 문자로")).toBe(false);
  });

  test("수업 계획안·회의록은 서명하지 않고, 가정통신문은 서명한다", () => {
    const plan = docSpec({ title: "물질의 상태 변화 수업 계획안", request: "수업 계획안 써 줘", content: "목표 준비물 도입 전개 정리 평가", schoolName: "별빛학교" });
    expect(plan.contract.id).toBe("lesson-plan");
    expect(plan.signed).toBe(false);
    expect(plan.missing).toEqual([]);
    const letter = docSpec({ title: "가정통신문", request: "가정통신문", content: "12월 11일 안내", schoolName: "별빛학교" });
    expect(letter.signed).toBe(true);
    expect(letter.missing).toEqual(["발신 학교 이름(별빛학교)"]);
    expect(letter.ask).toEqual(["문의처"]);
  });

  test("신청을 말할 때만 신청 방법을 보고, 영어 문서는 영어 이름으로", () => {
    const notice = docSpec({ title: "Field trip notice", request: "Write a notice to parents about the field trip and how to sign up", content: "Dear parents, the trip is on Friday, December 18." });
    expect(notice.language).toBe("en");
    expect(notice.ask).toEqual(["what to do", "contact details"]);
    const plain = docSpec({ title: "조기 하교 안내문", request: "조기 하교 안내문 써 줘", content: "학부모님께 12월 11일 오후 1시 하교, 문의 교무실" });
    expect(plain.ask).toEqual([]);
    expect(plain.missing).toEqual([]);
  });
});
