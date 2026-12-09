import { skillRoleOf } from "../skill/run.js";

describe("스킬 역할 판정", () => {
  it("학교 관리자와 소유자는 채팅 입구처럼 교사로 본다", () => {
    expect(skillRoleOf({ registration: { role: "teacher" } })).toBe("teacher");
    expect(skillRoleOf({ registration: { role: "staff" }, isSchoolManager: true })).toBe("teacher");
    expect(skillRoleOf({ registration: { role: "staff" }, user: { auth: "owner" } })).toBe("teacher");
  });

  it("학생은 학생으로 남아 스킬 이름을 적어도 거절된다", () => {
    expect(skillRoleOf({ registration: { role: "student" } })).toBe("student");
  });
});
