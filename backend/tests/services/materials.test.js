/**
 * 자료 모아보기(#2386): 내가 낸 응답과 나에게 온 파일만 보인다. 메모리 Mongo로 실제 조회 경로를 본다.
 * 보드 접근(services/boardAccess.js)·보드 목록(services/boardList.js)·양식 구성원(services/altForms.js) 판정은
 * 각자 시험이 있으므로 여기서는 이름으로 흉내 내고, 자료 목록이 그 판정을 지키는지만 본다.
 */
import mongoose from "mongoose";
import { AlterConversation, AlterMessage } from "../../src/models/index.js";
import {
  AltForm,
  AltSheetRow,
  Board,
  ChatFile,
  ChatMessage,
  ChatRoom,
  Post,
  School,
  SurveyResponse,
} from "../../src/models/index.js";
import { hideMaterialFile, listMaterials, resolveMaterialFile, searchPattern } from "../../src/services/materials.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("../../src/services/boardAccess.js", () => {
  const judge = async (board) => {
    const canRead = !String(board.name).startsWith("[못 봄]");
    return { allowed: canRead, role: canRead ? "teacher" : null, canRead, canWrite: false };
  };
  return { boardAccess: (academyId, board) => judge(board), boardAccessJudge: () => judge };
});
// 서명은 저장소 설정이 필요하다. 어떤 키에 주소를 붙였는지만 본다.
jest.mock("../../src/_s3/fileBucket.js", () => ({
  signUrlForView: (key, seconds) => `signed:${key}:${seconds}`,
}));
jest.mock("../../src/services/boardList.js", () => ({
  listBoardsOnScreen: async ({ academyId, school }) => {
    const { Board: BoardModel } = require("../../src/models/index.js");
    return BoardModel(academyId).find({ school: school._id, isActive: true }).lean();
  },
}));
jest.mock("../../src/services/altForms.js", () => ({
  isFormMember: (form) => !String(form.title).startsWith("[비구성원]"),
}));

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const day = (n) => new Date(Date.UTC(2026, 11, n));
const ON = { board: true, chat: true };

const me = { _id: oid(), userId: "teacher1", userName: "조은길", auth: "member", academyId };
const student = { _id: oid(), userId: "student1", userName: "박하준", auth: "member", academyId };
const stranger = { _id: oid(), userId: "student2", userName: "이도윤", auth: "member", academyId };

const MODELS = [AltForm, AltSheetRow, Board, ChatFile, ChatMessage, ChatRoom, Post, School, SurveyResponse];

/** 스키마 검사를 거치지 않고 문서를 넣는다(시험에 필요한 칸만 적는다). */
const insert = async (Model, doc) => {
  const full = { _id: oid(), createdAt: day(1), ...doc };
  await Model(academyId).collection.insertOne(full);
  return full;
};
const participant = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

let school;
let board;
let hiddenBoard;
let room;

const chatFile = async ({ inRoom = room, by = student, name, at, sent = true, deletedMessage = false, hidden = false }) => {
  const message = sent ? await insert(ChatMessage, { room: inRoom._id, isDeleted: deletedMessage }) : null;
  return insert(ChatFile, {
    user: by._id,
    userId: by.userId,
    room: inRoom._id,
    ...(message ? { message: message._id } : {}),
    fileName: name,
    fileSize: 100,
    mimeType: "application/pdf",
    key: `${academyId}/chat/${name}`,
    url: `https://files.example/${encodeURIComponent(name)}`,
    fileType: "file",
    isDeleted: hidden,
    createdAt: at,
  });
};

const list = (query, user = me, features = ON) => listMaterials({ academyId, user, features, query });
const names = (page) => page.items.map((item) => item.name);

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all(MODELS.map((Model) => Model(academyId).deleteMany({})));
  school = await insert(School, { schoolId: "s1", schoolName: "별무리" });
  board = await insert(Board, { school: school._id, schoolId: "s1", name: "2학년 국어", slug: "korean", isActive: true, chatEnabled: true });
  hiddenBoard = await insert(Board, { school: school._id, schoolId: "s1", name: "[못 봄] 교무", slug: "staff", isActive: true });
  room = await insert(ChatRoom, {
    type: "board",
    board: board._id,
    isGeneral: true,
    isActive: true,
    participants: [participant(me), participant(student)],
  });
});

