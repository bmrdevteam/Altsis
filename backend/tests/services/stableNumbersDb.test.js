/**
 * 보기 번호(#2676)와 예약 자리(#2684)를 실제 API와 메모리 Mongo로 본다: 양식 저장 → 응답 → 고쳐 저장 → 다시 내기 → 지우기.
 */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/formAiChat.js", () => ({ ...jest.requireActual("../../src/services/formAiChat.js"), assertNewAiChatFieldsAllowed: async () => {} }));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheetRow, Board } from "../../src/models/index.js";
import * as altForms from "../../src/controllers/altForms.js";
import * as sheetRows from "../../src/controllers/altSheetRows.js";

const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value));
const person = (userId) => ({ _id: oid(), academyId: EVAL_ACADEMY, userId, userName: userId, auth: "member", schools: [] });

let owner;
let board;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  owner = person("sample-owner");
  board = await Board(EVAL_ACADEMY).create({ school: oid(), schoolId: "sample-school", schoolName: "시험학교", name: "[시험] 보드", slug: `b-${oid()}`, creator: owner._id });
});

const call = async (handler, req, user = owner) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  const data = res._getData();
  return { status: res._getStatusCode(), body: data ? plain(data) : {} };
};
const ok = async (...args) => {
  const out = await call(...args);
  expect({ status: out.status, message: out.body.message }).toEqual({ status: 200, message: undefined });
  return out.body;
};
const makeForm = async (fields, settings = {}, extra = {}) =>
  (await ok(altForms.create, { body: { board: String(board._id), title: "[시험] 활동", fields, isDraft: false, settings: { allowResubmit: true, ...settings }, ...extra } })).form;
const save = async (form, fields, sentOptionIds = true) => (await ok(altForms.update, { params: { _id: form._id }, body: { fields, sentOptionIds } })).form;
const submit = (form, data, user, body = {}) => call(sheetRows.create, { body: { form: form._id, data, ...body } }, user);
const rowsOf = async (form) => plain(await AltSheetRow(EVAL_ACADEMY).find({ form: form._id }).sort({ _id: 1 }).lean());

describe("보기 번호", () => {
  const capital = { _id: "city", label: "수도", type: "radio", options: ["서울특별시", "부산", "대구"], correctAnswer: "서울특별시", points: 5 };
  const why = { _id: "why", label: "까닭", type: "text", displayCondition: { enabled: true, logic: "and", conditions: [{ fieldId: "city", operator: "equals", value: "서울특별시" }] } };

  test("보기 글을 고치고 이어서 또 저장해도 낸 답·조건·점수가 남고, 다시 내도 지워지지 않는다", async () => {
    let form = await makeForm([capital, why], { quizMode: true });
    expect((await submit(form, { city: "서울특별시", why: "좋아서" })).status).toBe(200);
    const [city, reason] = form.fields;
    form = await save(form, [{ ...city, options: ["서울시", "부산", "대구"], correctAnswer: "서울시" }, reason]);
    // 화면이 옛 조건 값을 든 채 설명만 고쳐 또 저장
    form = await save(form, [form.fields[0], reason]);
    expect(form.fields[1].displayCondition.conditions[0]).toMatchObject({ value: "서울시", optionId: city.optionIds[0] });
    let [row] = await rowsOf(form);
    expect(row.data).toMatchObject({ city: "서울시", why: "좋아서", _quiz_score: 5 });
    expect((await submit(form, { city: "서울시", why: "좋아서" }, owner, { row: row._id })).status).toBe(200);
    [row] = await rowsOf(form);
    expect(row.data).toMatchObject({ city: "서울시", why: "좋아서", _quiz_score: 5 });
  });

  test("한 칸씩 밀어 고쳐도 답이 섞이지 않는다", async () => {
    const form = await makeForm([{ _id: "p", label: "교시", type: "radio", options: ["1교시", "2교시"] }], { allowMultipleResponses: true });
    await submit(form, { p: "1교시" });
    await submit(form, { p: "2교시" });
    await save(form, [{ ...form.fields[0], options: ["2교시", "3교시"] }]);
    expect((await rowsOf(form)).map((row) => row.data.p)).toEqual(["2교시", "3교시"]);
  });

  test("문항을 지워도 이미 낸 답은 응답에 남는다", async () => {
    const form = await makeForm([capital, why]);
    await submit(form, { city: "서울특별시", why: "좋아서" });
    await save(form, [form.fields[0]]);
    expect((await rowsOf(form))[0].data).toMatchObject({ city: "서울특별시", why: "좋아서" });
  });

  test("번호가 없는 옛 양식과 번호를 모르는 화면도 그대로 저장된다", async () => {
    const form = await makeForm([capital, why]);
    await AltForm(EVAL_ACADEMY).collection.updateOne({ _id: new mongoose.Types.ObjectId(form._id) }, { $unset: { "fields.0.optionIds": "", "fields.1.displayCondition.conditions.0.optionId": "" } });
    await submit(form, { city: "부산" });
    const saved = await save(form, [{ ...capital, options: ["서울특별시", "부산시", "대구", "울산"] }, why], false);
    expect(saved.fields[0].optionIds.slice(0, 3)).toEqual(["o1", "o2", "o3"]);
    expect(saved.fields[1].displayCondition.conditions[0].optionId).toBe("o1");
    expect((await rowsOf(form))[0].data.city).toBe("부산시");
  });
});

