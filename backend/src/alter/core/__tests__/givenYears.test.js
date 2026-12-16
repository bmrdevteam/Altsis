import { restateGivenYears } from "../givenYears.js";

describe("사용자가 해 없이 준 날짜(기준선 8회차)", () => {
  const now = new Date("2026-12-16T03:00:00Z");

  test("초안이 다른 해로 적은 날짜만 고친다", () => {
    const out = restateGivenYears("졸업식은 2026년 1월 30일입니다.", "졸업식 1/30 안내문 써 줘", now);
    expect(out).toEqual({ text: "졸업식은 2027년 1월 30일입니다.", changed: 1 });
  });

  test("요청에 없는 날짜와 사용자가 해를 적은 날짜는 그대로 둔다", () => {
    expect(restateGivenYears("2026년 1월 30일", "안내문 써 줘", now).changed).toBe(0);
    expect(restateGivenYears("2026년 1월 30일", "2026년 1월 30일 일을 써 줘", now).changed).toBe(0);
  });
});
