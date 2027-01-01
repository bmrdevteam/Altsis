import { countFormQuestions } from "./formQuestions";

test("안내 글은 문항으로 세지 않는다", () => {
  expect(countFormQuestions([{ type: "content" }, { type: "textarea" }, { type: "radio" }])).toBe(2);
  expect(countFormQuestions([{ type: "content" }])).toBe(0);
  expect(countFormQuestions(undefined)).toBe(0);
});
