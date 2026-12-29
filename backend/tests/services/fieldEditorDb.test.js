/** 활동 양식 칸의 에디터(services/fieldEditor.js): 답이 있는 칸의 에디터는 바뀌지 않는다. */
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY as HOME } from "../../src/alter/eval/mongo.js";
import { AltSheetRow } from "../../src/models/index.js";
import { assertEditorsKept, editorOf } from "../../src/services/fieldEditor.js";
import { oid } from "../helpers/packWorld.js";

const doc = { _id: "field-a", label: "보고서", type: "docResponse" };
const sheet = { _id: "field-a", label: "보고서", type: "file", validation: { editor: "sheet" } };
const file = { _id: "field-a", label: "보고서", type: "file" };

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(() => AltSheetRow(HOME).deleteMany({}));

const answer = (form, value) =>
  AltSheetRow(HOME).collection.insertOne({ sheet: oid(), form: form._id, board: oid(), data: { "field-a": value }, isActive: true });
const change = (form, next) => assertEditorsKept(AltSheetRow(HOME), form, [next]);

test("칸의 에디터를 읽는다", () => {
  expect([doc, sheet, file, { type: "text", validation: { editor: "sheet" } }].map(editorOf)).toEqual(["document", "sheet", null, null]);
});

test("답이 없거나 빈 답뿐이면 바꿀 수 있다", async () => {
  const form = { _id: oid(), fields: [doc] };
  await answer(form, "");
  await expect(change(form, sheet)).resolves.toBeUndefined();
});

test.each([
  ["문서 → 시트", doc, sheet, "# 답"],
  ["시트 → 그냥 파일", sheet, file, [{ key: "k", originalName: "a.xlsx" }]],
])("답이 있으면 %s를 막는다", async (_name, before, after, value) => {
  const form = { _id: oid(), fields: [before] };
  await answer(form, value);
  await expect(change(form, after)).rejects.toMatchObject({ status: 409, code: "FIELD_EDITOR_LOCKED" });
  await expect(change(form, { ...before, label: "새 이름" })).resolves.toBeUndefined();
});
