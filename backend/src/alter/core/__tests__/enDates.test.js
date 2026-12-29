import { anchorEnglishRelativeDates } from "../enDates.js";

// 2026-12-09(수) 오전 10시, 한국 시간
const now = new Date("2026-12-09T01:00:00Z");

describe("영어 문서의 상대 날짜(2026-12-11 9차: 영어 조기 하교 공지가 'this Friday'만 적음)", () => {
  test("this Friday·Monday next week에 날짜를 붙인다", () => {
    const { text, added } = anchorEnglishRelativeDates(
      "School will close early at 1:00 p.m. this Friday due to teacher training. Classes resume Monday next week.",
      { now, dayWords: true }
    );
    expect(text).toBe(
      "School will close early at 1:00 p.m. this Friday (December 11) due to teacher training. Classes resume Monday next week (December 14)."
    );
    expect(added).toBe(2);
  });

  test("이미 날짜가 있거나 뜻이 흔들리는 말은 두고, 같은 말은 처음 한 번만 붙인다", () => {
    const src = "See you this Friday, December 11. Next Friday we rest. This Friday is short.";
    expect(anchorEnglishRelativeDates(src, { now, dayWords: true }).text).toBe(src);
    expect(anchorEnglishRelativeDates("this Monday", { now }).text).toBe("this Monday");
    expect(anchorEnglishRelativeDates("this Friday and this Friday", { now }).text).toBe("this Friday (December 11) and this Friday");
  });

  test("dayWords면 today·tomorrow에도 붙이고, 한국어 글은 그대로 둔다", () => {
    expect(anchorEnglishRelativeDates("Please bring it tomorrow.", { now, dayWords: true }).text).toBe(
      "Please bring it tomorrow (Thursday, December 10)."
    );
    expect(anchorEnglishRelativeDates("Please bring it tomorrow.", { now }).text).toBe("Please bring it tomorrow.");
    expect(anchorEnglishRelativeDates("이번 주 금요일", { now, dayWords: true }).text).toBe("이번 주 금요일");
  });
});
