/** 보드를 만들 권한은 화면이 보고 있는 학기의 활성 등록으로 본다. 그 학기에 등록이 없으면 다른 학기의 역할을 빌려 오지 않는다. */
const mockRegistrations = [];
const mockMatch = (query) => mockRegistrations.filter((row) => Object.entries(query).every(([key, value]) => row[key] === value));
jest.mock("../../src/models/Registration.js", () => ({
  Registration: () => ({
    findOne: async (query) => mockMatch(query)[0] || null,
    find: (query) => ({ select: () => ({ lean: async () => mockMatch(query) }) }),
  }),
}));
jest.mock("../../src/services/academyTimeZone.js", () => ({
  ...jest.requireActual("../../src/services/academyTimeZone.js"),
  loadSchoolTimeZone: async () => "Asia/Seoul",
}));

import mongoose from "mongoose";
import { boardCreationAccess } from "../../src/services/boardTransfer.js";

const [asTeacher, asStudent, left, elsewhere, unknown] = [1, 2, 3, 4, 5].map((n) => String(n).repeat(24));
const user = { _id: "u1", auth: "member" };
const school = { _id: "s1", schoolId: "school1", boardCreationPermission: { teacher: true, student: false } };
const registration = (season, role, over = {}) => ({ user: "u1", schoolId: "school1", season, role, isActivated: true, ...over });
const allowed = async (season) => (await boardCreationAccess("academy", user, school, season)).allowed;

beforeEach(() => {
  mockRegistrations.splice(
    0,
    Infinity,
    registration(asTeacher, "teacher", { period: { start: "2020-03-01", end: "2020-08-31" } }),
    registration(asStudent, "student", { period: { start: "2020-09-01", end: "2099-12-31" } }),
    registration(left, "teacher", { isActivated: false }),
    registration(elsewhere, "teacher", { schoolId: "school2" })
  );
});

test("학기마다 역할이 다르면 보고 있는 학기의 역할을 따른다", async () => {
  expect(await allowed(asTeacher)).toBe(true);
  expect(await allowed(asStudent)).toBe(false);
});

test("그 학기에 교사로 등록되어 있지 않으면 만들 수 없다", async () => {
  for (const season of [left, elsewhere, unknown]) expect(await allowed(season)).toBe(false);
});

test("학부모는 만들 수 없다: 저장된 문서의 parent 함수를 허락으로 읽지 않는다", async () => {
  mockRegistrations.splice(0, Infinity, registration(asTeacher, "parent"));
  const Stored = mongoose.model("QaBoardCreation", new mongoose.Schema({ boardCreationPermission: { type: { teacher: Boolean, student: Boolean } } }));
  const { boardCreationPermission } = new Stored({ boardCreationPermission: { teacher: true, student: true } });
  expect(typeof boardCreationPermission.parent).toBe("function");
  expect((await boardCreationAccess("academy", user, { ...school, boardCreationPermission }, asTeacher)).allowed).toBe(false);
});

test("학기 id가 아닌 값은 거절하고, 학기가 없으면 지금 학기의 역할로 본다", async () => {
  for (const season of [{ $ne: null }, ["x"], "아무 글"]) expect(await allowed(season)).toBe(false);
  expect(await allowed(undefined)).toBe(false); // 지금 학기는 학생
});
