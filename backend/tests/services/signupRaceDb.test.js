/** 한꺼번에 들어온 신청이 정원과 「한 사람 한 번」을 넘지 않는지 실제 API와 메모리 Mongo로 본다. */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltFormDupCounter, AltSheetRow, Board } from "../../src/models/index.js";
import * as sheetRows from "../../src/controllers/altSheetRows.js";
import { CAPACITY_LOCK, SubmitBusyError, submitLocks } from "../../src/services/submitLocks.js";

const oid = () => new mongoose.Types.ObjectId();
const person = (userId) => ({ _id: oid(), academyId: EVAL_ACADEMY, userId, userName: userId, auth: "admin", schools: [] });
const crowd = (n) => Array.from({ length: n }, (_, i) => person(`p${i}`));
const Counter = () => AltFormDupCounter(EVAL_ACADEMY);

beforeAll(async () => {
  await startEvalMongo();
  await Counter().init();
});
afterAll(stopEvalMongo);

const club = { _id: "club", label: "동아리", type: "radio", options: ["가", "나", "다"] };
const firstCome = { ...club, duplicateCheck: { enabled: true, mode: "free", allowedCount: 8 } };
const capacity = (maxCount) => ({ _id: "seats", label: "정원", type: "counter", validation: { maxCount } });

const makeForm = async (fields, settings = {}) => {
  const school = oid();
  const creator = oid();
  const board = await Board(EVAL_ACADEMY).create({ school, schoolId: "s", schoolName: "시험학교", name: "신청", slug: `b-${oid()}`, creator, visibility: "school" });
  return AltForm(EVAL_ACADEMY).create({ board: board._id, school, creator, title: "신청", isDraft: false, sheet: oid(), settings, fields });
};
const submit = async (form, user, pick) => {
  const res = httpMocks.createResponse();
  await sheetRows.create({ user, body: { form: String(form._id), data: { club: pick } }, params: {}, query: {} }, res);
  return res._getStatusCode();
};
const times = (codes, code) => codes.filter((one) => one === code).length;
const savedCount = (form) => AltSheetRow(EVAL_ACADEMY).countDocuments({ form: form._id });
const locksLeft = (form) => Counter().countDocuments({ form: form._id, lockedBy: { $exists: true } });

test("카운터의 정원은 40명이 함께 내도 넘지 않고, 응답을 지우면 다시 열린다", async () => {
  const form = await makeForm([club, capacity(3)]);
  const codes = await Promise.all(crowd(40).map((user) => submit(form, user, "가")));
  expect([times(codes, 200), times(codes, 409)]).toEqual([3, 37]);
  expect(await savedCount(form)).toBe(3);
  await AltSheetRow(EVAL_ACADEMY).deleteOne({ form: form._id }); // 어느 길로 지웠든 센 수가 어긋나지 않는다
  expect([await submit(form, person("late"), "가"), await submit(form, person("later"), "가")]).toEqual([200, 409]);
  expect(await locksLeft(form)).toBe(0);
});

test("정원이 넉넉하면 함께 낸 사람이 모두 들어간다", async () => {
  const form = await makeForm([club, capacity(100)]);
  const codes = await Promise.all(crowd(40).map((user) => submit(form, user, "가")));
  expect(times(codes, 200)).toBe(40);
});

test.each([["선착순", firstCome], ["제한 없음", club]])("한 번만 내는 활동(%s)에 같은 사람이 여러 창에서 함께 내도 하나만 남는다", async (_, field) => {
  const form = await makeForm([field]);
  const me = person("me");
  const codes = await Promise.all(["가", "나", "다", "가"].map((pick) => submit(form, me, pick)));
  expect([times(codes, 200), times(codes, 409)]).toEqual([1, 3]);
  expect(await savedCount(form)).toBe(1);
});

test("복수 응답을 켠 활동은 전처럼 여러 보기를 신청받는다", async () => {
  const form = await makeForm([firstCome], { allowMultipleResponses: true });
  const me = person("me");
  const codes = [];
  for (const pick of ["가", "가", "나"]) codes.push(await submit(form, me, pick));
  expect(codes).toEqual([200, 409, 200]);
});

test("서버가 멈춰 남은 잠금은 시간이 지나면 넘겨받고, 옛 주인은 새 잠금을 풀지 못한다", async () => {
  const formId = oid();
  const quick = { maxWaitMs: 50 };
  const stopped = submitLocks(Counter(), formId);
  const next = submitLocks(Counter(), formId, quick);
  await stopped.hold(CAPACITY_LOCK);
  await expect(next.hold(CAPACITY_LOCK)).rejects.toThrow(SubmitBusyError);
  await Counter().updateOne({ form: formId, key: CAPACITY_LOCK }, { $set: { lockedUntil: new Date(0) } });
  await next.hold(CAPACITY_LOCK);
  await stopped.release();
  await expect(submitLocks(Counter(), formId, quick).hold(CAPACITY_LOCK)).rejects.toThrow(SubmitBusyError);
  await next.release();
  expect(await Counter().countDocuments({ form: formId })).toBe(0);
});
