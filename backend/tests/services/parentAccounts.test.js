/** 학부모 전용 계정인지는 학기 등록으로 정하고, 적어 둔 표시(User.isParent)는 그 답에 맞춰진다. */
import { findParentAccountIds, settleParentAccount, syncParentAccountFlags } from "../../src/services/parentAccounts.js";

const mockDb = { users: [], registrations: [], updates: [], reads: 0 };
jest.mock("../../src/models/index.js", () => {
  const rows = (value) => ({ select() { return this; }, lean: async () => value });
  const save = ({ _id }, { $set }) => {
    const ids = (_id.$in || [_id]).map(String);
    mockDb.updates.push(ids);
    for (const user of mockDb.users) if (ids.includes(user._id)) Object.assign(user, $set);
  };
  return {
    User: () => ({
      find: (query) => rows(mockDb.users.filter((user) => query._id.$in.includes(user._id)).map((user) => ({ ...user }))),
      updateMany: async (query, change) => save(query, change),
      updateOne: async (query, change) => save(query, change),
    }),
    Registration: () => ({
      find: (query) => {
        mockDb.reads += 1;
        return rows(mockDb.registrations.filter((row) => query.user.$in.includes(row.user)));
      },
    }),
  };
});

const account = (_id, roles, more = {}) => {
  const user = { _id, auth: "member", schools: [], ...more };
  mockDb.users.push(user);
  for (const role of roles) mockDb.registrations.push({ user: _id, role });
  return user;
};
const flagOf = (id) => mockDb.users.find((user) => user._id === id).isParent === true;
const manages = { schools: [{ school: "s", schoolAuth: "manager" }] };

beforeEach(() => Object.assign(mockDb, { users: [], registrations: [], updates: [], reads: 0 }));

test("표시가 어긋나 있어도 등록으로 정한다", async () => {
  account("unmarked", ["parent", "parent"]);
  account("marked", ["parent"], { isParent: true });
  account("teacher", ["parent", "teacher"], { isParent: true });
  account("new", [], { isParent: true });
  account("office", []);
  account("boss", ["parent"], manages);
  expect([...(await findParentAccountIds("a", mockDb.users))].sort()).toEqual(["marked", "new", "unmarked"]);
});

test("표시는 어긋난 계정만 고친다", async () => {
  account("unmarked", ["parent"]);
  account("marked", ["parent"], { isParent: true });
  account("teacher", ["parent", "teacher"], { isParent: true });
  account("student", ["student"]);
  await syncParentAccountFlags("a", ["unmarked", "unmarked", "marked", "teacher", "student", undefined]);
  expect(mockDb.updates).toEqual([["unmarked"], ["teacher"]]);
  expect(flagOf("unmarked")).toBe(true);
  expect(flagOf("teacher")).toBe(false);
  await syncParentAccountFlags("a", []);
  expect(mockDb.updates).toHaveLength(2);
});

test("접속한 계정은 받은 문서만 맞추고, 잠깐 동안은 등록을 다시 읽지 않는다", async () => {
  account("login", ["parent"]);
  const settle = async () => {
    const user = { ...mockDb.users[0] };
    await settleParentAccount("a", user);
    return user.isParent === true;
  };
  expect(await settle()).toBe(true);
  expect(await settle()).toBe(true);
  expect(mockDb.reads).toBe(1);
  expect(mockDb.updates).toEqual([]);

  // 등록을 바꾸는 길이 표시를 맞추면 바로 따른다
  mockDb.registrations.push({ user: "login", role: "teacher" });
  await syncParentAccountFlags("a", ["login"]);
  expect(await settle()).toBe(false);

  // 이 서버 밖에서 바뀐 등록은 다시 볼 때 따른다
  mockDb.registrations.pop();
  expect(await settle()).toBe(false);
  const now = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 11 * 60 * 1000);
  expect(await settle()).toBe(true);
  now.mockRestore();
});

test("등급을 거둔 관리자는 등록에 따라 다시 학부모 전용이 된다", async () => {
  const boss = account("boss2", ["parent"], manages);
  await syncParentAccountFlags("a", ["boss2"]);
  expect(flagOf("boss2")).toBe(false);
  boss.schools = [{ school: "s", schoolAuth: "member" }];
  await syncParentAccountFlags("a", ["boss2"]);
  expect(flagOf("boss2")).toBe(true);
});
