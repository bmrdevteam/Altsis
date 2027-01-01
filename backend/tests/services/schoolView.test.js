/** 학교 정보: 관리하는 사람은 그대로, 나머지는 화면이 쓰는 만큼만 받는다. */
import { schoolForViewer } from "../../src/services/schoolView.js";
import { isAiRoleAllowed } from "../../src/services/aiPermission.js";

const school = {
  _id: "64b0000000000000000000a1",
  schoolName: "시험학교",
  formArchive: [{ label: "출결", fields: [] }],
  deletedFormArchive: [{ label: "예전 기록", fields: [{ label: "메모" }], deletedAt: "2026-12-01" }],
  aiConfig: {
    permission: {
      teacher: true,
      student: false,
      formChat: false,
      exceptions: [
        { user: "u1", userId: "one", userName: "하나", isAllowed: false },
        { user: "u2", userId: "two", userName: "둘", isAllowed: true },
      ],
    },
    skills: { chat: { instructions: "지침", libraryItemIds: ["l1"] } },
    retention: { alter: { months: 6 } },
  },
};
const person = (extra = {}) => ({ _id: "u1", userId: "one", auth: "member", schools: [{ school: school._id, schoolAuth: "member" }], ...extra });

test("관리하는 사람은 그대로 받는다", () => {
  for (const user of [person({ auth: "admin" }), person({ auth: "owner", schools: [] }), person({ schools: [{ school: school._id, schoolAuth: "manager" }] })]) {
    expect(schoolForViewer(user, school)).toBe(school);
  }
});

test("그 밖에는 역할 권한과 내 예외, 휴지통의 이름만 받는다", () => {
  const seen = schoolForViewer(person(), school);
  expect(seen.aiConfig).toEqual({
    permission: { teacher: true, student: false, formChat: false, exceptions: [school.aiConfig.permission.exceptions[0]] },
    skills: {},
    setBySchool: true,
  });
  expect(seen.deletedFormArchive).toEqual([{ label: "예전 기록" }]);
  expect(seen.formArchive).toBe(school.formArchive);
});

test("다른 학교의 관리자도 구성원과 같이 받는다", () => {
  const other = person({ _id: "u9", userId: "nine", schools: [{ school: "64b0000000000000000000b2", schoolAuth: "manager" }] });
  expect(schoolForViewer(other, school).aiConfig.permission.exceptions).toEqual([]);
});

test("내 예외가 없어도 학교가 권한을 정하는지는 서버의 판정과 같다", () => {
  const onlyOthers = { ...school, aiConfig: { permission: { teacher: false, student: false, exceptions: [{ user: "u2", isAllowed: true }] }, skills: {} } };
  const season = { aiSettings: { permission: { teacher: true } } };
  expect(schoolForViewer(person(), onlyOthers).aiConfig.setBySchool).toBe(true);
  expect(isAiRoleAllowed(onlyOthers, season, "teacher", person())).toBe(false);
  expect(schoolForViewer(person(), { ...school, aiConfig: { permission: {}, skills: {} } }).aiConfig.setBySchool).toBe(false);
});

test("설정이 없는 학교도 읽힌다", () => {
  expect(schoolForViewer(person(), { _id: school._id })).toEqual({ _id: school._id, deletedFormArchive: [] });
});
