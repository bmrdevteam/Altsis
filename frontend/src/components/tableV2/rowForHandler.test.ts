import { flattenObject } from "functions/functions";
import { rowForHandler } from "./rowForHandler";

// 표가 줄을 펼치는 모양(Table.tsx flattenTableRow)
const flatten = (value: any, index = 0) => ({
  ...flattenObject(value),
  ...(value?._id != null ? { _id: value._id } : {}),
  tableRowIndex: index + 1,
});

const registration = {
  _id: "r1",
  userName: "사랑01",
  role: "student",
  grade: "1학년",
  parents: [
    { user: "p1", userId: "parenta", userName: "학부모가" },
    { user: "p2", userId: "parentb", userName: "학부모나" },
  ],
};
const form = {
  _id: "f1",
  title: "통지표",
  permissionView: { teacher: true, student: false, parent: true, exceptions: [{ userId: "x", isAllowed: true }] },
  issue: { view: "both", request: true, approvalLine: { steps: [{ order: 0, label: "담임", mode: "pick" }] } },
};

describe("줄 단추에 넘기는 줄", () => {
  test("펼친 줄에는 안쪽 배열·객체가 없다(고치려는 문제)", () => {
    const flat = flatten(registration) as any;
    expect(flat.parents).toBeUndefined();
    expect(flat["parents.0.user"]).toBe("p1");
  });

  test("학부모 연결 배열이 되살아난다", () => {
    const row = rowForHandler(flatten(registration));
    expect(row.parents).toEqual(registration.parents);
    expect(row.userName).toBe("사랑01");
    expect(row._id).toBe("r1");
    expect(row.tableRowIndex).toBe(1);
  });

  test("발급 설정·열람 권한 객체가 되살아난다", () => {
    const row = rowForHandler(flatten(form));
    expect(row.issue).toEqual(form.issue);
    expect(row.permissionView).toEqual(form.permissionView);
  });

  test("펼친 열쇠로 읽던 코드도 그대로 돈다", () => {
    const row = rowForHandler(flatten(form));
    expect(row["issue.view"]).toBe("both");
    expect(row["permissionView.teacher"]).toBe(true);
  });

  test("표에서 고친 칸의 값이 되살린 객체에도 반영된다", () => {
    const flat = { ...flatten(form), "issue.view": "issued" };
    expect(rowForHandler(flat).issue.view).toBe("issued");
  });

  test("안쪽 값이 없는 줄은 그대로다", () => {
    const flat = flatten({ _id: "r2", userName: "선생님01", role: "teacher", parents: [] });
    const row = rowForHandler(flat);
    expect(row.parents).toBeUndefined();
    expect(row).toMatchObject({ _id: "r2", userName: "선생님01", role: "teacher" });
  });
});
