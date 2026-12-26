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
