/**
 * 「불러오기」가 고를 내 활동 응답 목록(#2386). 메모리 Mongo로 실제 조회 경로를 본다.
 * 보드 접근·보드 목록·양식 구성원 판정은 각자 시험이 있으므로 이름으로 흉내 낸다.
 */
import mongoose from "mongoose";
import { AltForm, AltSheetRow, Board, School } from "../../src/models/index.js";
import { listMyResponses } from "../../src/services/myResponses.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

jest.mock("../../src/services/boardAccess.js", () => {
  const judge = async (board) => {
    const canRead = !String(board.name).startsWith("[못 봄]");
    return { allowed: canRead, role: canRead ? "teacher" : null, canRead, canWrite: false };
  };
  return { boardAccess: (academyId, board) => judge(board), boardAccessJudge: () => judge };
});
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
const at = (n) => new Date(Date.UTC(2026, 10, 1) + n * 60000);
const ON = { board: true, chat: true };
const me = { _id: oid(), userId: "teacher1", userName: "조은길", auth: "member", academyId };
const student = { _id: oid(), userId: "student1", userName: "박하준", auth: "member", academyId };

const insert = async (Model, doc) => {
  const full = { _id: oid(), createdAt: at(0), ...doc };
  await Model(academyId).collection.insertOne(full);
  return full;
};
const FIELDS = [
  { _id: "t", type: "text", label: "제목" },
  { _id: "b", type: "richText", label: "기안문" },
];
const list = (query, features = ON) => listMyResponses({ academyId, user: me, features, query });
const titles = (page) => page.items.map((item) => item.title);

let school;
let board;
let otherBoard;
let form;
const respond = (data, n, extra = {}) =>
  insert(AltSheetRow, { board: board._id, form: form._id, _respondent: me._id, data, createdAt: at(n), ...extra });

beforeAll(async () => {
  await startEvalMongo();
});
afterAll(async () => {
  await stopEvalMongo();
});
beforeEach(async () => {
  for (const Model of [AltForm, AltSheetRow, Board, School]) await Model(academyId).collection.deleteMany({});
  school = await insert(School, { schoolId: "s1", schoolName: "시험용 햇살중학교" });
  board = await insert(Board, { school: school._id, name: "교무 보드", slug: "a", isActive: true });
  otherBoard = await insert(Board, { school: school._id, name: "행정 보드", slug: "b", isActive: true });
  form = await insert(AltForm, { board: board._id, title: "결재 시스템", isActive: true, fields: FIELDS });
});

test("each response carries its own title, so same-form responses can be told apart", async () => {
  await respond({ t: "겨울 캠프 지출 품의", b: "<p>버스 대절</p>" }, 3);
  await respond({ t: "교실 공사 품의" }, 2);
  await respond({}, 1);
  const page = await list({ scope: "board", board: String(board._id) });
  expect(titles(page)).toEqual(["겨울 캠프 지출 품의", "교실 공사 품의", ""]);
  expect(page.items[0]).toMatchObject({ formId: String(form._id), formTitle: "결재 시스템", boardName: "교무 보드" });
  expect(page.nextBefore).toBeNull();
  expect(JSON.stringify(page.items)).not.toMatch(/버스 대절/);
});

test("only my submitted responses to live forms I belong to, on boards in scope", async () => {
  await respond({ t: "내 것" }, 9);
  await respond({ t: "임시 저장" }, 8, { isDraft: true });
  await respond({ t: "지운 응답" }, 7, { isActive: false });
  await respond({ t: "남의 것" }, 6, { _respondent: student._id });
  const closed = await insert(AltForm, { board: board._id, title: "지운 양식", isActive: false, fields: FIELDS });
  const outside = await insert(AltForm, { board: board._id, title: "[비구성원] 양식", isActive: true, fields: FIELDS });
  await respond({ t: "지운 양식의 것" }, 5, { form: closed._id });
  await respond({ t: "구성원이 아닌 양식의 것" }, 4, { form: outside._id });
  const elsewhere = await insert(AltForm, { board: otherBoard._id, title: "지출 결의", isActive: true, fields: FIELDS });
  await respond({ t: "다른 보드의 것" }, 3, { board: otherBoard._id, form: elsewhere._id });

  expect(titles(await list({ scope: "board", board: String(board._id) }))).toEqual(["내 것"]);
  expect(titles(await list({ scope: "all", school: String(school._id) }))).toEqual(["내 것", "다른 보드의 것"]);
});

test("a search looks in the title, the body and the form name; every word must match", async () => {
  await respond({ t: "겨울 캠프 지출 품의", b: "<p>1. <b>예산계획</b>: 버스 대절</p>" }, 3);
  await respond({ t: "교실 공사 품의", b: "<p>바닥 교체</p>" }, 2);
  const base = { scope: "board", board: String(board._id) };
  expect(titles(await list({ ...base, q: "버스" }))).toEqual(["겨울 캠프 지출 품의"]);
  expect(titles(await list({ ...base, q: "예산계획" }))).toEqual(["겨울 캠프 지출 품의"]);
  expect(titles(await list({ ...base, q: "품의 바닥" }))).toEqual(["교실 공사 품의"]);
  expect(titles(await list({ ...base, q: "결재" }))).toHaveLength(2);
  expect(titles(await list({ ...base, q: "없는 말" }))).toEqual([]);
  expect(titles(await list({ ...base, q: "<p>" }))).toEqual([]);
});

test("a match far down my responses is found on the first page", async () => {
  for (let n = 0; n < 120; n += 1) await respond({ t: `주간 보고 ${n}` }, 1000 + n);
  await respond({ t: "오래된 겨울 캠프 품의" }, 1);
  const page = await list({ scope: "board", board: String(board._id), q: "캠프", limit: "5" });
  expect(titles(page)).toEqual(["오래된 겨울 캠프 품의"]);
  expect(page.nextBefore).toBeNull();
});

test("pages follow one another without repeats or gaps, with and without a search", async () => {
  for (let n = 0; n < 130; n += 1) await respond({ t: n % 2 ? `홀 ${n}` : `짝 ${n}` }, n);
  const walk = async (extra) => {
    const seen = [];
    let before;
    for (let guard = 0; guard < 40; guard += 1) {
      const page = await list({ scope: "board", board: String(board._id), limit: "20", ...extra, ...(before ? { before } : {}) });
      seen.push(...page.items.map((item) => item.id));
      if (!page.nextBefore) break;
      before = page.nextBefore;
    }
    return seen;
  };
  const everything = await walk({});
  expect(everything).toHaveLength(130);
  expect(new Set(everything).size).toBe(130);
  const odd = await walk({ q: "홀" });
  expect(odd).toHaveLength(65);
  expect(new Set(odd).size).toBe(65);
});

test("scope and feature rules are those of the materials list", async () => {
  const hidden = await insert(Board, { school: school._id, name: "[못 봄] 보드", slug: "h", isActive: true });
  expect((await list({ scope: "board", board: String(hidden._id) })).error).toMatchObject({ status: 403 });
  expect((await list({ scope: "board", board: String(board._id) }, { board: false, chat: true })).error).toMatchObject({ status: 403 });
  expect((await list({ scope: "room", room: String(oid()) })).error).toMatchObject({ status: 400 });
  expect((await list({ scope: "board", board: String(board._id), before: "yesterday" })).error).toMatchObject({ status: 400 });
});