describe("「사전 등록」 자리", () => {
  const dup = (_id, options) => ({ _id, label: _id, type: "radio", options, duplicateCheck: { enabled: true, mode: "preRegistration", allowedCount: 1 } });
  const fields = [dup("day", ["29일", "30일"]), dup("period", ["1교시", "2교시"]), { _id: "memo", label: "메모", type: "text" }, { _id: "room", label: "장소", type: "text", permission: "owner" }];
  const slotsOf = (rows) => rows.map((row) => `${row.data.day} ${row.data.period} ${row.data.room} ${row._respondentName || "-"}`).sort();

  const open = async () => {
    const form = await makeForm(fields);
    const rows = [["29일", "1교시", "101호"], ["29일", "2교시", "102호"], ["30일", "1교시", "103호"]].map(([day, period, room]) => ({ data: { day, period, room } }));
    await ok(sheetRows.createBulk, { body: { form: form._id, rows } });
    return form;
  };

  test("옮겨도 응답 번호와 자리 수가 그대로고, 찬 자리로는 옮기지 못한다", async () => {
    const form = await open();
    const booked = await submit(form, { day: "29일", period: "1교시", memo: "상담" });
    expect(booked.status).toBe(200);
    const id = booked.body.row._id;
    const moved = await submit(form, { day: "29일", period: "2교시", memo: "상담" }, owner, { row: id });
    expect(moved.status).toBe(200);
    expect(moved.body.row).toMatchObject({ _id: id, data: { period: "2교시", memo: "상담", room: "102호" } });
    expect(slotsOf(await rowsOf(form))).toEqual(["29일 1교시 101호 -", "29일 2교시 102호 sample-owner", "30일 1교시 103호 -"]);

    await AltSheetRow(EVAL_ACADEMY).updateOne({ form: form._id, "data.day": "30일" }, { $set: { _respondent: oid(), _respondentName: "다른 사람" } });
    expect((await submit(form, { day: "30일", period: "1교시" }, owner, { row: id })).status).toBe(409);
    expect(slotsOf(await rowsOf(form))).toEqual(["29일 1교시 101호 -", "29일 2교시 102호 sample-owner", "30일 1교시 103호 다른 사람"]);
  });

  test("예약을 지우면 새 빈 자리가 남고, 빈 자리를 지우면 자리가 없어진다", async () => {
    const form = await open();
    const { body } = await submit(form, { day: "29일", period: "1교시", memo: "상담" });
    const { openSlot } = await ok(sheetRows.remove, { params: { _id: body.row._id } });
    expect(openSlot._id).not.toBe(body.row._id);
    expect(openSlot.data).toEqual({ day: "29일", period: "1교시", room: "101호" });
    expect(await rowsOf(form)).toHaveLength(3);
    expect((await submit(form, { day: "29일", period: "1교시" })).status).toBe(200); // 다시 예약할 수 있다
    const empty = (await rowsOf(form)).find((row) => !row._respondent);
    expect(await ok(sheetRows.remove, { params: { _id: empty._id } })).toEqual({});
    expect(await rowsOf(form)).toHaveLength(2);
  });
});
