/**
 * 글 첨부 내려받기 링크: 키만으로 발급하지 않고, 그 파일을 첨부로 가진 글을 읽을 수 있는 사람에게만 발급한다.
 * 보드 접근 판정(services/boardAccess.js)은 자기 시험이 있으므로 이름으로 흉내 낸다. 메모리 Mongo로 실제 조회를 본다.
 */
import mongoose from "mongoose";
import { Board, Post } from "../../src/models/index.js";
import { canSignPostFile } from "../../src/services/postFileAccess.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("../../src/services/boardAccess.js", () => {
  const judge = async (board) => {
    const canRead = !String(board.name).startsWith("[못 봄]");
    return { allowed: canRead, role: canRead ? "teacher" : null, canRead, canWrite: false };
  };
  return { boardAccess: (academyId, board) => judge(board), boardAccessJudge: () => judge };
});

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const reader = { _id: oid(), userId: "reader", userName: "읽는 사람", auth: "member", academyId };
const author = { _id: oid(), userId: "author", userName: "쓴 사람", auth: "member", academyId };

const insert = async (Model, doc) => {
  const full = { _id: oid(), createdAt: new Date(), ...doc };
  await Model(academyId).collection.insertOne(full);
  return full;
};
const post = (board, key, extra = {}) =>
  insert(Post, {
    board: board._id,
    isActive: true,
    title: "글",
    author: author._id,
    authorId: author.userId,
    attachments: [{ type: "file", fileName: "a.pdf", key }],
    ...extra,
  });

let openBoard;
let closedBoard;

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all([Board, Post].map((Model) => Model(academyId).deleteMany({})));
  openBoard = await insert(Board, { name: "2학년 국어", slug: "open", isActive: true });
  closedBoard = await insert(Board, { name: "[못 봄] 교무", slug: "closed", isActive: true });
});

describe("canSignPostFile", () => {
  test("a file in a post I can read is signed", async () => {
    await post(openBoard, "eval/posts/open.pdf");
    expect(await canSignPostFile(reader, "eval/posts/open.pdf")).toBe(true);
  });

  test("a key that no post holds is not signed", async () => {
    expect(await canSignPostFile(reader, "eval/posts/unknown.pdf")).toBe(false);
  });

  test("a file in a board I cannot read, a deleted post or a deleted board is not signed", async () => {
    await post(closedBoard, "eval/posts/closed.pdf");
    await post(openBoard, "eval/posts/deleted.pdf", { isActive: false });
    const gone = await insert(Board, { name: "지운 보드", slug: "gone", isActive: false });
    await post(gone, "eval/posts/gone.pdf");
    expect(await canSignPostFile(reader, "eval/posts/closed.pdf")).toBe(false);
    expect(await canSignPostFile(reader, "eval/posts/deleted.pdf")).toBe(false);
    expect(await canSignPostFile(reader, "eval/posts/gone.pdf")).toBe(false);
  });

  test("another person's private draft and a post for chosen readers are not signed for others", async () => {
    await post(openBoard, "eval/posts/draft.pdf", { isDraft: true });
    await post(openBoard, "eval/posts/chosen.pdf", { permissionRead: { users: [{ userId: "someone-else" }] } });
    expect(await canSignPostFile(reader, "eval/posts/draft.pdf")).toBe(false);
    expect(await canSignPostFile(reader, "eval/posts/chosen.pdf")).toBe(false);
    expect(await canSignPostFile(author, "eval/posts/draft.pdf")).toBe(true);
    expect(await canSignPostFile(author, "eval/posts/chosen.pdf")).toBe(true);
  });

  test("a copied post I can read is enough even when the original is closed to me", async () => {
    await post(closedBoard, "eval/posts/shared.pdf");
    await post(openBoard, "eval/posts/shared.pdf");
    expect(await canSignPostFile(reader, "eval/posts/shared.pdf")).toBe(true);
  });

  test("input that is not a key is refused without a lookup", async () => {
    expect(await canSignPostFile(reader, ["eval/posts/open.pdf"])).toBe(false);
    expect(await canSignPostFile(reader, "")).toBe(false);
    expect(await canSignPostFile(null, "eval/posts/open.pdf")).toBe(false);
  });
});
