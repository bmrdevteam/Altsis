import { asksTermDates, seasonPeriodNote } from "../lib/seasonFacts.js";

const season = { year: "2026", term: "2학기", period: { start: "2026-09-01", end: "2027-02-12" } };

describe("학기 날짜는 학기 설정 값으로(#801)", () => {
  test("학기 시작·종료를 물으면 기간을 요일과 함께 건넨다", () => {
    const note = seasonPeriodNote("이번 학기(2026 2학기) 시작일과 종료일을 알려 줘.", season);
    expect(note).toMatch(/^이번 학기 「2026 2학기」 기간\(학기 설정 값/);
    expect(note).toMatch(/시작 2026년 9월 1일\(화\), 끝 2027년 2월 12일\(금\)/);
    expect(note).toMatch(/검색하지 않아도 됩니다/);
  });

  test("다른 말이나 기간이 빈 학기는 아무것도 붙이지 않는다", () => {
    expect(seasonPeriodNote("2학년 과학 수업 정원 알려 줘", season)).toBe("");
    expect(seasonPeriodNote("학기 언제 끝나?", { year: "2026", period: { start: "", end: "" } })).toBe("");
    expect(asksTermDates("학기 언제 끝나?")).toBe(true);
    expect(asksTermDates("방학 며칠 남았어?")).toBe(true);
    expect(asksTermDates("이번 학기 내 수업 목록")).toBe(false);
  });
});
