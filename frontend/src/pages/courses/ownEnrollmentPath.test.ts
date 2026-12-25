import { ownEnrollmentPath } from "./ownEnrollmentPath";

const rows = [
  { _id: "e1", student: "u1" },
  { _id: "e2", student: "u2" },
];

describe("수업 화면을 연 수강생을 수강 화면으로(#2734)", () => {
  test("내 수강이 있으면 그 수강 화면으로, 보던 탭도 이어서", () => {
    expect(ownEnrollmentPath(rows, "u2", "#chat")).toBe("/courses/enrolled/e2#chat");
    expect(ownEnrollmentPath(rows, "u1")).toBe("/courses/enrolled/e1");
  });
  test("수강생이 아니거나 누구인지 모르면 그대로", () => {
    expect(ownEnrollmentPath(rows, "u3")).toBeNull();
    expect(ownEnrollmentPath([{ _id: "e3" }], undefined)).toBeNull();
  });
});
