/** Alter가 만든 예약 자리(#2869)를 실제 API와 메모리 Mongo로 본다: 카드 → 저장 → 자리 채우기 → 찬 자리 거절. */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/formAiChat.js", () => ({ ...jest.requireActual("../../src/services/formAiChat.js"), assertNewAiChatFieldsAllowed: async () => {} }));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import createActivity from "../../src/alter/tools/defs/createActivity.tool.js";
import { AltForm, AltSheetRow, Board } from "../../src/models/index.js";
import * as sheetRows from "../../src/controllers/altSheetRows.js";

const oid = () => new mongoose.Types.ObjectId();
const person = (userId) => ({ _id: oid(), academyId: EVAL_ACADEMY, userId, userName: userId, auth: "member", schools: [] });
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);

const spec = {
  title: "[시험] 특강 사전 등록",
  kind: "application",
  slots: { label: "참석 시간", times: ["1월 21일(목) 14:00~16:00"], seats: 2 },
  questions: [{ label: "학년·반", type: "text", required: true }, { label: "참석 시간", type: "time" }],
};

const setUp = async (deps = {}) => {
  const owner = person("sample-owner");
  const board = await Board(EVAL_ACADEMY).create({ school: oid(), schoolId: "sample-school", schoolName: "시험학교", name: "특강", slug: `b-${oid()}`, creator: owner._id });
  const message = "특강 보드에 '[시험] 특강 사전 등록' 신청 활동을 정원 2명으로 만들고 바로 공개해 줘";
  const ctx = { academyId: EVAL_ACADEMY, user: owner, school: { _id: board.school }, message, userMessage: message, deps: { loadActivityTargets: async () => [board], findEditableActivities: async () => [], ...deps } };
  return { owner, board, ctx };
};
const submit = async (form, user, data) => {
  const res = httpMocks.createResponse();
  await sheetRows.create({ user, body: { form: String(form._id), data }, params: {}, query: {} }, res);
  return res._getStatusCode();
};

test("정원만큼 자리를 만들고, 차면 더 받지 않는다", async () => {
  const { ctx, board } = await setUp();
  const plan = await createActivity.propose(ctx, { ...spec, board: "특강" });
  expect(plan.error).toBeUndefined();
  expect(plan.card.fields.find((row) => row.label === "예약 자리").value).toBe("때 1개 × 2자리, 모두 2자리(차면 닫힘)");
  const done = await createActivity.commit(ctx, plan.input);
  expect(done.summary).toContain("예약 자리 2개도 만들었습니다");

  const form = await AltForm(EVAL_ACADEMY).findOne({ board: board._id }).lean();
  expect(form.fields.map((field) => field.label)).toEqual(["참석 시간", "학년·반"]);
  expect(form.fields[0].duplicateCheck).toMatchObject({ enabled: true, mode: "preRegistration", allowedCount: 2 });
  await AltForm(EVAL_ACADEMY).updateOne({ _id: form._id }, { $set: { isDraft: false } });
  await Board(EVAL_ACADEMY).updateOne({ _id: board._id }, { $set: { visibility: "school" } });

  const [time, room] = form.fields.map((field) => String(field._id));
  const answer = { [time]: spec.slots.times[0], [room]: "2-1" };
  const { owner } = { owner: ctx.user };
  const people = [owner, { ...person("sample-a"), auth: "admin" }, { ...person("sample-b"), auth: "admin" }];
  const codes = [];
  for (const one of people) codes.push(await submit(form, one, answer));
  expect(codes).toEqual([200, 200, 409]);
  expect(await AltSheetRow(EVAL_ACADEMY).countDocuments({ form: form._id })).toBe(2);
});

test("자리를 만들지 못하면 그 사실과 할 일을 말한다", async () => {
  const { ctx } = await setUp({ createSheetRows: async (req, res) => res.status(500).send({ message: "x" }) });
  const plan = await createActivity.propose(ctx, { ...spec, board: "특강" });
  expect((await createActivity.commit(ctx, plan.input)).summary).toContain("예약 자리는 만들지 못했습니다");
});

test("같은 때가 두 번이거나 자리가 너무 많으면 다시 쓰게 한다", async () => {
  const { ctx } = await setUp();
  const twice = await createActivity.propose(ctx, { ...spec, board: "특강", slots: { ...spec.slots, times: ["10시", "10 시"] } });
  expect(twice).toMatchObject({ error: "INVALID_INPUT", redo: true });
  const many = await createActivity.propose(ctx, { ...spec, board: "특강", slots: { ...spec.slots, times: ["10시", "11시"], seats: 400 } });
  expect(many.summary).toContain("800개");
});
