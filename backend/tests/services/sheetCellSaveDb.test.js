/** 시트의 여러 칸 저장(PUT /alt-sheet-rows/cells)을 실제 컨트롤러와 메모리 Mongo로 본다. */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheetRow, Board } from "../../src/models/index.js";
import * as sheetRows from "../../src/controllers/altSheetRows.js";
import { MAX_CELL_CHANGES } from "../../src/services/sheetCellSave.js";

const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value));
const person = (userId) => ({ _id: oid(), academyId: EVAL_ACADEMY, userId, userName: userId, auth: "member", schools: [] });

let owner;
let form;
let rows;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  owner = person("sample-owner");
  const board = await Board(EVAL_ACADEMY).create({ school: oid(), schoolId: "sample-school", schoolName: "시험학교", name: "[시험] 보드", slug: `b-${oid()}`, creator: owner._id });
  form = await AltForm(EVAL_ACADEMY).create({
    board: board._id,
    school: board.school,
    sheet: oid(),
    title: "[시험] 활동",
    creator: owner._id,
    fields: [
      { _id: "topic", label: "주제", type: "text" },
      { _id: "area", label: "영역", type: "select", options: ["과학", "사회"] },
      { _id: "point", label: "점수", type: "number" },
      { _id: "day", label: "시작일", type: "date" },
      { _id: "sign", label: "서명", type: "signature" },
    ],
  });
  rows = await AltSheetRow(EVAL_ACADEMY).create(
    [{ topic: "하천", area: "과학", point: "7" }, { topic: "급식" }, {}].map((data, i) => ({
      sheet: form.sheet, form: form._id, board: board._id, data, _submittedAt: i < 2 ? new Date("2026-10-02") : undefined,
    }))
  );
});

const put = async (changes, user = owner, formId = form._id) => {
  const res = httpMocks.createResponse();
  await sheetRows.updateCells({ user, body: { form: String(formId), changes }, params: {}, query: {} }, res);
  return { status: res._getStatusCode(), body: plain(res._getData()) };
};
const cell = (i, field, value, base) => ({ row: String(rows[i]._id), field, value, base });
const stored = async (i) => plain(await AltSheetRow(EVAL_ACADEMY).findById(rows[i]._id).lean());

test("여러 응답의 칸을 한 번에 저장하고, 빈 행은 그때 제출로 센다", async () => {
  const { status, body } = await put([
    cell(0, "topic", "새 하천", "하천"),
    cell(0, "point", 9, 7), // 글자로 저장된 옛 숫자도 같은 값으로 본다
    cell(1, "area", "사회", null),
    cell(2, "day", "2026-10-05", ""),
  ]);
  expect(status).toBe(200);
  expect(body).toMatchObject({ conflicts: [], invalid: [] });
  expect(body.saved).toHaveLength(4);
  expect((await stored(0)).data).toMatchObject({ topic: "새 하천", area: "과학", point: 9 });
  expect((await stored(1)).data).toMatchObject({ topic: "급식", area: "사회" });
  expect((await stored(2))._submittedAt).toBeTruthy();
});

test("남이 먼저 고친 칸은 덮어쓰지 않고 지금 값을 알려 주며, 나머지는 저장한다", async () => {
  const { body } = await put([cell(0, "topic", "내 값", "옛 값"), cell(1, "topic", "새 급식", "급식")]);
  expect(body.conflicts).toEqual([{ row: String(rows[0]._id), field: "topic", value: "하천" }]);
  expect(body.saved).toEqual([{ row: String(rows[1]._id), field: "topic", value: "새 급식" }]);
  expect((await stored(0)).data.topic).toBe("하천");
});

test("읽고 쓰는 사이에 바뀐 칸도 덮어쓰지 않는다", async () => {
  const Row = AltSheetRow(EVAL_ACADEMY);
  const write = Row.bulkWrite.bind(Row);
  const spy = jest.spyOn(Row, "bulkWrite").mockImplementationOnce(async (...args) => {
    await Row.updateOne({ _id: rows[0]._id }, { $set: { "data.topic": "끼어든 값" } });
    return write(...args);
  });
  const { body } = await put([cell(0, "topic", "내 값", "하천"), cell(1, "topic", "새 급식", "급식")]);
  spy.mockRestore();
  expect(body.conflicts).toEqual([{ row: String(rows[0]._id), field: "topic", value: "끼어든 값" }]);
  expect(body.saved).toHaveLength(1);
});

test("문서 보기에서 같은 응답을 저장하던 사람은 충돌을 알게 된다", async () => {
  const opened = await AltSheetRow(EVAL_ACADEMY).findById(rows[0]._id);
  await put([cell(0, "topic", "시트 값", "하천")]);
  opened.data.set("topic", "문서 값");
  await expect(opened.save()).rejects.toMatchObject({ name: "VersionError" });
});

test("못 넣는 값·항목은 까닭과 함께 돌려주고, 지워진 응답은 gone으로 알린다", async () => {
  await AltSheetRow(EVAL_ACADEMY).updateOne({ _id: rows[2]._id }, { $set: { isActive: false } });
  const { body } = await put([
    cell(0, "area", "체육", "과학"),
    cell(0, "point", "많이", "7"),
    cell(0, "day", "10월 5일", null),
    cell(0, "sign", "이름", null),
    cell(0, "topic", { $ne: 1 }, "하천"),
    cell(0, "없는칸", "값", null),
    cell(2, "topic", "값", null),
  ]);
  expect(body.saved).toEqual([]);
  expect(body.invalid.map((x) => x.code)).toEqual(["CHOICE_NOT_IN_OPTIONS", "NUMBER_REQUIRED", "DATE_REQUIRED", "NO_EDIT_PERMISSION", "CELL_TEXT_ONLY", "ROW_ITEM_NOT_FOUND"]);
  expect(body.conflicts).toEqual([{ row: String(rows[2]._id), field: "topic", value: null, gone: true }]);
});

test("보드 관리자가 아니면 막고, 다른 활동의 응답은 건드리지 않는다", async () => {
  expect((await put([cell(0, "topic", "값", "하천")], person("other"))).status).toBe(403);
  const other = await AltForm(EVAL_ACADEMY).create({ board: form.board, school: form.school, sheet: oid(), title: "다른 활동", creator: owner._id, fields: form.fields });
  const { body } = await put([cell(0, "topic", "값", "하천")], owner, other._id);
  expect(body.saved).toEqual([]);
  expect((await stored(0)).data.topic).toBe("하천");
});

test("빈 요청·너무 큰 요청·엉뚱한 번호는 받지 않는다", async () => {
  expect((await put([])).status).toBe(400);
  expect((await put([{ row: "x", field: "topic", value: "값" }])).status).toBe(400);
  expect((await put(Array.from({ length: MAX_CELL_CHANGES + 1 }, () => cell(0, "topic", "값", "하천")))).status).toBe(400);
});
