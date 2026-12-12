import { dueFacts, titleWordsMatch, titlesMatch } from "../submissionStatus.js";

describe("제출 현황의 마감 사실(2026-12-12 하루 평가: 마감을 몰라 되물음)", () => {
  test("미제출이 있고 마감이 있는 양식만 마감을 사실로 낸다", () => {
    expect(
      dueFacts([
        { form: "생태계 관찰 보고서", missingCount: 3, dueDay: "12월 16일(수)" },
        { form: "다 낸 과제", missingCount: 0, dueDay: "12월 17일(목)" },
        { form: "마감 없는 설문", missingCount: 2 },
      ])
    ).toEqual(["「생태계 관찰 보고서」 마감: 12월 16일(수)"]);
    expect(dueFacts([])).toEqual([]);
  });
});

describe("양식 이름 낱말 맞추기", () => {
  test("띄어 쓴 낱말이 모두 제목에 있으면 맞는다", () => {
    expect(titlesMatch("학교 주변 생태계 관찰 보고서", "생태계 보고서")).toBe(false);
    expect(titleWordsMatch("학교 주변 생태계 관찰 보고서", "생태계 보고서")).toBe(true);
    expect(titleWordsMatch("학교 주변 생태계 관찰 보고서", "생태계 보고서를")).toBe(true);
    expect(titleWordsMatch("학교 주변 생태계 관찰 보고서", "생태계 설문")).toBe(false);
    // 한 낱말은 titlesMatch가 이미 본다.
    expect(titleWordsMatch("학교 주변 생태계 관찰 보고서", "생태계")).toBe(false);
  });
});
