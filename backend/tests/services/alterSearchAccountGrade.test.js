import { withAccountGrade } from "../../src/services/alterSearchAccountGrade.js";

const rows = [
  { user_id: "u1", user_name: "관리자그록", role: "teacher" },
  { user_id: "u2", user_name: "선생님01", role: "teacher" },
  { user_id: "u3", user_name: "매니저", role: "teacher" },
  { user_id: "u9", user_name: "지운 계정", role: "teacher" },
];
// jest 설정이 resetMocks라 시험마다 새로 만든다.
const users = () =>
  jest.fn(async () => [
    { _id: "u1", auth: "admin" },
    { _id: "u2", auth: "member" },
    { _id: "u3", auth: "manager" },
  ]);

describe("학기 등록 행의 계정 등급(#967)", () => {
  test("관리자에게는 사용자 관리 화면의 등급과 같은 말로 붙인다", async () => {
    const loadUsers = users();
    const out = await withAccountGrade("acad", Promise.resolve(rows), { staff: true, loadUsers });
    expect(out.map((row) => [row.user_name, row.role, row.account_grade])).toEqual([
      ["관리자그록", "teacher", "관리자"],
      ["선생님01", "teacher", "멤버"],
      ["매니저", "teacher", "매니저"],
      ["지운 계정", "teacher", ""],
    ]);
    expect(loadUsers).toHaveBeenCalledWith("acad", ["u1", "u2", "u3", "u9"]);
  });

  test("관리자가 아니면 계정을 읽지 않고 빈 값으로 둔다", async () => {
    const loadUsers = users();
    const out = await withAccountGrade("acad", rows, { staff: false, loadUsers });
    expect(out.every((row) => row.account_grade === "")).toBe(true);
    expect(loadUsers).not.toHaveBeenCalled();
  });
});
