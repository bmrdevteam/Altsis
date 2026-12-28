import { keepsWrittenItems } from "../../src/services/evaluationFormItems.js";
import { evaluationAuthOf } from "../../src/utils/evaluationForm.js";

const item = (label, extra = {}) => ({
  label,
  type: "input",
  options: [],
  combineBy: "term",
  authOption: "editByTeacher",
  auth: evaluationAuthOf("editByTeacher"),
  ...extra,
});
const current = [item("멘토평가"), item("점수", { type: "input-number" }), item("태도")];
const written = new Set(["멘토평가", "점수"]);

describe("keepsWrittenItems", () => {
  test("항목을 더하거나 순서를 바꿔도 쓴 항목이 그대로면 된다", () => {
    expect(keepsWrittenItems(current, [item("활동 자료", { type: "file" }), ...current], written)).toBe(true);
  });

  test("쓰지 않은 항목은 지우거나 고칠 수 있다", () => {
    expect(keepsWrittenItems(current, current.slice(0, 2), written)).toBe(true);
    expect(keepsWrittenItems(current, [...current.slice(0, 2), item("태도", { type: "file" })], written)).toBe(true);
  });

  test.each([
    ["지움", current.slice(1)],
    ["이름 바꿈", [item("담임평가"), ...current.slice(1)]],
    ["유형 바꿈", [item("멘토평가", { type: "file" }), ...current.slice(1)]],
    ["평가 단위 바꿈", [item("멘토평가", { combineBy: "year" }), ...current.slice(1)]],
    [
      "학생에게 공개",
      [
        item("멘토평가", {
          authOption: "editByTeacherAndStudentCanView",
          auth: evaluationAuthOf("editByTeacherAndStudentCanView"),
        }),
        ...current.slice(1),
      ],
    ],
    ["빈 양식", undefined],
  ])("쓴 항목은 못 바꾼다: %s", (_name, next) => {
    expect(keepsWrittenItems(current, next, written)).toBe(false);
  });

  test("auth만 몰래 바꿔도 막는다", () => {
    const opened = item("멘토평가", { auth: evaluationAuthOf("editByTeacherAndStudentCanView") });
    expect(keepsWrittenItems(current, [opened, ...current.slice(1)], written)).toBe(false);
  });

  test("기본값이 빠진 예전 항목은 같은 항목으로 본다", () => {
    expect(keepsWrittenItems([{ label: "멘토평가" }], [item("멘토평가")], written)).toBe(true);
  });

  test("쓴 값이 없으면 무엇이든 된다", () => {
    expect(keepsWrittenItems(current, [], new Set())).toBe(true);
  });
});
