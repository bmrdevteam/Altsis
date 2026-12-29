import { choiceAnswerError } from "../../src/utils/formChoiceAnswer.js";

const fields = [{ _id: "q1", label: "의견", type: "radio", options: ["찬성", "반대"] }, { _id: "q2", label: "횟수", type: "number" }];

test("선택지에 없는 답과 숫자 아닌 값을 막고, 비움은 받는다(#2613)", () => {
  expect(choiceAnswerError(fields, { q1: "모르겠음" }).message).toContain("선택지에 없는");
  expect(choiceAnswerError(fields, { q1: "찬성", q2: "12" })).toBe("");
  expect(choiceAnswerError(fields, { q2: "열둘" }).message).toContain("숫자");
  expect(choiceAnswerError(fields, { q1: "" })).toBe("");
});
