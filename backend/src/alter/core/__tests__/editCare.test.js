import { askedLines, linesNote, receiverNote, settledNote } from "../editCare.js";

test("정한 줄·문장 수를 읽는다", () => {
  expect(askedLines("논의 내용은 세 줄로 줄여 줘")).toEqual({ size: 3, unit: "줄", each: false });
  expect(askedLines("사유를 딱 3문장으로 줄여 줘")).toEqual({ size: 3, unit: "문장", each: false });
  expect(askedLines("돌려줄 말 두 문장씩 써 줘")).toEqual({ size: 2, unit: "문장", each: true });
  for (const text of ["안내문 써 줘", "해설은 줄로 나눠 줘", "표로 바꿔 줘"]) expect(askedLines(text)).toBeNull();
  expect(linesNote("세 줄로 줄여 줘")).toContain("정확히 3줄");
  expect(linesNote("표로 바꿔 줘")).toBe("");
});

test("확인 열이 있던 표와 받는 곳이 둘인 메모에만 붙는다", () => {
  expect(settledNote(["이름", "합계", "확인"])).toContain("옛 값");
  expect(settledNote(["이름", "합계"])).toBe("");
  expect(receiverNote("받는 곳 푸른내보건소, 끝에 '센터장 귀하'")).toContain("두 이름");
  expect(receiverNote("푸른내보건소장 귀하로 써 줘")).toBe("");
});
