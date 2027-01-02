import { TAltForm } from "types/altForm";
import { defaultOutputView } from "./defaultOutputView";

const form = (settings: object, field: object) =>
  ({ _id: "f1", settings, fields: [{ _id: "a", type: "textarea", permission: "respondent", ...field }] }) as unknown as TAltForm;

test.each([
  ["점수를 적는 평가", { assessmentMode: true }, { gradingMethod: "manual_score" }, true, "answers"],
  ["루브릭 평가", { assessmentMode: true }, { gradingMethod: "rubric" }, true, "answers"],
  ["손으로 채점하는 퀴즈", { quizMode: true }, { points: 5 }, true, "answers"],
  ["답이 정해진 퀴즈", { quizMode: true }, { type: "text", points: 5, correctAnswer: "물" }, true, "document"],
  ["채점할 문항이 없는 평가", { assessmentMode: true }, { gradingMethod: "none" }, true, "document"],
  ["평가를 끈 활동", {}, { gradingMethod: "manual_score" }, true, "document"],
  ["채점하지 않는 사람", { assessmentMode: true }, { gradingMethod: "manual_score" }, false, "document"],
])("%s", (_name, settings, field, canGrade, expected) => {
  expect(defaultOutputView(form(settings, field), canGrade)).toBe(expected);
});
