/**
 * 글에 적힌 파일 키는 그 파일을 열 근거가 된다(services/postFileAccess.js). 그래서 글을 저장할 때 새로 들어온 키가
 * 이 사람이 쓸 수 있는 파일인지 본다. 글 만들기·고치기 API와 설문 응답 조회를 메모리 Mongo로 확인한다.
 */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false, sendAutoNotification: async () => [] }));
jest.mock("../../src/services/boardAccess.js", () => {
  const judge = async (board) => {
    const open = !String(board.name).startsWith("[못 봄]");
    return { allowed: open, role: open ? "teacher" : null, canRead: open, canWrite: open };
  };
  return { boardAccess: (academyId, board) => judge(board), boardAccessJudge: () => judge };
});
jest.mock("../../src/_s3/fileBucket.js", () => ({
  fileBucket: "files",
  fileS3: {},
  signUrl: (key) => ({ preSignedUrl: `signed:${key}`, expiryDate: null }),
  signUrlForView: (key) => `view:${key}`,
}));

import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY as HOME } from "../../src/alter/eval/mongo.js";
import { Board, Post, SurveyResponse } from "../../src/models/index.js";
import * as posts from "../../src/controllers/posts.js";
import * as surveyResponses from "../../src/controllers/surveyResponses.js";
import { canSignPostFile } from "../../src/services/postFileAccess.js";
import { call, oid, person } from "../helpers/packWorld.js";

const file = (key) => ({ type: "file", fileName: "a.pdf", fileSize: 1, key });
const survey = (key) => ({ title: "설문", questions: [{ id: "q1", type: "fileUpload", title: "질문", attachments: [{ fileName: "a.pdf", key }] }] });

let me;
let author;
let openBoard;
let closedBoard;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all([Board, Post, SurveyResponse].map((model) => model(HOME).deleteMany({})));
  me = person(HOME, "sample-me", "member");
  author = person(HOME, "sample-author", "member");
  const board = (name, slug) => Board(HOME).create({ school: oid(), schoolId: "sample-school", schoolName: "시험학교", name, slug, creator: author._id });
  openBoard = await board("[시험] 보드", "open");
  closedBoard = await board("[못 봄] 보드", "closed");
});

const create = (body, user = me) => call(posts.create, user, { body: { board: String(openBoard._id), title: "글", content: "본문", ...body } });
const update = (id, body, user = me) => call(posts.update, user, { params: { _id: String(id) }, body });
const stored = (board, extra) =>
  Post(HOME).create({ board: board._id, author: author._id, authorId: author.userId, authorName: author.userName, title: "남의 글", content: "본문", isDraft: false, ...extra });

describe("글 첨부", () => {
  test("방금 올린 파일, 내 글의 파일, 읽을 수 있는 글의 파일은 적을 수 있다", async () => {
    await stored(openBoard, { attachments: [file(`${HOME}/posts/open.pdf`)] });
    const { status, body } = await create({ attachments: [file(`${HOME}/posts/new.pdf`), file(`${HOME}/posts/open.pdf`), { type: "link", url: "https://example.com", fileName: "링크" }] });
    expect(status).toBe(200);
    await Post(HOME).updateOne({ _id: body.post._id }, { $set: { isActive: false } }); // 지운 내 글의 파일도 다시 쓸 수 있다
    expect((await create({ attachments: [file(`${HOME}/posts/new.pdf`)] })).status).toBe(200);
  });

  test.each([
    ["다른 학원의 파일", "other/posts/1.pdf"],
    ["다른 폴더의 파일", `${HOME}/archive/1.pdf`],
    ["위로 올라가는 경로", `${HOME}/posts/../archive/1.pdf`],
    ["글자가 아닌 값", { $ne: null }],
    ["읽을 수 없는 글의 파일", `${HOME}/posts/closed.pdf`],
  ])("만들 때도 고칠 때도 거절한다: %s", async (_name, key) => {
    await stored(closedBoard, { attachments: [file(`${HOME}/posts/closed.pdf`)] });
    expect((await create({ attachments: [file(key)] })).status).toBe(400);
    const { body } = await create({});
    expect((await update(body.post._id, { attachments: [file(key)] })).status).toBe(400);
    expect((await Post(HOME).findById(body.post._id).lean()).attachments).toEqual([]);
    expect(await canSignPostFile(me, `${HOME}/posts/closed.pdf`)).toBe(false);
  });

  test("전에 저장된 키는 그대로 둔 채 다른 칸을 고칠 수 있다", async () => {
    const old = await stored(openBoard, { author: me._id, attachments: [file("other/posts/old.pdf")] });
    const { status, body } = await update(old._id, { title: "새 제목", attachments: [file("other/posts/old.pdf"), file(`${HOME}/posts/new.pdf`)] });
    expect(status).toBe(200);
    expect(body.post).toMatchObject({ title: "새 제목" });
    expect(await canSignPostFile(me, "other/posts/old.pdf")).toBe(false);
  });
});

describe("설문", () => {
  test("질문 첨부에도 쓸 수 없는 파일은 거절한다", async () => {
    await stored(closedBoard, { postType: "survey", surveys: [survey(`${HOME}/survey/closed.pdf`)] });
    await SurveyResponse(HOME).collection.insertOne({ _id: oid(), respondent: author._id, answers: [{ questionId: "q1", files: [{ key: `${HOME}/survey/answer.pdf` }] }] });
    expect((await create({ surveys: [survey(`${HOME}/survey/new.pdf`)] })).status).toBe(200);
    for (const key of ["other/survey/1.pdf", `${HOME}/survey/closed.pdf`, `${HOME}/survey/answer.pdf`]) {
      expect((await create({ surveys: [survey(key)] })).status).toBe(400);
    }
  });

  test("응답에 담긴 파일은 이 학원의 설문 파일에만 주소를 붙인다", async () => {
    const post = await stored(openBoard, { postType: "survey", surveys: [survey(`${HOME}/survey/q.pdf`)] });
    const files = [{ fileName: "a.pdf", key: `${HOME}/survey/mine.pdf` }, { fileName: "b.pdf", key: "other/survey/1.pdf" }];
    await SurveyResponse(HOME).collection.insertOne({ _id: oid(), post: post._id, surveyId: post.surveys[0]._id, respondent: me._id, answers: [{ questionId: "q1", files }] });
    const { body } = await call(surveyResponses.findMy, me, { query: { post: String(post._id), surveyId: String(post.surveys[0]._id) } });
    expect(body.surveyResponse.answers[0].files.map((one) => one.preSignedUrl)).toEqual([`signed:${HOME}/survey/mine.pdf`, undefined]);
  });
});
