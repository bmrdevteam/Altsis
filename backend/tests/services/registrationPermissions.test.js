/**
 * 등록의 수업 개설·수강신청·평가 권한: 다른 학기에서 복사하거나 역할을 바꿔도 그 학기의 설정에서 다시 정한다.
 */
import httpMocks from "node-mocks-http";
import { copyFromSeason, update } from "../../src/controllers/registrations.js";
import { registrationPermissions } from "../../src/services/registrations.js";

var mockState = {};

jest.mock("../../src/models/index.js", () => {
  const one = (name) => () => ({
    findById: async (id) => mockState[name].find((doc) => doc._id === id) || null,
    findOne: async (query) => mockState[name].find((doc) => doc.season === query.season) || null,
    find: async (query) => mockState[name].filter((doc) => doc.season === query.season),
    insertMany: async (docs) => docs,
  });
  return new Proxy(
    {
      __esModule: true,
      Season: one("Season"),
      Registration: one("Registration"),
    },
    { get: (target, key) => (key in target ? target[key] : () => ({})) }
  );
});
jest.mock("../../src/services/parentAccounts.js", () => ({ syncParentAccountFlags: async (academyId, ids) => mockState.synced?.push(...ids) }));
jest.mock("../../src/services/userActivation.js", () => ({
  listInactiveUserIds: async () => new Set(),
  annotateRegistrationsUserActive: async (academyId, rows) => rows,
}));

const allow = (teacher, student, exceptions = []) => ({ teacher, student, exceptions });
const season = {
  _id: "to",
  permissionSyllabusV2: allow(true, false),
  permissionEnrollmentV2: allow(false, true),
  permissionEvaluationV2: allow(true, false, [{ userId: "kim", isAllowed: false }]),
  getSubdocument: () => ({ season: "to" }),
};
const flags = (reg) => [reg.permissionSyllabusV2, reg.permissionEnrollmentV2, reg.permissionEvaluationV2];
const user = { academyId: "acad", auth: "admin" };

test("역할별 값과 사람별 예외를 따르고, 학부모는 받지 않는다", () => {
  expect(flags(registrationPermissions(season, "lee", "teacher"))).toEqual([true, false, true]);
  expect(flags(registrationPermissions(season, "kim", "teacher"))).toEqual([true, false, false]);
  expect(flags(registrationPermissions(season, "han", "student"))).toEqual([false, true, false]);
  expect(flags(registrationPermissions({ ...season, permissionEnrollmentV2: allow(false, true, [{ userId: "p", isAllowed: true }]) }, "p", "parent"))).toEqual([false, false, false]);
});

test("다른 학기의 등록을 복사하면 받는 학기의 권한이 붙고, 학부모 전용 표시도 맞춘다", async () => {
  mockState = { synced: [], Season: [{ _id: "from" }, season], Registration: [{ season: "from", user: "u1", userId: "lee", role: "teacher" }, { season: "from", user: "u2", userId: "han", role: "student" }] };
  const res = httpMocks.createResponse();
  await copyFromSeason({ user, body: { fromSeason: "from", toSeason: "to" } }, res);
  expect(res.statusCode).toBe(200);
  expect(res._getData().registerations.map(flags)).toEqual([[true, false, true], [false, true, false]]);
  expect(mockState.synced).toEqual(["u1", "u2"]);
});

test("교사를 학생으로 바꾸면 교사 권한이 남지 않고, 역할이 그대로면 권한도 그대로다", async () => {
  const reg = { _id: "r1", season: "to", user: "u1", userId: "lee", role: "teacher", permissionSyllabusV2: true, permissionEnrollmentV2: false, permissionEvaluationV2: true, save: async () => undefined };
  mockState = { Season: [season], Registration: [reg] };
  await update({ user, params: { _id: "r1" }, body: { role: "teacher" } }, httpMocks.createResponse());
  expect(flags(reg)).toEqual([true, false, true]);
  const res = httpMocks.createResponse();
  await update({ user, params: { _id: "r1" }, body: { role: "student" } }, res);
  expect(res.statusCode).toBe(200);
  expect(flags(reg)).toEqual([false, true, false]);
});
