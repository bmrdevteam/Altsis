/**
 * 1:1 메시지 사람 찾기와 방 만들기: 같은 학교 사람만 찾고 부르며, 이름·사진은 계정에서 읽는다.
 */
import httpMocks from "node-mocks-http";
import * as chats from "../../src/controllers/chats.js";

const mockDb = { users: [], rooms: [], registrations: [], seasons: [], userQueries: [] };

jest.mock("../../src/utils/webSocket.js", () => ({ getIoChat: () => null }));
jest.mock("../../src/models/index.js", () => {
  const idOf = (value) => String(value);
  const chain = (value) => ({
    select() { return this; },
    sort() { return this; },
    skip() { return this; },
    limit() { return this; },
    lean: async () => value,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  });
  const actual = jest.requireActual("../../src/models/index.js");
  const fakes = {
    __esModule: true,
    User: () => ({
      find: (query) => {
        mockDb.userQueries.push(query);
        const ids = query._id?.$in?.map(idOf);
        return chain(mockDb.users.filter((user) => !ids || ids.includes(idOf(user._id))));
      },
    }),
    Season: () => ({ findById: (id) => chain(mockDb.seasons.find((one) => one._id === idOf(id)) || null) }),
    Registration: () => ({ find: (query) => chain(mockDb.registrations.filter((row) => !query.user || query.user.$in.map(idOf).includes(idOf(row.user)))) }),
    ChatRoom: () => ({
      findOne: async (query) => {
        const ids = query["participants.user"].$all.map(idOf);
        return mockDb.rooms.find((room) => ids.every((id) => room.participants.some((one) => idOf(one.user) === id))) || null;
      },
      findById: async (id) => mockDb.rooms.find((room) => room._id === id) || null,
      create: async (doc) => {
        const room = { _id: "made", ...doc };
        mockDb.rooms.push(room);
        return room;
      },
    }),
  };
  return new Proxy(fakes, { get: (target, key) => (key in target ? target[key] : actual[key]) });
});

const oid = (n) => String(n).padStart(24, "0");
const SCHOOL = oid("a");
const OTHER_SCHOOL = oid("b");
const SEASON = oid("c");
const account = (n, school, extra = {}) => ({
  _id: oid(n),
  academyId: "acad",
  userId: `user${n}`,
  userName: `사람${n}`,
  profile: `photo${n}`,
  auth: "member",
  schools: [{ school, schoolId: `id-${school}`, schoolName: "학교", schoolAuth: "member" }],
  ...extra,
});

const me = account(1, SCHOOL);
const classmate = account(2, SCHOOL);
const stranger = account(3, OTHER_SCHOOL);
const parent = account(4, SCHOOL, { isParent: true });
const unmarkedParent = account(7, SCHOOL);
const admin = account(5, SCHOOL, { auth: "admin", schools: [] });

const run = async (handler, { user = me, ...options }) => {
  const res = httpMocks.createResponse();
  await handler(httpMocks.createRequest({ user, ...options }), res);
  return { status: res.statusCode, body: res._getData() };
};
const openRoom = (partner, options = {}) =>
  run(chats.createRoom, { body: { type: "direct", participants: [{ user: partner._id, userId: "x", userName: "다른 이름", profile: "y" }] }, ...options });

beforeEach(() => {
  mockDb.users = [me, classmate, stranger, parent, unmarkedParent, admin];
  mockDb.rooms = [];
  mockDb.registrations = [{ user: classmate._id, role: "student" }, { user: unmarkedParent._id, role: "parent" }];
  mockDb.seasons = [{ _id: SEASON, school: SCHOOL }];
  mockDb.userQueries = [];
});

