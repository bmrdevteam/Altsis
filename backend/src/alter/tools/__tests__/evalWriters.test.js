import { studentEvalLabels, teacherEvalLabels } from "../lib/courseEvaluations.js";

describe("평가 항목을 누가 쓰는가", () => {
  const form = [
    { label: "성취도", auth: { view: { teacher: true }, edit: { teacher: true } } },
    { label: "자기평가", auth: { view: { teacher: true, student: true }, edit: { student: true } } },
    { label: "동료평가", authOption: "editByStudent", auth: { view: { teacher: true } } },
    { label: "함께쓰기", auth: { view: { teacher: true }, edit: { teacher: true, student: true } } },
    { label: "비공개메모", auth: { view: { teacher: false }, edit: { teacher: false } } },
  ];

  test("학생만 쓰는 항목을 골라낸다(교사가 함께 쓰는 항목은 교사 몫)", () => {
    expect([...studentEvalLabels(form)]).toEqual(["자기평가", "동료평가"]);
    expect(teacherEvalLabels(form)).toEqual(["성취도", "자기평가", "동료평가", "함께쓰기"]);
    expect(studentEvalLabels(null).size).toBe(0);
  });
});