describe("board scope", () => {
  test("shows files that reached me and my own responses, nothing else", async () => {
    await chatFile({ name: "모둠 발표 자료.pptx", at: day(17) });
    await chatFile({ name: "보내지 않은 업로드.pdf", at: day(16), sent: false });
    await chatFile({ name: "지운 메시지의 파일.pdf", at: day(15), deletedMessage: true });
    await chatFile({ name: "자료함에서 숨긴 파일.pdf", at: day(14), hidden: true });
    const teamRoom = await insert(ChatRoom, { type: "board", board: board._id, isActive: true, name: "2모둠", participants: [participant(student)] });
    await chatFile({ inRoom: teamRoom, name: "내가 없는 방의 파일.pdf", at: day(13) });

    await insert(Post, {
      board: board._id,
      isActive: true,
      title: "수행평가 안내",
      author: student._id,
      authorId: student.userId,
      authorName: "박하준",
      attachments: [
        { type: "link", url: "https://example.com" },
        { type: "file", fileName: "수행평가 안내.pdf", fileSize: 10, key: "k/posts/a.pdf" },
      ],
      createdAt: day(18),
    });
    await insert(Post, {
      board: board._id,
      isActive: true,
      isDraft: true,
      title: "남의 비공개 글",
      author: student._id,
      authorId: student.userId,
      attachments: [{ type: "file", fileName: "비공개 첨부.pdf", key: "k/posts/b.pdf" }],
      createdAt: day(19),
    });

    const form = await insert(AltForm, { board: board._id, title: "수업 돌아보기", isActive: true, isDraft: false });
    const closedForm = await insert(AltForm, { board: board._id, title: "지운 활동", isActive: false });
    const outsideForm = await insert(AltForm, { board: board._id, title: "[비구성원] 활동", isActive: true });
    await insert(AltSheetRow, { board: board._id, form: form._id, _respondent: me._id, createdAt: day(20) });
    await insert(AltSheetRow, { board: board._id, form: form._id, _respondent: student._id, createdAt: day(20) });
    await insert(AltSheetRow, { board: board._id, form: form._id, _respondent: me._id, isDraft: true, createdAt: day(21) });
    await insert(AltSheetRow, { board: board._id, form: closedForm._id, _respondent: me._id, createdAt: day(21) });
    await insert(AltSheetRow, { board: board._id, form: outsideForm._id, _respondent: me._id, createdAt: day(21) });

    const page = await list({ scope: "board", board: String(board._id) });
    expect(names(page)).toEqual(["수업 돌아보기", "수행평가 안내.pdf", "모둠 발표 자료.pptx"]);
    expect(page.nextBefore).toBeNull();
    expect(page.items.map((item) => item.kind)).toEqual(["response", "file", "file"]);
    expect(page.items[1]).toMatchObject({ person: "박하준", mine: false, source: { type: "post", place: "문서", title: "수행평가 안내", boardName: "2학년 국어" } });
    expect(page.items[2]).toMatchObject({ person: "박하준", mine: false, source: { type: "chat", place: "채팅", title: "" } });
    expect(JSON.stringify(page.items)).not.toMatch(/"key"|k\/posts/);
  });

  test("my survey response on a board post is listed as my response", async () => {
    const post = await insert(Post, { board: board._id, isActive: true, title: "체험학습 설문", author: student._id, authorId: student.userId, surveys: [{ _id: oid(), questions: [] }] });
    await insert(SurveyResponse, { post: post._id, respondent: me._id, createdAt: day(5) });
    await insert(SurveyResponse, { post: post._id, respondent: student._id, createdAt: day(6) });
    const page = await list({ scope: "board", board: String(board._id), kind: "response" });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ name: "체험학습 설문", kind: "response", source: { type: "post", postId: String(post._id) } });
  });

  test("a board I cannot read, a missing board and a switched-off feature are refused", async () => {
    expect((await list({ scope: "board", board: String(hiddenBoard._id) })).error).toMatchObject({ status: 403 });
    expect((await list({ scope: "board", board: String(oid()) })).error).toMatchObject({ status: 404 });
    expect((await list({ scope: "board", board: "not-an-id" })).error).toMatchObject({ status: 400 });
    expect((await list({ scope: "board" })).error).toMatchObject({ status: 400, message: "BOARD_REQUIRED" });
    expect((await list({ scope: "board", board: String(board._id) }, me, { board: false, chat: true })).error).toMatchObject({ status: 403 });
  });

  test("kind and search narrow the list; the search text is not a pattern", async () => {
    await chatFile({ name: "발표 자료 (최종).pptx", at: day(3) });
    await chatFile({ name: "회의록.hwp", at: day(2) });
    const form = await insert(AltForm, { board: board._id, title: "발표 소감", isActive: true });
    await insert(AltSheetRow, { board: board._id, form: form._id, _respondent: me._id, createdAt: day(4) });

    const base = { scope: "board", board: String(board._id) };
    expect(names(await list({ ...base, kind: "file" }))).toEqual(["발표 자료 (최종).pptx", "회의록.hwp"]);
    expect(names(await list({ ...base, q: "발표" }))).toEqual(["발표 소감", "발표 자료 (최종).pptx"]);
    expect(names(await list({ ...base, q: "(최종)" }))).toEqual(["발표 자료 (최종).pptx"]);
    expect(names(await list({ ...base, q: ".*" }))).toEqual([]);
    expect((await list({ ...base, kind: "everything" })).error).toMatchObject({ status: 400 });
    expect((await list({ ...base, before: "yesterday" })).error).toMatchObject({ status: 400 });
  });

  test("a file type shows only files of that type, from chats and posts alike, and can be searched within", async () => {
    await chatFile({ name: "발표 자료.pptx", at: day(6) });
    await chatFile({ name: "발표 사진.JPG", at: day(5) });
    await chatFile({ name: "자료 묶음.zip", at: day(4) });
    await insert(Post, { board: board._id, isActive: true, title: "안내", author: me._id, authorId: me.userId, createdAt: day(3), attachments: [{ type: "file", fileName: "안내문.pdf", key: "k/posts/a.pdf" }, { type: "file", fileName: "행사 사진.png", key: "k/posts/b.png" }] });
    const form = await insert(AltForm, { board: board._id, title: "발표 소감", isActive: true });
    await insert(AltSheetRow, { board: board._id, form: form._id, _respondent: me._id, createdAt: day(2) });

    const base = { scope: "board", board: String(board._id) };
    expect(names(await list({ ...base, kind: "image" }))).toEqual(["발표 사진.JPG", "행사 사진.png"]);
    expect(names(await list({ ...base, kind: "pdf" }))).toEqual(["안내문.pdf"]);
    expect(names(await list({ ...base, kind: "slide" }))).toEqual(["발표 자료.pptx"]);
    expect(names(await list({ ...base, kind: "other" }))).toEqual(["자료 묶음.zip"]);
    expect(names(await list({ ...base, kind: "sheet" }))).toEqual([]);
    expect(names(await list({ ...base, kind: "image", q: "행사" }))).toEqual(["행사 사진.png"]);
    const all = await list(base);
    expect(all.items.map((item) => item.fileType)).toEqual(["slide", "image", "other", "pdf", "image", undefined]);
    // 이미지에만 목록에 바로 보일 작은 그림 주소가 붙는다. 주소는 잠깐만 살아 있다.
    expect(all.items.map((item) => Boolean(item.thumbnailUrl))).toEqual([false, true, false, false, true, false]);
    expect(all.items[4].thumbnailUrl).toBe("signed:k/posts/b.png:900");
  });

  test("a search finds my matching responses on the first page, however many others I have", async () => {
    const wanted = await insert(AltForm, { board: board._id, title: "햇살겨울 캠프 신청", isActive: true });
    const other = await insert(AltForm, { board: board._id, title: "주간 돌아보기", isActive: true });
    for (let n = 1; n <= 6; n += 1) {
      await insert(AltSheetRow, { board: board._id, form: other._id, _respondent: me._id, createdAt: day(10 + n) });
    }
    await insert(AltSheetRow, { board: board._id, form: wanted._id, _respondent: me._id, createdAt: day(2) });
    await insert(AltSheetRow, { board: board._id, form: wanted._id, _respondent: me._id, createdAt: day(1) });

    const page = await list({ scope: "board", board: String(board._id), q: "햇살겨울", limit: "3" });
    expect(names(page)).toEqual(["햇살겨울 캠프 신청", "햇살겨울 캠프 신청"]);
    expect(new Set(page.items.map((item) => item.id)).size).toBe(2);
    expect(page.nextBefore).toBeNull();
    expect(names(await list({ scope: "board", board: String(board._id), q: "없는 제목" }))).toEqual([]);
  });

  test("pages follow one another without repeats or gaps", async () => {
    for (let n = 1; n <= 5; n += 1) await chatFile({ name: `파일 ${n}`, at: day(n) });
    const form = await insert(AltForm, { board: board._id, title: "응답", isActive: true });
    for (let n = 1; n <= 3; n += 1) {
      await insert(AltSheetRow, { board: board._id, form: form._id, _respondent: me._id, createdAt: new Date(day(n).getTime() + 1000) });
    }

    const seen = [];
    let before;
    for (let guard = 0; guard < 10; guard += 1) {
      const page = await list({ scope: "board", board: String(board._id), limit: "3", ...(before ? { before } : {}) });
      seen.push(...page.items.map((item) => item.id));
      if (!page.nextBefore) break;
      before = page.nextBefore;
    }
    expect(seen).toHaveLength(8);
    expect(new Set(seen).size).toBe(8);
  });
});

