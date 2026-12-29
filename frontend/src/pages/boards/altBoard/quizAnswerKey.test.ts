import { answerKeyText, answerAfterRemove, answerAfterRename, quizAnswerMissing, quizHandGraded, toggleCorrectOption, withAcceptedAnswer } from "./quizAnswerKey";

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
test("체크박스 정답은 참·거짓이 아니라 화면 낱말로 보인다", () => {
  const words = { checked: "체크함", unchecked: "체크 안 함" };
  expect(answerKeyText(true, words)).toBe("체크함");
  expect(answerKeyText(false, words)).toBe("체크 안 함");
  expect(answerKeyText(["가", "나"], words)).toBe("가, 나");
  expect(answerKeyText(0, words)).toBe("0");
});

test("주관식: 정답으로 채점하기로 하고 적지 않은 문항만 짚는다", () => {
  const text = (correctAnswer: unknown) => ({ label: "까닭", type: "text", points: 5, correctAnswer }) as any;
  expect(quizAnswerMissing([text([])])).toEqual(["까닭"]);
  expect(quizAnswerMissing([text(undefined), text(["광합성"])])).toEqual([]);
  expect([text(undefined), text(["광합성"])].map(quizHandGraded)).toEqual([true, false]);
  expect(quizHandGraded({ type: "file", points: 5 } as any)).toBe(true);
});

test("맞는 답은 띄어쓰기만 다르면 더하지 않는다", () => {
  expect(withAcceptedAnswer(["광합성 작용"], " 광합성작용 ")).toEqual(["광합성 작용"]);
  expect(withAcceptedAnswer(["광합성 작용"], "광합성")).toEqual(["광합성 작용", "광합성"]);
  expect(withAcceptedAnswer([], "  ")).toEqual([]);
});
