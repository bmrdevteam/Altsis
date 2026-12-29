/** 기록 화면을 함께 쓰는 사람 알림(services/archivePresence.js)을 소켓 흉내로 본다. */
import { EventEmitter } from "node:events";
import { announceArchiveSaved, archiveRoom, bindArchivePresence, cellOf } from "../../src/services/archivePresence.js";
import { setChatIo } from "../../src/utils/chatIoRef.js";

const SCHOOL = "a".repeat(24);
const ARCHIVE = "b".repeat(24);
var mockItem;
var mockTeacher;
jest.mock("../../src/models/School.js", () => ({
  School: () => ({ findById: () => ({ select: () => ({ lean: async () => ({ formArchive: [mockItem] }) }) }) }),
}));
jest.mock("../../src/models/Registration.js", () => ({ Registration: () => ({ exists: async () => mockTeacher }) }));

const fakeIo = () => {
  const rooms = new Map();
  const sockets = new Map();
  const io = {
    sockets: { adapter: { rooms }, sockets },
    to: (room) => ({ emit: (event, data) => [...(rooms.get(room) ?? [])].forEach((id) => sockets.get(id).got.push([event, data])) }),
  };
  io.connect = (id, user) => {
    const socket = new EventEmitter();
    Object.assign(socket, { id, data: {}, got: [], connected: true, request: { user: { _id: id, academyId: "acad", auth: "member", schools: [], ...user } } });
    socket.join = (room) => rooms.set(room, new Set([...(rooms.get(room) ?? []), id]));
    socket.leave = (room) => rooms.get(room)?.delete(id);
    sockets.set(id, socket);
    bindArchivePresence(io, socket);
    return socket;
  };
  return io;
};
const join = (socket, label = "봉사") => new Promise((resolve) => socket.emit("archive_join", { school: SCHOOL, label }, resolve));
const last = (socket) => socket.got[socket.got.length - 1];

beforeEach(() => {
  mockItem = { label: "봉사", authTeacher: "viewAndEditStudents", authManager: "undefined" };
  mockTeacher = { _id: "reg" };
});

test("같은 항목을 연 사람과 고치는 칸을 서로 알고, 나가면 사라진다", async () => {
  const io = fakeIo();
  const [kim, lee] = [io.connect("kim", { userName: "김교사" }), io.connect("lee", { userName: "이교사" })];
  expect(await join(kim)).toEqual({ ok: true });
  expect(await join(lee)).toEqual({ ok: true });
  lee.emit("archive_cell", { archive: ARCHIVE, rowId: "row-0001", field: "내용", 글: "보내지 않음" });
  expect(last(kim)).toEqual(["archive_people", { people: [
    { userId: "kim", userName: "김교사", cell: null },
    { userId: "lee", userName: "이교사", cell: { archive: ARCHIVE, rowId: "row-0001", field: "내용" } },
  ] }]);
  lee.leave(archiveRoom("acad", SCHOOL, "봉사"));
  lee.emit("disconnect");
  expect(last(kim)[1].people.map((one) => one.userId)).toEqual(["kim"]);
});

test("볼 권한이 없는 사람(학생·다른 학교)은 들어오지 못한다", async () => {
  mockTeacher = null;
  const socket = fakeIo().connect("student", {});
  expect(await join(socket)).toEqual({ ok: false });
  mockTeacher = { _id: "reg" };
  expect(await join(socket, "없는 항목")).toEqual({ ok: false });
  expect(await new Promise((resolve) => socket.emit("archive_join", { school: { $ne: 1 }, label: "봉사" }, resolve))).toEqual({ ok: false });
  socket.emit("archive_cell", { archive: ARCHIVE, field: "내용" });
  expect(socket.got).toEqual([]);
});

test("저장하면 어느 학생 기록인지만 알린다", async () => {
  const io = fakeIo();
  const kim = io.connect("kim", {});
  await join(kim);
  setChatIo(io);
  announceArchiveSaved({ user: { _id: "lee", academyId: "acad" }, school: SCHOOL, label: "봉사", archive: ARCHIVE });
  setChatIo(undefined);
  expect(last(kim)).toEqual(["archive_saved", { archive: ARCHIVE, userId: "lee" }]);
  expect(() => announceArchiveSaved({ user: { _id: "lee", academyId: "acad" }, school: SCHOOL, label: "봉사", archive: ARCHIVE })).not.toThrow();
});

test("모양이 다른 칸 자리는 버린다", () => {
  expect(cellOf({ archive: "x", field: "내용" })).toBeNull();
  expect(cellOf(null)).toBeNull();
  expect(cellOf({ archive: ARCHIVE, field: "내용" })).toEqual({ archive: ARCHIVE, rowId: "", field: "내용" });
});
