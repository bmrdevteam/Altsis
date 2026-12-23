import { answerAfterRemove, answerAfterRename, quizAnswerMissing, toggleCorrectOption } from "./quizAnswerKey";

test("보기를 고치면 정답도 따라간다(#2621)", () => {
  expect(answerAfterRename("서울", "서울", "서울특별시")).toBe("서울특별시");
  expect(answerAfterRename(["서울", "부산"], "서울", "서울특별시")).toEqual(["서울특별시", "부산"]);
  expect(answerAfterRemove("서울", "서울")).toBeUndefined();
  expect(answerAfterRemove(["서울"], "서울")).toBeUndefined();
});

test("다중선택 정답 고르기와 빠진 정답", () => {
  expect(toggleCorrectOption(undefined, "가")).toEqual(["가"]);
  expect(toggleCorrectOption(["가"], "가")).toBeUndefined();
  expect(quizAnswerMissing([{ label: "도시", type: "radio", points: 5 } as any, { label: "수", type: "number", points: 5, correctAnswer: 0 } as any])).toEqual(["도시"]);
});
