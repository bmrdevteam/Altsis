/** 학기가 없는 보드의 구성원: 어느 화면에서 물어도 사람마다 현재 등록의 역할로 정한다(보드를 열 수 있는지의 판정과 같다). */
import { boardAccess } from "../../src/services/boardAccess.js";
import { getBoardMembers, getBoardWorkflowCandidates } from "../../src/services/boards.js";

const mockUsers = [];
const mockRegistrations = [];
const mockRows = (rows) => {
  const query = { select: () => query, lean: async () => rows, then: (done, fail) => Promise.resolve(rows).then(done, fail) };
  return query;
};
jest.mock("../../src/models/index.js", () => ({
  User: () => ({ find: (query) => mockRows(mockUsers.filter((u) => !query._id || query._id.$in.includes(u._id)).filter(() => !query.$or)) }),
  Registration: () => ({
    find: (query) => mockRows(mockRegistrations.filter((r) => ["season", "user"].every((key) => !query[key] || (query[key].$in ? query[key].$in.includes(r[key]) : r[key] === query[key])))),
  }),
}));
jest.mock("../../src/services/academyTimeZone.js", () => ({ loadSchoolTimeZone: async () => "Asia/Seoul" }));

const PAST = { season: "past", period: { start: "1990-01-01", end: "1999-12-31" } };
const NOW = { season: "now", period: { start: "2000-01-01", end: "2999-12-31" } };
const person = (_id, past, now, more = {}) => {
  mockUsers.push({ _id, userId: _id, userName: _id, auth: "member", schools: [{ school: "s", schoolId: "s", schoolAuth: "member" }], ...more });
  const register = (when, role) => role && mockRegistrations.push({ _id: `${_id}-${when.season}`, user: _id, userId: _id, userName: _id, role, grade: role === "student" ? "1" : "", group: role === "student" ? "가" : "", ...when });
  register(NOW, now);
  register(PAST, past); // 지난 등록이 뒤에 오고 칸도 더 차 있다
};
person("teacher", "student", "teacher");
person("student", "teacher", "student");
person("mother", "", "parent", { isParent: true });
person("oldMother", "parent", "teacher");

const board = (groups, more) => ({ _id: "b", school: "s", schoolId: "s", scope: "school", members: { groups, users: [] }, ...more });
const ids = (people) => people.map((p) => p.userId).sort();

test("목록은 지금 그 보드를 열 수 있는 사람과 같다", async () => {
  for (const groups of [{ teacher: true }, { student: true }, { parent: true }, { teacher: true, parent: true }]) {
    const can = [];
    for (const user of mockUsers) if ((await boardAccess("a", board(groups), user)).canRead) can.push(user.userId);
    expect(ids(await getBoardMembers("a", board(groups)))).toEqual(can.sort());
  }
});

test("교사를 지난 학기의 학생으로 적지 않는다", async () => {
  const [teacher] = (await getBoardMembers("a", board({ teacher: true }))).filter((p) => p.userId === "teacher");
  expect(teacher.role).toBe("teacher");
  expect(teacher.grade).toBeUndefined();
});

test("결재·회람 후보도 같은 명단이다", async () => {
  const { circulationCandidates } = await getBoardWorkflowCandidates("a", board({ teacher: true }));
  expect(ids(circulationCandidates)).toEqual(["oldMother", "teacher"]);
});

test("학기 보드는 그 학기의 등록으로 정한다", async () => {
  const past = board({ teacher: true, student: true }, { scope: "season", season: "past" });
  expect((await getBoardMembers("a", past)).map(({ userId, role }) => `${userId}:${role}`).sort()).toEqual(["student:teacher", "teacher:student"]);
});
