/**
 * 파일이 원본인 글(시트·발표·홈페이지, services/postSource.js): 원본 파일과 뽑은 글이 늘 짝이 맞는지 메모리 Mongo로 본다.
 * 보드 접근 판정은 자기 시험이 있으므로 흉내 낸다.
 */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false, sendAutoNotification: async () => [] }));
jest.mock("../../src/services/boardAccess.js", () => {
  const judge = async (board, user) => ({ allowed: !user.stranger, role: "teacher", canRead: !user.stranger, canWrite: !user.stranger });
  return { boardAccess: (academyId, board, user) => judge(board, user), boardAccessJudge: (academyId, user) => (board) => judge(board, user) };
});
// jest.config의 resetMocks가 jest.fn 구현을 지우므로 보통 함수와 호출 기록을 쓴다
const mockReadKeys = [];
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "files",
  fileS3: {
    getObject: ({ Key }) => {
      mockReadKeys.push(Key);
      return { promise: async () => ({ Body: Buffer.from("PK-sheet") }) };
    },
  },
  signUrl: () => ({}),
  signUrlForView: () => "",
}));

import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY as HOME } from "../../src/alter/eval/mongo.js";
import { Board, Post } from "../../src/models/index.js";
import * as posts from "../../src/controllers/posts.js";
import { exportBoardPost, importBoardPost } from "../../src/services/templateConverter/boardPost.js";
import { call, oid, person } from "../helpers/packWorld.js";

const KEY = `${HOME}/posts/plan-1.xlsx`;
const NEXT_KEY = `${HOME}/posts/plan-2.xlsx`;
const fileOf = (key) => ({ type: "file", fileName: "예산.xlsx", fileSize: 10, key });
const TEXT = "## 예산\n\n| 항목 | 금액 |\n| --- | --- |\n| 간식 | 3000 |";

let board;
let writer;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  mockReadKeys.length = 0;
  await Promise.all([Board, Post].map((model) => model(HOME).deleteMany({})));
  const { insertedId } = await Board(HOME).collection.insertOne({ name: "교무", slug: "staff", isActive: true, school: oid(), schoolId: "samplehs", schoolName: "시험학교" });
  board = await Board(HOME).findById(insertedId);
  writer = person(HOME, "sample-writer", "member");
});

const makeSheet = (body = {}) =>
  call(posts.create, writer, {
    body: { board: String(board._id), title: "예산", content: TEXT, attachments: [fileOf(KEY)], docSource: { mode: "sheet", key: KEY }, ...body },
  });
const read = (id, user = writer) => call(posts.find, user, { params: { _id: id } });
const edit = (id, body) => call(posts.update, writer, { params: { _id: id }, body });

test("저장한 시트 글을 다시 열면 원본이 함께 온다", async () => {
  const { status, body } = await makeSheet();
  expect(status).toBe(200);
  expect((await read(body.post._id)).body.post.docSource).toMatchObject({ mode: "sheet", key: KEY });
});

test("그림만 있어 뽑은 글이 비어도 저장하고, 고쳐서 비우면 옛 글이 남지 않는다", async () => {
  const empty = await makeSheet({ content: "" });
  expect(empty.status).toBe(200);
  expect((await read(empty.body.post._id)).body.post.docSource).toMatchObject({ key: KEY });

  const { body } = await makeSheet();
  const saved = await edit(body.post._id, { title: "예산", content: "", attachments: [fileOf(NEXT_KEY)], docSource: { mode: "sheet", key: NEXT_KEY } });
  expect(saved.status).toBe(200);
  const after = await Post(HOME).findById(body.post._id).lean();
  expect(after.content).toBe("");
  expect((await read(body.post._id)).body.post.docSource).toMatchObject({ key: NEXT_KEY });
});

test("원본이 없는 글은 비어 있을 수 없다", async () => {
  expect((await makeSheet({ content: "", docSource: undefined, attachments: [] })).status).toBe(400);
  const { body } = await makeSheet({ docSource: undefined, attachments: [] });
  await edit(body.post._id, { title: "예산", content: "" });
  expect((await Post(HOME).findById(body.post._id).lean()).content).toBe(TEXT);
});

test.each([
  ["첨부에 없는 키", { docSource: { mode: "sheet", key: NEXT_KEY } }],
  ["모르는 모드", { docSource: { mode: "movie", key: KEY } }],
  ["다른 확장자", { attachments: [{ ...fileOf(KEY), fileName: "예산.pdf" }] }],
  ["다른 학원의 파일", { attachments: [fileOf("other/posts/a.xlsx")], docSource: { mode: "sheet", key: "other/posts/a.xlsx" } }],
])("%s는 원본으로 받지 않는다", async (_name, body) => {
  expect((await makeSheet(body)).status).toBe(400);
});

test("발표는 파워포인트 파일이 원본이다", async () => {
  const key = `${HOME}/posts/talk-1.pptx`;
  const body = { attachments: [{ ...fileOf(key), fileName: "소개.pptx" }], docSource: { mode: "slides", key } };
  const saved = await makeSheet(body);
  expect(saved.status).toBe(200);
  expect((await read(saved.body.post._id)).body.post.docSource).toMatchObject({ mode: "slides", key });
  expect((await makeSheet({ ...body, attachments: [{ ...fileOf(key), fileName: "소개.xlsx" }] })).status).toBe(400);
});

