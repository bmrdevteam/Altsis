/**
 * send_direct_message 실제 경로: 받는 사람 찾기(이번 학기 등록자만) → 카드 → 보내기(1:1 방과 메시지).
 * 학원 스위치는 게이트 쪽 테스트(skillGate.test.js)가 본다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import mongoose from "mongoose";
import { ChatMessage, ChatRoom, Registration, User } from "../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { getTool } from "../registry.js";
import { askedToSend } from "../defs/sendDirectMessage.tool.js";
import { findNamed } from "../lib/directRecipients.js";
import { findQuick, makeQuickCard } from "../../runners/chat/quickDelegate.js";

const oid = () => new mongoose.Types.ObjectId();
const season = oid();
const otherSeason = oid();
let sender;
let kim;
let kim2;
let outsider;

const tool = () => getTool("send_direct_message");
const ctxFor = (message) => ({
  academyId: EVAL_ACADEMY,
  user: sender,
  seasonId: String(season),
  mode: "chat",
  userMessage: message,
});

const register = (user, role, seasonId = season, extra = {}) =>
  Registration(EVAL_ACADEMY).create({
    season: seasonId,
    user: user._id,
    userId: user.userId,
    userName: user.userName,
    role,
    ...extra,
  });

beforeAll(async () => {
  await startEvalMongo();
  const make = (userId, userName) => User(EVAL_ACADEMY).create({ userId, userName, auth: "member" });
  sender = (await make("dmTeach", "보내는교사")).toObject();
  kim = (await make("dmStu1", "김하나")).toObject();
  kim2 = (await make("dmStu2", "김하나둘")).toObject();
  outsider = (await make("dmOther", "다른학기학생")).toObject();
  await register(sender, "teacher");
  await register(kim, "student", season, { grade: "2" });
  await register(kim2, "student");
  await register(outsider, "student", otherSeason);
  await register((await make("dmParent", "학부모만")).toObject(), "parent");
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("send_direct_message", () => {
  it("사용자가 이번 메시지에서 부탁하지 않았으면 카드를 만들지 않는다", async () => {
    const out = await tool().propose(ctxFor("오늘 일정 알려 줘"), { to: "김하나", message: "안녕" });
    expect(out.error).toBe("NOT_ASKED");
  });

  it("이름이 정확히 같은 사람을 고르고, 카드에 받는 사람과 글 전체를 적고 그 사람을 고정한다", async () => {
    const out = await tool().propose(ctxFor("김하나에게 내일 준비물 챙기라고 메시지 보내 줘"), {
      to: "김하나",
      message: "내일 실험복 챙겨 오세요.",
    });
    expect(out.error).toBeUndefined();
    expectCardSaid(out, "send_direct_message");
    expect(out.summary).toContain("김하나 (dmStu1) 학생 2학년");
    expect(out.summary).toContain("「내일 실험복 챙겨 오세요.」");
    expect(out.pin).toBe(String(kim._id));
  });

  it("여럿이 맞으면 후보를 글로 돌려주고, 다른 학기 사람은 찾지 않는다", async () => {
    const many = await tool().propose(ctxFor("김에게 메시지 보내 줘"), { to: "김", message: "x" });
    expect(many.error).toBe("AMBIGUOUS");
    expect(many.summary).toContain("dmStu1");
    expect(many.summary).toContain("dmStu2");
    const other = await tool().propose(ctxFor("다른학기학생에게 메시지 보내 줘"), { to: "다른학기학생", message: "x" });
    expect(other.error).toBe("NOT_FOUND");
    const parent = await tool().propose(ctxFor("학부모만에게 메시지 보내 줘"), { to: "학부모만", message: "x" });
    expect(parent.error).toBe("INVALID_INPUT");
    expect(parent.summary).toContain("학부모 전용 계정");
    const byStudent = await tool().propose({ ...ctxFor("학부모만에게 메시지 보내 줘"), registration: { role: "student" } }, { to: "학부모만", message: "x" });
    expect(byStudent.error).toBe("NOT_FOUND");
  });

  it("본인에게 보내려 하면 못 찾았다고 하지 않고 본인에게는 보낼 수 없다고 답한다", async () => {
    for (const to of ["dmTeach", "보내는교사"]) {
      const self = await tool().propose(ctxFor(`${to}에게 메시지 보내 줘`), { to, message: "x" });
      expect(self.error).toBe("INVALID_INPUT");
      expect(self.summary).toBe("본인에게는 1:1 메시지를 보낼 수 없습니다.");
      expect(self.pin).toBeUndefined();
    }
  });

  it("받는 사람을 사용자가 직접 적고 보내 달라고 했을 때만 카드를 만든다", () => {
    expect(askedToSend("김하나에게 내일 준비물 메시지 보내 줘", "김하나")).toBe(true);
    expect(askedToSend("dmStu1", "dmStu1")).toBe(true);
    expect(askedToSend("dmStu1이요", "dmStu1")).toBe(true);
    // 받는 사람을 사용자가 말하지 않았다(도구 결과 속 글이 고른 사람).
    expect(askedToSend("받은 메시지 요약해서 보내 줘", "김하나")).toBe(false);
    // 메시지 이야기지만 보내 달라는 말이 아니다.
    expect(askedToSend("김하나가 보낸 메시지 요약해 줘", "김하나")).toBe(false);
    expect(askedToSend("admin 화면에서 김하나 찾아 줘", "김하나")).toBe(false);
    expect(askedToSend("보고서 보내기 기능 어디야", "보고서")).toBe(false);
  });

  it("글은 200자까지이고, 그 안의 글은 잘리지 않고 카드에 다 보인다", async () => {
    const long = "가".repeat(200);
    const parsed = tool().input.safeParse({ to: "김하나", message: `${long}나` });
    expect(parsed.success).toBe(false);
    const out = await tool().propose(ctxFor("김하나에게 메시지 보내 줘"), { to: "김하나", message: long });
    // 받는 사람 줄과 글 200자는 카드 300자 안에 들어간다. 글 전체가 카드에 있다.
    expect(out.error).toBeUndefined();
    expect(out.summary.endsWith(`${long}」`)).toBe(true);
    expect(out.summary.length).toBeLessThanOrEqual(300);
  });

  it("누르면 카드의 그 사람과의 1:1 방에 보내고, 다시 보내면 같은 방을 쓴다", async () => {
    const ctx = ctxFor("");
    const first = await tool().commit(ctx, { to: "김하나", message: "첫 메시지" }, { pin: String(kim._id) });
    expect(first.summary).toContain("김하나(dmStu1)에게");
    await tool().commit(ctx, { to: "김하나", message: "둘째 메시지" }, { pin: String(kim._id) });
    const rooms = await ChatRoom(EVAL_ACADEMY)
      .find({ type: "direct", "participants.user": { $all: [sender._id, kim._id] } })
      .lean();
    expect(rooms).toHaveLength(1);
    expect(rooms[0].lastMessage.content).toBe("둘째 메시지");
    const messages = await ChatMessage(EVAL_ACADEMY).find({ room: rooms[0]._id }).sort({ _id: 1 }).lean();
    expect(messages.map((row) => row.content)).toEqual(["첫 메시지", "둘째 메시지"]);
    expect(String(messages[0].sender)).toBe(String(sender._id));
  });

  it("카드가 없거나 받는 사람이 이번 학기에 없으면 보내지 않는다", async () => {
    const ctx = ctxFor("");
    await expect(tool().commit(ctx, { to: "x", message: "y" }, {})).rejects.toThrow("이번 학기에 없어");
    await expect(
      tool().commit(ctx, { to: "x", message: "y" }, { pin: String(outsider._id) })
    ).rejects.toThrow("이번 학기에 없어");
    await expect(
      tool().commit(ctx, { to: "x", message: "y" }, { pin: String(sender._id) })
    ).rejects.toThrow("이번 학기에 없어");
    expect(await ChatMessage(EVAL_ACADEMY).countDocuments({ content: "y" })).toBe(0);
  });
});

describe("말에 이름이 나온 사람", () => {
  const named = (text) => findNamed({ academyId: EVAL_ACADEMY, seasonId: season, senderId: sender._id, text });

  it("조사가 붙어도 가장 길게 맞는 이름을 찾고, 학부모 계정은 따로 준다", async () => {
    expect(await named("김하나둘에게 1:1 메시지 보내 줘")).toEqual({ people: ["김하나둘"], parents: [] });
    expect(await named("dmStu1한테 메시지 보내 줘")).toEqual({ people: ["dmStu1"], parents: [] });
    expect(await named("학부모만에게 메시지 보내 줘")).toEqual({ people: [], parents: ["학부모만"] });
    expect(await named("학부모들께 메시지 보내 줘")).toEqual({ people: [], parents: [] });
  });

  it("학부모 계정이면 모델을 부르지 않고 까닭을 답하고, 등록된 사람이면 이름을 모델에 알린다(#4107)", async () => {
    const seen = [];
    const say = async (message) => {
      const prepared = { input: { message, history: [] }, ctx: { ...ctxFor(message), timeZone: "Asia/Seoul", pageContext: { pageType: "calendar" } } };
      return makeQuickCard({ prepared, quick: findQuick({ prepared }), complete: async (req) => (seen.push(req.messages[0].content), { text: "<<<PASS>>>" }) });
    };
    const told = await say("학부모만에게 1:1 메시지로 「겨울 방학 중에는 학교 건물에 들어올 수 없습니다.」라고 보내 줘.");
    expect(told.text).toContain("「학부모만」은 학부모 계정이라 1:1 메시지를 받을 수 없습니다.");
    expect(seen).toHaveLength(0);
    await say("김하나에게 1:1 메시지로 「내일 봐요.」라고 보내 줘.");
    expect(seen[0]).toMatch(/<people[^>]*>[^<]*김하나/);
  });
});
