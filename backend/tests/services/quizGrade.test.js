import { gradeQuizRow, quizAnswerKeyed } from "../../src/services/quizGrade.js";
import { quizKeySignature } from "../../src/services/quizRegrade.js";

const id = (s) => ({ toString: () => s });
const f = (key, type, correctAnswer, extra = {}) => ({ _id: id(key), type, label: key, permission: "respondent", points: 5, correctAnswer, ...extra });

describe("퀴즈 채점 (#2621)", () => {
  test("비운 답은 정답 0이어도 오답", () => {
    expect(gradeQuizRow({ fields: [f("n", "number", 0)] }, { n: "" }).fieldResults.n).toBe(false);
    expect(gradeQuizRow({ fields: [f("n", "number", 0)] }, { n: 0 }).fieldResults.n).toBe(true);
  });
  test("정답이 빈 드롭다운은 채점하지 않고 총점에도 넣지 않는다", () => {
    const result = gradeQuizRow({ fields: [f("s", "select", ""), f("r", "radio", "서울")] }, { s: "", r: "서울" });
    expect(result).toEqual({ score: 5, total: 5, fieldResults: { r: true } });
    expect(quizAnswerKeyed(f("s", "select", ""))).toBe(false);
  });
  test("체크박스는 체크 여부가 답, 다중선택은 묶음 비교", () => {
    const form = { fields: [f("c", "checkbox", true), f("m", "multiSelect", ["가", "나"])] };
    expect(gradeQuizRow(form, { c: true, m: ["나", "가"] }).score).toBe(10);
    expect(gradeQuizRow(form, { m: [] }).score).toBe(0);
  });
  test("정답을 고치면 표시가 바뀐다", () => {
    const before = { settings: { quizMode: true }, fields: [f("r", "radio", "서울")] };
    const after = { settings: { quizMode: true }, fields: [f("r", "radio", "서울특별시")] };
    expect(quizKeySignature(before)).not.toBe(quizKeySignature(after));
  });
});
