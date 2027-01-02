/** 활동 카드의 「반려」: 낸 응답이 반려돼 새로 낼 수 있는 활동만 가린다. */
import mongoose from "mongoose";
import { AltSheetRow } from "../../src/models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";
import { rejectedFormIds } from "../../src/services/rejectedForms.js";

beforeAll(() => startEvalMongo(), 60000);
afterAll(stopEvalMongo);

const oid = () => new mongoose.Types.ObjectId();
const me = oid();
const board = oid();
const approval = (overallStatus) => ({ version: 2, overallStatus, steps: [] });

/** 결재 칸이 있는 활동 하나와 거기 낸 응답들(결재 상태) */
const activity = async (statuses, { settings = {}, fields = [{ _id: "ok", type: "approval" }], respondent = me, isDraft = false } = {}) => {
  const form = { _id: oid(), settings, fields };
  await AltSheetRow(EVAL_ACADEMY).collection.insertMany(
    statuses.map((status) => ({ form: form._id, board, _respondent: respondent, isActive: true, isDraft, data: { ok: approval(status), 글: "내용" } }))
  );
  return form;
};

test.each([
  ["반려된 응답만 있으면 반려", ["rejected"], {}, true],
  ["반려된 뒤 새로 냈으면 아님", ["rejected", "pending"], {}, false],
  ["결재 중이면 아님", ["pending"], {}, false],
  ["승인됐으면 아님", ["approved"], {}, false],
  ["두 번 반려돼도 반려", ["rejected", "rejected"], {}, true],
  ["여러 번 내는 활동은 반려로 가리지 않는다", ["rejected"], { settings: { allowMultipleResponses: true } }, false],
  ["결재 칸이 없는 활동은 아님", ["rejected"], { fields: [{ _id: "ok", type: "text" }] }, false],
  ["다른 사람의 응답은 보지 않는다", ["rejected"], { respondent: oid() }, false],
  ["저장만 한 초안은 보지 않는다", ["rejected"], { isDraft: true }, false],
])("%s", async (_name, statuses, options, expected) => {
  const form = await activity(statuses, options);
  const ids = await rejectedFormIds(AltSheetRow(EVAL_ACADEMY), [form], me, new Set([String(form._id)]));
  expect(ids.has(String(form._id))).toBe(expected);
});

test("낸 응답이 없는 활동은 묻지도 않는다", async () => {
  const find = jest.fn();
  expect((await rejectedFormIds({ find }, [{ _id: oid(), fields: [{ _id: "ok", type: "approval" }] }], me, new Set())).size).toBe(0);
  expect(find).not.toHaveBeenCalled();
});
