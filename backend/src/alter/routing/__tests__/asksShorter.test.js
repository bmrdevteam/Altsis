import { asksShorter } from "../rules/intoDoc.js";

test("줄여 달라는 말", () => {
  for (const said of ["이 기안을 1장으로 줄여 줘", "더 짧게 표로 정리해 줘", "짧게 줄여 줘", "전체를 줄여 줘", "전체 500자로 줄여 줘"]) expect(asksShorter(said)).toBe(true);
  for (const said of ["문장은 더 짧게 써 줘", "가열판을 4대로 줄이고 다시 써 줘", "전체 40분으로 줄여서 단계별 시간을 다시 조정해 줘"]) expect(asksShorter(said)).toBe(false);
});
