import { gradeQuizRow, manualScoresAfterEdit, quizAnswerKeyed } from "../../src/services/quizGrade.js";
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
    expect(result).toMatchObject({ score: 5, total: 5, pending: 0, fieldResults: { r: true } });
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
  test("조건에 맞지 않아 보이지 않은 문항은 채점하지 않는다", () => {
    const onlyIf = (value) => ({ displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: "a", operator: "equals", value }] } });
    const form = { fields: [f("a", "radio", "예"), f("b", "radio", "나", onlyIf("아니요")), f("c", "checkbox", false, onlyIf("아니요"))] };
    expect(gradeQuizRow(form, { a: "예", b: null, c: null })).toMatchObject({ score: 5, total: 5, fieldResults: { a: true } });
    expect(gradeQuizRow(form, { a: "아니요", b: "나" })).toMatchObject({ score: 10, total: 15, fieldResults: { a: false, b: true, c: true } });
  });
  test("날짜 조건은 낸 순간으로 본다", () => {
    const form = { fields: [f("d", "radio", "가", { displayCondition: { enabled: true, conditions: [{ fieldId: "_system_date", operator: "equals", value: "2026-12-28" }] } })] };
    expect(gradeQuizRow(form, { d: null }, { now: new Date("2026-12-28T03:00:00Z"), timeZone: "Asia/Seoul" }).total).toBe(5);
    expect(gradeQuizRow(form, { d: null }, { now: new Date("2026-12-29T03:00:00Z"), timeZone: "Asia/Seoul" }).total).toBe(0);
  });
});

describe("주관식 채점", () => {
  const word = f("w", "text", ["광합성", "광합성 작용"]);
  const essay = f("e", "textarea", undefined, { points: 20 });
  test("적어 둔 정답 가운데 하나와 같으면 맞고, 띄어쓰기와 대소문자는 보지 않는다", () => {
    for (const answer of ["광합성", " 광합성작용 ", "광합성".normalize("NFD")]) expect(gradeQuizRow({ fields: [word] }, { w: answer }).score).toBe(5);
    expect(gradeQuizRow({ fields: [f("w", "text", ["DNA"])] }, { w: "dna" }).score).toBe(5);
    expect(gradeQuizRow({ fields: [word] }, { w: "호흡" })).toMatchObject({ score: 0, total: 5, pending: 0, fieldResults: { w: false } });
  });
  test("정답이 없으면 교사가 채점할 때까지 기다리고, 총점에는 넣는다", () => {
    const form = { fields: [word, essay] };
    expect(gradeQuizRow(form, { w: "광합성", e: "빛 쪽으로" })).toMatchObject({ score: 5, total: 25, pending: 1, fieldScores: { w: 5 } });
    expect(gradeQuizRow(form, { w: "광합성", e: "빛 쪽으로", _quiz_manual: { e: 15 } })).toMatchObject({ score: 20, total: 25, pending: 0, fieldScores: { w: 5, e: 15 } });
    expect(gradeQuizRow(form, { w: "광합성", e: "  " })).toMatchObject({ score: 5, pending: 0, fieldScores: { e: 0 } });
  });
  test("배점을 줄이면 준 점수도 배점 안으로 줄인다", () => {
    expect(gradeQuizRow({ fields: [{ ...essay, points: 10 }] }, { e: "글", _quiz_manual: { e: 15 } }).score).toBe(10);
  });
  test("배점이 없는 주관식은 채점하지 않는다", () => {
    expect(gradeQuizRow({ fields: [f("t", "text", undefined, { points: 0 })] }, { t: "글" })).toMatchObject({ total: 0, pending: 0 });
  });
  test("고친 답의 점수만 지운다", () => {
    expect(manualScoresAfterEdit({ a: "가", b: "나", _quiz_manual: { a: 3, b: 4 } }, { a: "가", b: "다" })).toEqual({ a: 3 });
    expect(manualScoresAfterEdit({ f: [{ key: "1" }], _quiz_manual: { f: 3 } }, { f: [{ key: "2" }] })).toEqual({});
  });
  test("파일이나 문서로 내는 문항도 교사가 채점한다", () => {
    const form = { fields: [f("p", "file", undefined, { points: 10 }), f("d", "date", undefined)] };
    expect(gradeQuizRow(form, { p: [{ key: "a" }], d: "2026-12-28" })).toMatchObject({ score: 0, total: 10, pending: 1 });
    expect(gradeQuizRow(form, { p: [], d: "" })).toMatchObject({ total: 10, pending: 0 });
  });
});
