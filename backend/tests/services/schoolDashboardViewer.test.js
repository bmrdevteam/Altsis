/** 대시보드의 AI 사용자 순위는 사용자 목록과 같은 범위다: 학교 관리자에게는 그 학교 사람만, 아카데미 관리자에게는 모두 */
import { buildSchoolDashboard } from "../../src/services/schoolDashboardStats.js";

const mockDb = { users: [], logs: [] };

jest.mock("../../src/services/academyTimeZone.js", () => ({ loadSchoolTimeZone: async () => "Asia/Seoul" }));
jest.mock("../../src/models/index.js", () => {
  const chain = (value) => ({ select() { return this; }, sort() { return this; }, lean: async () => value });
  const empty = () => ({ find: () => chain([]) });
  return {
    __esModule: true,
    Season: empty, Registration: empty, Syllabus: empty, RequestStat: empty,
    User: () => ({ find: (query) => chain(mockDb.users.filter((user) => user.schools.some((one) => one.school === query["schools.school"]))) }),
    AIUsageLog: () => ({ find: () => chain(mockDb.logs), countDocuments: async () => mockDb.logs.length, aggregate: async () => [] }),
  };
});

const person = (id, school) => ({ _id: id, schools: [{ school, schoolAuth: "member" }] });
const log = (user) => ({ user, userId: `id-${user}`, userName: user, feature: "chat", totalTokens: 10000, createdAt: new Date() });

beforeEach(() => {
  mockDb.users = [person("here", "s1"), person("there", "s2")];
  mockDb.logs = [log("here"), log("there"), log("there")];
});

const aiFor = async (viewer, scope = "school") =>
  (await buildSchoolDashboard("acad", "s1", { period: 7, scope, viewer, withStorage: false })).aiUsage;
const names = (ai) => ai.topUsers.map((row) => row.userName);

const manager = { _id: "m", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };

test("학교 관리자에게는 범위를 아카데미로 바꿔도 그 학교 사람만 나온다", async () => {
  for (const scope of ["school", "academy"]) {
    const ai = await aiFor(manager, scope);
    expect(names(ai)).toEqual(["here"]);
    expect(ai.topUsersScope).toBe("school");
    expect(ai.total.requests).toBe(3);
  }
});

test("아카데미 관리자에게는 모두 나온다", async () => {
  const ai = await aiFor({ _id: "a", auth: "admin", schools: [] });
  expect(names(ai)).toEqual(["there", "here"]);
  expect(ai.topUsersScope).toBe("academy");
});

test("보는 사람을 모르거나 이 학교 사람이 아니면 아무도 나오지 않는다", async () => {
  expect(names(await aiFor(undefined))).toEqual([]);
  expect(names(await aiFor({ _id: "x", auth: "member", schools: [{ school: "s2", schoolAuth: "manager" }] }))).toEqual([]);
});
