import { writesFiling } from "../rules/intent.js";
import { writesOfficial } from "../rules/officialAsk.js";

describe("쓰기 요청인지는 그 낱말이 든 문장으로 본다", () => {
  it("뒤에 적어 준 내용의 「알려」·「명단」에 걸리지 않는다", () => {
    expect(writesOfficial("구청에 보낼 공문 써 줘. 악기 쓰는 법을 알려 줄 분도 부탁해.")).toBe(true);
    expect(writesFiling("체험 버스 임차 품의 써 줘. 참가 명단은 붙임으로.")).toBe(true);
    expect(writesFiling("이대로 품의 올리려는데 문서로 정리해 줘.\n합계 492,000원")).toBe(true);
  });
  it("묻거나 현황을 보는 말은 그대로 아니다", () => {
    expect(writesOfficial("공문 쓰는 방법 알려 줘")).toBe(false);
    expect(writesFiling("결재 제출 현황 알려 줘")).toBe(false);
    expect(writesFiling("올린 품의 목록 문서로 정리해 줘")).toBe(false);
  });
});

test("내보낼 글을 쓰라는 말은 낼 양식의 글이 아니다", () => {
  ["현장체험학습 가정통신문 써 줘. 4월 9일까지 신청서 제출", "결석계 내는 방법 안내문을 만들어 줘", "체험학습 홈페이지 만들어 줘", "조퇴 안내문 초안 작성해 줘"].forEach((said) =>
    expect(writesFiling(said)).toBe(false)
  );
  ["현장체험학습 신청서 써 줘", "이 안내문 보고 체험학습 신청서 써 줘", "가정통신문 발송 기안 써 줘", "안내문 써서 결재 올려 줘"].forEach((said) =>
    expect(writesFiling(said)).toBe(true)
  );
});

test("결재할 것을 보고 돌려보낼 말을 써 달라는 것은 양식에 낼 글이 아니다", () => {
  expect(writesFiling("결재할 것을 규정에 비춰 보고 돌려보낼 말 써 줘")).toBe(false);
  expect(writesFiling("대기 중인 결재 보고 돌려보낼 게 있으면 돌려보낼 말도 써 줘")).toBe(false);
});
