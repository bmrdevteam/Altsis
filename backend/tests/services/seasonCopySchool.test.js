/**
 * 학기 복사(POST /seasons, copyFrom): 원본 학기는 요청한 학교의 것이어야 하고,
 * 새 학기의 학교는 원본이 아니라 요청의 학교로 정해진다(#2782).
 */
import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { create } from "../../src/controllers/seasons.js";

var mockState = {};

jest.mock("../../src/models/index.js", () => {
  const same = (a, b) => String(a) === String(b);
  const model = (name) => () => ({
    findById: async (id) => mockState[name].find((doc) => same(doc._id, id)) || null,
    findOne: async (query) =>
      mockState[name].find((doc) => Object.entries(query).every(([key, value]) => same(doc[key], value))) || null,
    find: async (query) => mockState[name].filter((doc) => same(doc.season, query.season)),
    create: async (doc) => {
      const saved = { ...doc, _id: "new-season", save: async () => undefined };
      mockState.created.push(saved);
      return saved;
    },
    insertMany: async (docs) => {
      mockState.inserted.push(...docs);
      return docs;
    },
  });
  return new Proxy(
    { __esModule: true, School: model("School"), Season: model("Season"), Registration: model("Registration") },
    { get: (target, key) => (key in target ? target[key] : () => ({})) }
  );
});
jest.mock("../../src/services/userActivation.js", () => ({
  listInactiveUserIds: async () => new Set(),
  annotateRegistrationsUserActive: async (academyId, rows) => rows,
}));
jest.mock("../../src/services/parentAccounts.js", () => ({ syncParentAccountFlags: async (academyId, ids) => mockState.synced.push(...ids) }));
jest.mock("../../src/services/seasonPermissions.js", () => ({ relinkPermissionExceptions: () => undefined }));

const oid = () => new mongoose.Types.ObjectId();
const MINE = oid();
const OTHER = oid();
const doc = (value) => ({ ...value, toObject: () => ({ ...value }) });

const schoolFields = (_id, name) => ({ school: _id, schoolId: name, schoolName: `${name} 학교` });
let mySeason;
let otherSeason;
beforeEach(() => {
  mySeason = doc({ _id: oid(), ...schoolFields(MINE, "mine"), schoolName: "옛 이름", year: "2026학년도", term: "1학기", classrooms: ["101"] });
  otherSeason = doc({ _id: oid(), ...schoolFields(OTHER, "other"), year: "2026학년도", term: "1학기" });
  mockState = {
    School: [{ _id: MINE, schoolId: "mine", schoolName: "mine 학교" }, { _id: OTHER, schoolId: "other", schoolName: "other 학교" }],
    Season: [mySeason, otherSeason],
    Registration: [mySeason, otherSeason].map((season) => doc({ _id: oid(), season: season._id, school: season.school, user: oid() })),
    created: [],
    inserted: [],
    synced: [],
  };
});

const post = async (copyFrom, auth = "manager") => {
  const res = httpMocks.createResponse();
  const user = { _id: oid(), academyId: "acad", auth, schools: [{ school: MINE, schoolAuth: "manager" }] };
  await create({ user, body: { school: String(MINE), year: "2027학년도", term: "1학기", copyFrom: String(copyFrom) } }, res);
  return { status: res._getStatusCode(), body: res._getData() };
};

test.each(["manager", "admin"])("다른 학교의 학기는 복사하지 않는다(%s)", async (auth) => {
  expect(await post(otherSeason._id, auth)).toMatchObject({ status: 404, body: { message: "SEASON_NOT_FOUND" } });
  expect(mockState.created).toEqual([]);
  expect(mockState.inserted).toEqual([]);
});

test("같은 학교의 학기는 설정과 등록을 복사하고, 학교는 지금 학교 정보로 적는다", async () => {
  expect((await post(mySeason._id)).status).toBe(200);
  expect(mockState.created).toHaveLength(1);
  expect(mockState.created[0]).toMatchObject({ school: MINE, schoolId: "mine", schoolName: "mine 학교", year: "2027학년도", classrooms: ["101"] });
  expect(mockState.inserted).toHaveLength(1);
  expect(mockState.inserted[0]).toMatchObject({ school: MINE, season: "new-season", year: "2027학년도" });
  expect(mockState.synced).toEqual([mockState.Registration[0].user]);
});

test("없는 학기는 404다", async () => {
  expect((await post(oid())).status).toBe(404);
});