describe("board chat switched off", () => {
  test("its files leave every scope and cannot be linked", async () => {
    const file = await chatFile({ name: "채팅 파일.pdf", at: day(2) });
    await Board(academyId).collection.updateOne({ _id: board._id }, { $unset: { chatEnabled: "" } });
    expect(names(await list({ scope: "board", board: String(board._id) }))).toEqual([]);
    expect(names(await list({ scope: "all", school: String(school._id) }))).toEqual([]);
    expect((await list({ scope: "room", room: String(room._id) })).error).toMatchObject({ status: 403 });
    expect((await resolveMaterialFile({ academyId, user: me, features: ON, id: `chat:${file._id}` })).error).toMatchObject({ status: 403 });
  });
});

describe("room scope", () => {
  test("only that room's files, and only for a participant", async () => {
    await chatFile({ name: "방 파일.pdf", at: day(2), by: me });
    await insert(Post, { board: board._id, isActive: true, title: "글", author: me._id, authorId: me.userId, attachments: [{ type: "file", fileName: "글 첨부.pdf", key: "k/posts/c.pdf" }] });

    const page = await list({ scope: "room", room: String(room._id) });
    expect(names(page)).toEqual(["방 파일.pdf"]);
    expect(page.items[0]).toMatchObject({ mine: true, source: { boardName: "2학년 국어" } });
    expect((await list({ scope: "room", room: String(room._id) }, stranger)).error).toMatchObject({ status: 403 });
    expect((await list({ scope: "room", room: String(oid()) })).error).toMatchObject({ status: 404 });
  });

  test("a room outside boards needs academy chat", async () => {
    const direct = await insert(ChatRoom, { type: "direct", isActive: true, participants: [participant(me), participant(student)] });
    await chatFile({ inRoom: direct, name: "예산안.hwp", at: day(2) });
    const page = await list({ scope: "room", room: String(direct._id) });
    expect(page.items[0]).toMatchObject({ name: "예산안.hwp", source: { type: "chat", place: "채팅", title: "박하준" } });
    expect((await list({ scope: "room", room: String(direct._id) }, me, { board: true, chat: false })).error).toMatchObject({ status: 403 });
  });
});

