/**
 * read_direct_messages 실제 경로: 본인의 1:1 방만, 지운 글은 빼고, 읽음 표시를 남기지 않는다.
 */
import mongoose from "mongoose";
import { ChatMessage, ChatRoom, Registration, User } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { getTool, runTool } from "../registry.js";

const season = new mongoose.Types.ObjectId();
const NOW = new Date("2026-12-31T03:00:00Z");
const at = (iso) => new Date(iso);
let me;
let kim;
let park;
let lee;
let rooms;

const tool = () => getTool("read_direct_messages");
const ctx = (extra = {}) => ({ academyId: EVAL_ACADEMY, user: me, seasonId: String(season), registration: { role: "teacher" }, season: { _id: season }, mode: "chat", now: NOW, turnFacts: {}, ...extra });
const read = (args = {}, extra) => tool().handler(ctx(extra), args);
const participant = (user, extra = {}) => ({ user: user._id, userId: user.userId, userName: user.userName, ...extra });
const say = (room, sender, content, when, extra = {}) =>
  ChatMessage(EVAL_ACADEMY).create({ room: room._id, sender: sender._id, senderId: sender.userId, senderName: sender.userName, content, createdAt: at(when), ...extra });
const makeRoom = (type, people, last) => ChatRoom(EVAL_ACADEMY).create({ type, participants: people, lastMessage: { content: "끝", sentAt: at(last) } });

beforeAll(async () => {
  await startEvalMongo();
  const make = async (userId, userName) => (await User(EVAL_ACADEMY).create({ userId, userName, auth: "member" })).toObject();
  [me, kim, park, lee] = [await make("rdMe", "나교사"), await make("rdKim", "김하나"), await make("rdPark", "박두리"), await make("rdLee", "이세나")];
  await Registration(EVAL_ACADEMY).create({ season, user: me._id, userId: me.userId, userName: me.userName, role: "teacher" });
  rooms = {
    kim: await makeRoom("direct", [participant(me, { lastReadAt: at("2026-12-30T00:00:00Z") }), participant(kim)], "2026-12-30T05:00:00Z"),
    park: await makeRoom("direct", [participant(me), participant(park)], "2026-12-20T05:00:00Z"),
    others: await makeRoom("direct", [participant(kim), participant(park)], "2026-12-30T05:00:00Z"),
    group: await makeRoom("group", [participant(me), participant(kim), participant(lee)], "2026-12-30T05:00:00Z"),
  };
  await say(rooms.kim, kim, "회의실 예약했어요", "2026-12-29T01:00:00Z");
  await say(rooms.kim, me, "고맙습니다", "2026-12-29T01:05:00Z");
  await say(rooms.kim, kim, "회의가 3시로 바뀌었어요", "2026-12-30T04:00:00Z");
  await say(rooms.kim, kim, "지운 비밀 글", "2026-12-30T04:30:00Z", { isDeleted: true });
  await say(rooms.kim, kim, "안건입니다", "2026-12-30T05:00:00Z", { messageType: "file", attachment: { fileName: "안건.pdf", key: "k", url: "https://files.example/secret" } });
  await say(rooms.park, park, "예산안 확인 부탁드려요", "2026-12-20T05:00:00Z");
  await say(rooms.others, kim, "둘만의 이야기", "2026-12-30T05:00:00Z");
  await say(rooms.group, lee, "단체방 이야기", "2026-12-30T05:00:00Z");
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("read_direct_messages", () => {
  it("한 사람과의 대화를 오래된 것부터, 누가 언제 썼는지와 함께 읽는다", async () => {
    const out = await read({ with: "김하나 선생님" });
    expect(out.summary).toMatch(/^김하나 1:1 메시지 4개\./);
    expect(out.summary).toContain("2026년 12월 30일 (수) 13:00 김하나: 회의가 3시로 바뀌었어요");
    expect(out.summary).toContain("나: 고맙습니다");
    expect(out.summary).toContain("안건입니다 [파일: 안건.pdf]");
    expect(out.summary.indexOf("회의실 예약")).toBeLessThan(out.summary.indexOf("안건입니다"));
  });

  it("지운 글, 남의 대화, 단체방, 파일 주소는 나가지 않는다", async () => {
    const text = JSON.stringify([await read(), await read({ with: "김하나" }), await read({ query: "이야기" })]);
    for (const hidden of ["지운 비밀 글", "둘만의 이야기", "단체방 이야기", "files.example"]) expect(text).not.toContain(hidden);
    expect((await read({ with: "이세나" })).error).toBe("NOT_FOUND");
  });

  it("안 읽은 것은 마지막으로 연 뒤 상대가 보낸 것만 세고, 읽어도 읽음 표시를 남기지 않는다", async () => {
    const state = async () => JSON.stringify([await ChatRoom(EVAL_ACADEMY).find().sort({ _id: 1 }).lean(), await ChatMessage(EVAL_ACADEMY).find().sort({ _id: 1 }).lean()]);
    const before = await state();
    const out = await read({ unread: true });
    expect(out.count).toBe(3);
    expect(out.summary).toContain("## 박두리(rdPark)");
    expect(out.summary).not.toContain("회의실 예약했어요");
    expect(await state()).toBe(before);
  });

  it("찾을 말과 며칠로 좁히고, 정규식 글자는 글자로 본다", async () => {
    expect((await read({ query: "예산안" })).count).toBe(1);
    expect((await read({ query: "예산안", days: 7 })).count).toBe(0);
    expect((await read({ query: ".*" })).count).toBe(0);
  });

  it("많으면 최근 것만 보이고 나머지 수를 말한다", async () => {
    const room = await makeRoom("direct", [participant(me), participant(lee)], "2026-12-31T00:00:00Z");
    for (let i = 0; i < 45; i += 1) await say(room, lee, `번호 ${i}번`, new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString());
    const out = await read({ with: "rdLee" });
    expect(out.summary).toContain("가장 최근 40개이고 나머지 5개는 보지 않았습니다");
    expect(out.summary).toContain("번호 44번");
    expect(out.summary).not.toContain("번호 4번");
    await ChatMessage(EVAL_ACADEMY).deleteMany({ room: room._id });
    await ChatRoom(EVAL_ACADEMY).deleteOne({ _id: room._id });
  });

  it("읽은 턴은 남이 쓴 글과 학생 정보를 읽은 것으로 표시된다", async () => {
    const turn = ctx();
    await runTool(tool(), turn, { with: "김하나" });
    expect(turn.turnFacts).toMatchObject({ untrustedRead: true, studentData: true, untrustedSources: ["read_direct_messages"] });
  });
});