describe("방 만들기", () => {
  test("같은 학교 사람과는 만들고, 이름과 사진은 계정의 것이다", async () => {
    const { status, body } = await openRoom(classmate);
    expect(status).toBe(200);
    expect(body.room.participants).toEqual([
      expect.objectContaining({ user: me._id, userName: "사람1" }),
      expect.objectContaining({ user: classmate._id, userId: "user2", userName: "사람2", profile: "photo2" }),
    ]);
  });

  test("다른 학교 사람·학부모 전용 계정·나 자신과는 만들지 않는다", async () => {
    expect((await openRoom(stranger)).status).toBe(403);
    expect((await openRoom(parent)).status).toBe(403);
    expect((await openRoom(unmarkedParent)).status).toBe(403);
    expect((await openRoom(me)).status).toBe(400);
    expect(mockDb.rooms).toHaveLength(0);
  });

  test("아카데미 관리자는 어느 학교 사람과도 만든다", async () => {
    expect((await openRoom(stranger, { user: admin })).status).toBe(200);
  });

  test("이미 있던 방은 그대로 연다", async () => {
    mockDb.rooms = [{ _id: "old", participants: [{ user: me._id }, { user: stranger._id }] }];
    const { status, body } = await openRoom(stranger);
    expect(status).toBe(200);
    expect(body).toMatchObject({ existing: true, room: { _id: "old" } });
  });

  test("그룹 방에 더하는 사람도 같은 규칙이다", async () => {
    const save = jest.fn();
    mockDb.rooms = [{ _id: "group", type: "group", creator: me._id, participants: [{ user: me._id, userId: "user1" }], save }];
    const add = (user) => run(chats.addParticipants, { params: { roomId: "group" }, body: { participants: [{ user: user._id, userName: "다른 이름" }] } });
    expect((await add(stranger)).status).toBe(403);
    expect(save).not.toHaveBeenCalled();
    expect((await add(classmate)).status).toBe(200);
    expect(mockDb.rooms[0].participants[1]).toMatchObject({ user: classmate._id, userName: "사람2" });
  });
});

describe("사람 찾기", () => {
  const search = (query, user) => run(chats.searchUsers, { query, ...(user ? { user } : {}) });

  test("내 학교만 찾고, 학교도 학기도 없으면 관리자만 찾는다", async () => {
    expect((await search({ sid: SCHOOL })).status).toBe(200);
    expect((await search({ sid: OTHER_SCHOOL })).status).toBe(403);
    expect((await search({})).status).toBe(403);
    expect((await search({}, admin)).status).toBe(200);
  });

  test("학기만 오면 그 학기의 학교로 범위를 본다", async () => {
    expect((await search({ seasonId: SEASON })).status).toBe(200);
    expect(mockDb.userQueries[0].$and).toContainEqual({ "schools.school": SCHOOL });
    expect(mockDb.userQueries[0].$and).toContainEqual({ _id: { $in: [classmate._id, unmarkedParent._id] } });
    mockDb.seasons = [{ _id: SEASON, school: OTHER_SCHOOL }];
    expect((await search({ seasonId: SEASON })).status).toBe(403);
  });

  test("고르기에 쓰는 항목만 보낸다", async () => {
    mockDb.users = [account(6, SCHOOL, { isParent: false, schools: [...me.schools, ...stranger.schools] })];
    const [found] = (await search({ sid: SCHOOL })).body.users;
    expect(found).not.toHaveProperty("auth");
    expect(found.schools.map((one) => one.school)).toEqual([SCHOOL]);
  });

  test("학부모 전용 계정은 1:1 상대를 찾을 때만 뺀다(표시가 없어도 등록으로 안다)", async () => {
    const names = async (query) => (await search({ sid: SCHOOL, ...query })).body.users.map((user) => user.userId);
    expect(await names({ direct: "true" })).not.toContain(parent.userId);
    expect(await names({ direct: "true" })).not.toContain(unmarkedParent.userId);
    expect(await names({ direct: "true" })).toContain(classmate.userId);
    expect(await names({})).toEqual(expect.arrayContaining([parent.userId, unmarkedParent.userId]));
  });
});