describe("all scope", () => {
  test("gathers readable boards and my chats, and never Alter drafts", async () => {
    await chatFile({ name: "보드 채팅 파일.pdf", at: day(2) });
    const direct = await insert(ChatRoom, { type: "direct", isActive: true, participants: [participant(me), participant(student)] });
    await chatFile({ inRoom: direct, name: "개인 채팅 파일.pdf", at: day(3) });
    await insert(Post, { board: hiddenBoard._id, isActive: true, title: "교무", author: student._id, authorId: student.userId, attachments: [{ type: "file", fileName: "못 보는 보드 첨부.pdf", key: "k/posts/d.pdf" }] });

    // Alter 대화의 초안은 자료가 아니다(너무 많다). 저장해 글·활동이 된 것만 그 보드의 자료로 보인다.
    const talk = await insert(AlterConversation, { user: me._id, school: school._id, title: "감상문 피드백" });
    await insert(AlterMessage, { conversation: talk._id, role: "assistant", draft: { kind: "document", title: "감상문 피드백 초안" }, createdAt: day(4) });

    const query = { scope: "all", school: String(school._id) };
    const page = await list(query);
    expect(names(page)).toEqual(["개인 채팅 파일.pdf", "보드 채팅 파일.pdf"]);
    expect((await list({ ...query, kind: "alter" })).error).toMatchObject({ status: 400 });
    expect(names(await list(query, me, { board: true, chat: false }))).toEqual(["보드 채팅 파일.pdf"]);
    expect((await list({ scope: "all" })).error).toMatchObject({ status: 400, message: "SCHOOL_REQUIRED" });
    expect((await list({ scope: "somewhere" })).error).toMatchObject({ status: 400 });
  });
});

