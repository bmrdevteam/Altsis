/**
 * 평가 채점이 실제로 시작됐는가(#2615). 제출할 때 점수 자리(byField)를 미리 만들어 두므로,
 * 자리만 있다고 「초안」으로 세면 「미채점」이 늘 0이었다. 점수·루브릭 수준·코멘트가 하나라도 있어야 초안이다.
 */
export const assessmentHasGrades = (assessment: any): boolean =>
  Object.values(assessment?.byField || {}).some(
    (g: any) => g && (g.score != null || !!g.levelId || !!String(g.comment ?? "").trim() || Object.values(g.byRubric || {}).some((r: any) => r?.levelId || String(r?.comment ?? "").trim()))
  ) || !!String(assessment?.final?.comment ?? "").trim();
