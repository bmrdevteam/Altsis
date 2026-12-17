/**
 * 대상 없는 평균 질문(2026-12-17 측정: 「학생 평균 점수 알려 줘」에 「현재 학기 전체 평가의 학생 평균 점수는 2.06점」).
 * 한 행 결과는 여러 수업·평가 항목을 섞은 숫자일 수 있어 답으로 내지 말고 되묻게 한다.
 */
import { buildResultText } from "../../../../services/alterSearchRun.js";

const base = { scopeLabel: "현재 학기", question: "학생 평균 점수 알려 줘" };

describe("대상 없는 평균 질문의 검색 결과 글", () => {
  it("한 행이면 그 숫자를 답으로 내지 말라고 한다", () => {
    const text = buildResultText({ ...base, columns: ["avg_score"], rows: [{ avg_score: 2.06 }], rowCount: 1 });
    expect(text).toContain("답으로 내지 말고");
  });

  it("여러 행이면 기준과 건수를 밝히고 되묻게 한다", () => {
    const rows = [{ course: "국어", avg_score: 80 }, { course: "과학", avg_score: 70 }];
    const text = buildResultText({ ...base, columns: ["course", "avg_score"], rows, rowCount: 2 });
    expect(text).toContain("몇 건을 셌는지");
    expect(text).not.toContain("답으로 내지 말고");
  });
});
