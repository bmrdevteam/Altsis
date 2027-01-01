/** 학교를 관리하지 않는 사람이 받는 학교 정보(서버 services/schoolView.js)로도 AI를 여는 판정이 같다. */
import { canUseFormAiChat, resolveAiRolePermission } from "./formAiPermission";

const season = { aiSettings: { enabled: true, permission: { teacher: true, student: false } } } as any;
const roles = { teacher: false, student: false, exceptions: [] };

test("학교가 권한을 정하면 역할이 모두 꺼져 있어도 예전 학기 값을 보지 않는다", () => {
  expect(resolveAiRolePermission({ aiConfig: { permission: roles, skills: {}, setBySchool: true } }, season, "teacher", "u1")).toBe(false);
  expect(resolveAiRolePermission({ aiConfig: { permission: roles, skills: {}, setBySchool: false } }, season, "teacher", "u1")).toBe(true);
});

test("내 예외는 그대로 따른다", () => {
  const exceptions = [{ user: "u1", userId: "one", userName: "하나", isAllowed: false }];
  const school = { aiConfig: { permission: { ...roles, teacher: true, exceptions }, skills: {}, setBySchool: true } };
  expect(resolveAiRolePermission(school, season, "teacher", "u1")).toBe(false);
  expect(canUseFormAiChat(school, "student", "u1")).toBe(false);
});
