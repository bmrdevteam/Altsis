/**
 * 홈페이지 글의 공유 링크(services/postPublicLink.js): 누가 켜고 끄는지, 로그인 없이 언제까지 열리는지 메모리 Mongo로 본다.
 * 보드 접근 판정은 자기 시험이 있으므로 흉내 낸다.
 */
jest.mock("../../src/services/boardAccess.js", () => ({
  boardAccess: async (academyId, board, user) => ({ allowed: !user.stranger, role: user.role, canRead: !user.stranger, canWrite: true }),
  boardAccessJudge: () => async () => ({}),
}));
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "files",
  fileS3: { getObject: ({ Key }) => ({ promise: async () => ({ Body: Buffer.from(`body of ${Key}`) }) }) },
  signUrl: () => ({}),
  signUrlForView: () => "",
}));

import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY as HOME } from "../../src/alter/eval/mongo.js";
import * as links from "../../src/controllers/postPublicLinks.js";
import { Academy, Board, Post } from "../../src/models/index.js";
import { PostPublicLink } from "../../src/models/PostPublicLink.js";
import { readSource } from "../../src/services/postSource.js";
import { call, oid, person } from "../helpers/packWorld.js";

const KEY = `${HOME}/posts/home-1.html`;
const file = { type: "file", fileName: "home.html", fileSize: 10, key: KEY };

/** 뿌리 DB의 학원 문서. 시험 환경의 Academy는 빈 객체라 이 파일에서만 채운다. */
const academy = { academyId: HOME, isActivated: true };
const beforeFind = Academy.findOne;
let board;
let teacher;
let post;
beforeAll(async () => {
  await startEvalMongo();
  await PostPublicLink(HOME).init();
  Academy.findOne = ({ academyId }) => ({ select: () => ({ lean: async () => (academyId === HOME ? academy : null) }) });
});
afterAll(async () => {
  Academy.findOne = beforeFind;
  await stopEvalMongo();
});

const makePost = async (fields = {}) => {
  const { insertedId } = await Post(HOME).collection.insertOne({
    board: board._id,
    author: teacher._id,
    title: "우리 반",
    content: "바다",
    isActive: true,
    isDraft: false,
    attachments: [file],
    docSource: readSource(HOME, { docSource: { mode: "site", key: KEY }, attachments: [file], content: "바다" }).docSource,
    ...fields,
  });
  return Post(HOME).findById(insertedId);
};
beforeEach(async () => {
  academy.isActivated = true;
  await Promise.all([Board, Post, PostPublicLink].map((model) => model(HOME).deleteMany({})));
  const { insertedId } = await Board(HOME).collection.insertOne({ name: "반", slug: "class", isActive: true, school: oid(), schoolId: "samplehs", schoolName: "시험학교" });
  board = await Board(HOME).findById(insertedId);
  teacher = Object.assign(person(HOME, "sample-teacher", "member"), { role: "teacher" });
  post = await makePost();
});

const ask = (handler, user = teacher, id = post._id) => call(handler, user, { params: { _id: String(id) } });
const visit = (token) => call(links.view, undefined, { params: { token } });

test("켠 링크는 로그인 없이 그 홈페이지를 열고, 다시 켜도 같은 주소다", async () => {
  expect((await ask(links.find)).body).toEqual({ token: null });
  const { status, body } = await ask(links.create);
  expect(status).toBe(200);
  expect(body.token).toMatch(new RegExp(`^${HOME}\\.[a-f0-9]{64}$`));
  expect((await ask(links.create)).body).toEqual(body);
  expect((await ask(links.find)).body).toEqual(body);
  expect((await visit(body.token)).status).toBe(200);
});

test("끄면 그 주소는 열리지 않고, 다시 켜면 새 주소다", async () => {
  const { token } = (await ask(links.create)).body;
  expect((await ask(links.remove)).body).toEqual({ token: null });
  expect((await visit(token)).status).toBe(404);
  expect((await ask(links.create)).body.token).not.toBe(token);
});

test.each([
  ["비공개로 돌리면", () => Post(HOME).updateOne({ _id: post._id }, { isDraft: true })],
  ["글을 지우면", () => Post(HOME).updateOne({ _id: post._id }, { isActive: false })],
  ["보드를 지우면", () => Board(HOME).updateOne({ _id: board._id }, { isActive: false })],
  ["홈페이지가 아니게 되면", () => Post(HOME).updateOne({ _id: post._id }, { $unset: { docSource: 1 } })],
])("%s 켜 둔 링크도 열리지 않는다", async (name, change) => {
  const { token } = (await ask(links.create)).body;
  await change();
  expect((await visit(token)).status).toBe(404);
});

test("학원을 끄면 켜 둔 링크가 닫히고, 다시 켜면 같은 주소로 열린다", async () => {
  const { token } = (await ask(links.create)).body;
  academy.isActivated = false;
  expect((await visit(token)).status).toBe(404);
  academy.isActivated = true;
  expect((await visit(token)).status).toBe(200);
});

test("학생은 자기 글이어도, 다른 교사는 남의 글이어서 켤 수 없다", async () => {
  const student = Object.assign(person(HOME, "sample-student", "member"), { role: "student" });
  const own = await makePost({ author: student._id });
  const other = Object.assign(person(HOME, "sample-other", "member"), { role: "teacher" });
  expect((await ask(links.create, student, own._id)).status).toBe(403);
  expect((await ask(links.create, other)).status).toBe(403);
  expect((await ask(links.find, other)).status).toBe(403);
  expect((await ask(links.create, { ...teacher, stranger: true })).status).toBe(403);
  expect(await PostPublicLink(HOME).countDocuments({})).toBe(0);
});

test("비공개 글과 홈페이지가 아닌 글은 켤 수 없다", async () => {
  const draft = await makePost({ isDraft: true });
  const plain = await makePost({ docSource: undefined, attachments: [] });
  expect(await ask(links.create, teacher, draft._id)).toMatchObject({ status: 409, body: { code: "SHARE_ONLY_PUBLIC_SITE" } });
  expect((await ask(links.create, teacher, plain._id)).status).toBe(409);
});

test.each(["", "아무거나", `${HOME}.${"0".repeat(64)}`, `constructor.${"0".repeat(64)}`, `root.${"0".repeat(64)}`])("없는 주소(%s)는 404", async (token) => {
  expect((await visit(token)).status).toBe(404);
});
