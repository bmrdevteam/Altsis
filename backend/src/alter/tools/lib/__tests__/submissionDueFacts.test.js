import { draftOnly, dueFacts, targetFacts, titlesMatch } from "../submissionStatus.js";
import { mustSayLines } from "../../../core/counts.js";

describe("제출 현황의 마감 사실(2026-12-12 하루 평가: 마감을 몰라 되물음)", () => {
  test("미제출이 있고 마감이 있는 양식만 마감을 사실로 낸다", () => {
    expect(
      mustSayLines(dueFacts([
        { form: "생태계 관찰 보고서", missingCount: 3, dueDay: "12월 16일(수)" },
        { form: "다 낸 과제", missingCount: 0, dueDay: "12월 17일(목)" },
        { form: "마감 없는 설문", missingCount: 2 },
      ]))
    ).toEqual(["「생태계 관찰 보고서」 마감: 12월 16일(수)"]);
    expect(dueFacts([])).toEqual([]);
  });
});

describe("양식 이름 낱말 맞추기", () => {
  test("줄여 부른 이름(띄어 쓴 낱말이 모두 제목에 있음)으로 늦은 제출 상담의 활동을 찾는다", () => {
    expect(titlesMatch("학교 주변 생태계 관찰 보고서", "생태계 보고서")).toBe(true);
    expect(titlesMatch("학교 주변 생태계 관찰 보고서", "생태계 설문")).toBe(false);
  });
});

describe("비공개 초안에만 맞는 이름(2026-12-12 햇살중: 안 낸 학생 알림에 '찾지 못했다')", () => {
  const pair = (title, isDraft) => ({ form: { _id: title, title, isDraft }, board: { _id: "b1", name: "2학년 과학" } });
  test("초안에만 맞으면 비공개라 대상이 없다고 알린다", () => {
    const out = draftOnly({ visible: [pair("광합성 단원 확인 퀴즈", true), pair("실험 보고서", false)] }, "광합성 퀴즈");
    expect(out.summary).toMatch(/^「광합성 단원 확인 퀴즈」\(2학년 과학\)은 비공개 초안/);
    expect(out.error).toBeUndefined();
  });
  test("초안에도 없으면 찾을 수 없음", () => {
    expect(draftOnly({ visible: [pair("실험 보고서", true)] }, "광합성 퀴즈").error).toBe("양식을 찾을 수 없습니다.");
  });
});

describe("응답 대상 밖의 사실(#1246 Muse 재검증)", () => {
  test("대상이 0명이면 미응답자가 없다고, 대상 밖에서 낸 사람은 이름으로 준다", () => {
    expect(targetFacts({ noTargets: true })).toContain("미응답자는 없습니다");
    expect(targetFacts({ noTargets: true, outsideCount: 1, outsideNames: ["관리자뮤즈"] })).toContain("관리자뮤즈");
    expect(targetFacts({ total: 3, outsideCount: 1, outsideNames: ["김선생"] })).toBe("응답 대상이 아닌 1명(작성자·관리자)이 직접 냈습니다: 김선생.");
    expect(targetFacts({ total: 3 })).toBe("");
  });
});