describe("a page is filled before it is returned", () => {
  test("items hidden from me do not leave a short page with more to load", async () => {
    // 최근 글 6건은 남의 비공개 글이라 걸러진다. 그 아래의 내가 볼 수 있는 파일 2건이 첫 쪽에 나와야 한다.
    for (let n = 1; n <= 6; n += 1) {
      await insert(Post, { board: board._id, isActive: true, isDraft: true, title: `비공개 ${n}`, author: student._id, authorId: student.userId, attachments: [{ type: "file", fileName: `숨김 ${n}.pdf`, key: `k/posts/h${n}.pdf` }], createdAt: day(10 + n) });
    }
    for (let n = 1; n <= 2; n += 1) {
      await insert(Post, { board: board._id, isActive: true, title: `안내 ${n}`, author: student._id, authorId: student.userId, attachments: [{ type: "file", fileName: `보임 ${n}.pdf`, key: `k/posts/v${n}.pdf` }], createdAt: day(n) });
    }
    const page = await list({ scope: "board", board: String(board._id), limit: "3" });
    expect(names(page)).toEqual(["보임 2.pdf", "보임 1.pdf"]);
    expect(page.nextBefore).toBeNull();
  });
});

describe("file links and hiding", () => {
  const link = (id, user = me, features = ON) => resolveMaterialFile({ academyId, user, features, id });

  test("a chat file goes to its uploader and to room participants while the message stands", async () => {
    const file = await chatFile({ name: "발표.pptx", at: day(2) });
    const gone = await chatFile({ name: "지운 것.pptx", at: day(3), deletedMessage: true });
    expect(await link(`chat:${file._id}`)).toEqual({ key: file.key, fileName: "발표.pptx" });
    expect((await link(`chat:${file._id}`, stranger)).error).toMatchObject({ status: 403 });
    expect((await link(`chat:${gone._id}`)).error).toMatchObject({ status: 403 });
    expect(await link(`chat:${gone._id}`, student)).toMatchObject({ fileName: "지운 것.pptx" });
    expect((await link(`chat:${file._id}`, me, { board: false, chat: true })).error).toMatchObject({ status: 403 });
  });

  test("a post attachment is resolved by its place in a readable post", async () => {
    const post = await insert(Post, {
      board: board._id,
      isActive: true,
      title: "안내",
      author: student._id,
      authorId: student.userId,
      attachments: [{ type: "link", url: "https://example.com" }, { type: "file", fileName: "안내.pdf", key: "k/posts/e.pdf" }],
    });
    const hidden = await insert(Post, { board: hiddenBoard._id, isActive: true, title: "교무", author: student._id, authorId: student.userId, attachments: [{ type: "file", fileName: "x.pdf", key: "k/posts/f.pdf" }] });
    expect(await link(`post:${post._id}:1`)).toEqual({ key: "k/posts/e.pdf", fileName: "안내.pdf" });
    expect((await link(`post:${post._id}:0`)).error).toMatchObject({ status: 404 });
    expect((await link(`post:${post._id}:9`)).error).toMatchObject({ status: 404 });
    expect((await link(`post:${hidden._id}:0`)).error).toMatchObject({ status: 403 });
  });

  test("malformed ids are refused", async () => {
    for (const id of ["", "chat", "chat:abc", "post:abc:0", `post:${oid()}:x`, `row:${oid()}`, `chat:${oid()}:1`]) {
      expect((await link(id)).error).toMatchObject({ status: 400 });
    }
    expect((await link(`chat:${oid()}`)).error).toMatchObject({ status: 404 });
  });

  test("only the uploader hides a chat file, and it then leaves the list", async () => {
    const file = await chatFile({ name: "내 파일.pdf", at: day(2), by: me });
    expect((await hideMaterialFile({ academyId, user: student, id: `chat:${file._id}` })).error).toMatchObject({ status: 403 });
    expect((await hideMaterialFile({ academyId, user: me, id: `post:${oid()}:0` })).error).toMatchObject({ status: 400 });
    expect(await hideMaterialFile({ academyId, user: me, id: `chat:${file._id}` })).toEqual({});
    expect(names(await list({ scope: "board", board: String(board._id) }))).toEqual([]);
    expect((await link(`chat:${file._id}`)).error).toMatchObject({ status: 404 });
  });
});

describe("searchPattern", () => {
  test("treats input as plain text and ignores empty or non-text input", () => {
    expect(searchPattern("  ")).toBeNull();
    expect(searchPattern(["a"])).toBeNull();
    expect(searchPattern("a.b").test("axb")).toBe(false);
    expect(searchPattern("A.B").test("xa.bx")).toBe(true);
  });
});