test.each(["가정통신문.hwp", "가정통신문.hwpx"])("한글은 한글 파일이 원본이다: %s", async (fileName) => {
  const key = `${HOME}/posts/letter-1.${fileName.split(".").pop()}`;
  const body = { attachments: [{ ...fileOf(key), fileName }], docSource: { mode: "hwp", key } };
  const saved = await makeSheet(body);
  expect(saved.status).toBe(200);
  expect((await read(saved.body.post._id)).body.post.docSource).toMatchObject({ mode: "hwp", key });
  expect((await makeSheet({ ...body, attachments: [{ ...fileOf(key), fileName: "가정통신문.docx" }] })).status).toBe(400);
});

test("새 파일로 고치면 원본이 바뀌고 고친 횟수가 오른다", async () => {
  const id = (await makeSheet()).body.post._id;
  const saved = await edit(id, { content: TEXT, attachments: [fileOf(NEXT_KEY)], docSource: { mode: "sheet", key: NEXT_KEY } });
  expect(saved.status).toBe(200);
  expect(saved.body.post).toMatchObject({ revision: 1, docSource: { key: NEXT_KEY } });
});

test("제목·공개 여부는 원본 없이도 바꾼다", async () => {
  const id = (await makeSheet()).body.post._id;
  expect((await edit(id, { title: "새 예산", isDraft: false })).status).toBe(200);
  expect((await read(id)).body.post).toMatchObject({ title: "새 예산", docSource: { key: KEY } });
});

test("원본을 모르는 고치기가 글이나 원본 파일을 바꾸려 하면 막는다", async () => {
  const id = (await makeSheet()).body.post._id;
  for (const body of [{ content: "바꾼 글" }, { attachments: [] }]) {
    expect(await edit(id, body)).toMatchObject({ status: 409, body: { code: "DOC_HAS_SOURCE" } });
  }
  expect((await read(id)).body.post).toMatchObject({ content: TEXT, docSource: { key: KEY } });
});

test("원본을 떼겠다고 하면 글로 남는다", async () => {
  const id = (await makeSheet()).body.post._id;
  expect((await edit(id, { content: "글만", attachments: [], docSource: null })).status).toBe(200);
  expect((await read(id)).body.post.docSource).toBeUndefined();
});

test("원본을 모르는 서버가 글을 바꿔 두었으면 바뀐 글을 보인다", async () => {
  const id = (await makeSheet()).body.post._id;
  await Post(HOME).collection.updateOne({ content: TEXT }, { $set: { content: "예전 서버가 고친 글" } });
  const { post } = (await read(id)).body;
  expect(post.docSource).toBeUndefined();
  expect((await edit(id, { content: "다시 고친 글" })).status).toBe(200);
});

test("원본 파일은 글을 읽을 수 있는 사람만 받는다", async () => {
  const id = (await makeSheet({ isDraft: false })).body.post._id;
  expect((await call(posts.findSource, { ...person(HOME, "sample-out", "member"), stranger: true }, { params: { _id: id } })).status).toBe(403);
  expect(mockReadKeys).toEqual([]);
  expect((await call(posts.findSource, writer, { params: { _id: id } })).status).toBe(200);
  expect(mockReadKeys).toEqual([KEY]);
});

test("복제한 글도 시트로 열린다", async () => {
  const id = (await makeSheet()).body.post._id;
  const copy = (await call(posts.duplicate, writer, { params: { _id: id } })).body.post;
  expect((await read(copy._id)).body.post).toMatchObject({ isDraft: true, docSource: { key: KEY } });
});

test("보드 복제는 원본을 옮기고, 템플릿은 글만 옮긴다", async () => {
  const { post } = (await makeSheet()).body;
  expect(importBoardPost(exportBoardPost(post, "clone"), { trusted: true }).docSource).toMatchObject({ key: KEY });
  const shared = importBoardPost(exportBoardPost(post, "template"));
  expect(shared.docSource).toBeUndefined();
  expect(shared.content).toBe(TEXT);
});

test("홈페이지로 만든 글은 HTML 파일이 원본이고, 모드와 파일이 어긋나면 받지 않는다", async () => {
  const key = `${HOME}/posts/page-1.html`;
  const page = { content: "# 소개", attachments: [{ ...fileOf(key), fileName: "소개.html" }], docSource: { mode: "site", key } };
  const { status, body } = await makeSheet(page);
  expect(status).toBe(200);
  expect((await read(body.post._id)).body.post.docSource).toMatchObject({ mode: "site", key });
  expect((await makeSheet({ ...page, docSource: { mode: "sheet", key } })).status).toBe(400);
});

test("목록은 이어 읽어 끝까지 받는다: 고정 글이 앞에 서고, 겹치거나 빠지는 글이 없다(#3224)", async () => {
  const at = new Date("2027-01-01T00:00:00Z"); // 템플릿으로 한꺼번에 만든 글처럼 시각이 모두 같다
  await Post(HOME).collection.insertMany(
    Array.from({ length: 25 }, (_, i) => ({ board: board._id, title: `글 ${i}`, content: "", author: writer._id, isActive: true, isDraft: false, isPinned: i === 24, createdAt: at }))
  );
  const page = async (skip) => (await call(posts.find, writer, { query: { board: String(board._id), limit: "10", skip: String(skip) } })).body;
  const pages = [await page(0), await page(10), await page(20)];
  expect(pages.map((one) => [one.posts.length, one.hasMore])).toEqual([[10, true], [10, true], [5, false]]);
  expect(pages[0].posts[0].title).toBe("글 24");
  expect(new Set(pages.flatMap((one) => one.posts.map((post) => String(post._id)))).size).toBe(25);
});
