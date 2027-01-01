/**
 * 시트에서 바꾼 칸들을 한 번에 저장한다(PUT /alt-sheet-rows/cells).
 *
 * 붙여넣기 한 번으로 여러 사람의 응답이 바뀌므로 두 가지를 지킨다.
 *  - 화면이 본 값(base)과 지금 값이 다르면 덮어쓰지 않고 지금 값을 돌려준다(conflicts).
 *  - 못 넣는 칸이 섞여 있어도 나머지는 저장하고, 못 넣은 칸은 까닭과 함께 돌려준다(invalid).
 */
import mongoose from "mongoose";
import { AltSheetRow } from "../models/index.js";
import { choiceAnswerError } from "../utils/formChoiceAnswer.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";
import { recalculated } from "../utils/activityCalc.js";
import { bodyOf, sentence } from "../messages/sentences.js";

/** 한 번에 받는 칸 수. 화면은 이보다 작게 나눠 보낸다. */
export const MAX_CELL_CHANGES = 1000;

/** 시트에서 글자로 고칠 수 있는 항목. 결재·서명·파일 등은 저마다의 화면에서만 바뀐다. */
const CELL_TYPES = new Set(["text", "textarea", "select", "radio", "number", "date", "time"]);

const isBlank = (value) => value === null || value === undefined || value === "";
/** 빈 칸은 null·undefined·""를 같게, 숫자는 글자로 저장된 옛 답(#2613)과도 같게 본다. */
const sameValue = (a, b) => (isBlank(a) && isBlank(b)) || (!isBlank(a) && !isBlank(b) && String(a) === String(b));

const cellError = (field, value) => {
  if (!field) return sentence("rowItemNotFound");
  if (!CELL_TYPES.has(field.type) || field.validation?.calc) return sentence("noEditPermission");
  if (isBlank(value)) return null;
  if (typeof value !== "string" && typeof value !== "number") return sentence("cellTextOnly");
  if (field.type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return sentence("dateRequired", { label: field.label || "" });
  return choiceAnswerError([field], { [String(field._id)]: value }) || null;
};

/** 요청 본문이 맞는지. 틀리면 응답에 실을 문장, 맞으면 null. */
export const cellChangesError = (changes) => {
  if (!Array.isArray(changes) || !changes.length || changes.length > MAX_CELL_CHANGES) return sentence("cellChangesInvalid");
  const ok = changes.every((c) => c && mongoose.isValidObjectId(c.row) && typeof c.field === "string" && c.field);
  return ok ? null : sentence("cellChangesInvalid");
};

/**
 * @param {{ academyId: string, form: object, changes: { row: string, field: string, value: any, base: any }[] }} args
 * @returns {Promise<{ saved: { row: string, field: string, value: any }[], conflicts: { row: string, field: string, value: any, gone?: true }[], invalid: object[] }>}
 */
export const saveSheetCells = async ({ academyId, form, changes }) => {
  const Row = AltSheetRow(academyId);
  const fields = new Map(form.fields.map((field) => [String(field._id), field]));
  const conflicts = [];
  const invalid = [];

  // 같은 칸을 두 번 고쳤으면 마지막 값만, 견줄 값은 처음 것을 쓴다.
  const cells = new Map();
  for (const { row, field, value, base } of changes) {
    const key = `${row}:${field}`;
    cells.set(key, { row: String(row), field, value: isBlank(value) ? null : value, base: cells.has(key) ? cells.get(key).base : base });
  }

  const read = async (ids) =>
    new Map((await Row.find({ _id: { $in: ids }, form: form._id, ...submittedSheetRowFilter() }).lean()).map((row) => [String(row._id), row]));
  const rows = await read([...new Set([...cells.values()].map((cell) => cell.row))]);

  const byRow = new Map();
  for (const cell of cells.values()) {
    const error = cellError(fields.get(cell.field), cell.value);
    if (error) {
      invalid.push({ row: cell.row, field: cell.field, ...bodyOf(error) });
      continue;
    }
    const row = rows.get(cell.row);
    const now = row?.data?.[cell.field];
    if (!row) conflicts.push({ row: cell.row, field: cell.field, value: null, gone: true });
    else if (!sameValue(now, cell.base) && !sameValue(now, cell.value)) conflicts.push({ row: cell.row, field: cell.field, value: now ?? null });
    else byRow.set(cell.row, [...(byRow.get(cell.row) || []), { ...cell, now }]);
  }
  if (!byRow.size) return { saved: [], conflicts, invalid };

  const at = new Date();
  const result = await Row.bulkWrite(
    [...byRow].map(([id, list]) => {
      const row = rows.get(id);
      const set = { _updatedAt: at };
      const filter = { _id: row._id, isActive: true };
      for (const cell of list) {
        set[`data.${cell.field}`] = cell.value;
        filter[`data.${cell.field}`] = cell.now ?? null; // 읽은 뒤에 남이 고쳤으면 맞지 않아 저장되지 않는다
      }
      // 고친 수에 기대는 합계와 차이도 함께 바꾼다
      const sent = Object.fromEntries(list.map((cell) => [cell.field, cell.value]));
      for (const [field, value] of Object.entries(recalculated(form.fields, row.data || {}, sent))) set[`data.${field}`] = value;
      // 빈 행에 값이 들어오면 그때 응답(#2615)
      if (!row._submittedAt && list.some((cell) => !isBlank(cell.value))) set._submittedAt = at;
      // __v를 올려, 같은 행을 문서 보기에서 저장하던 사람도 충돌을 알게 한다(optimisticConcurrency)
      return { updateOne: { filter, update: { $set: set, $inc: { __v: 1 } } } };
    }),
    { ordered: false }
  );

  const cellsToSave = [...byRow.values()].flat();
  const toSaved = ({ row, field, value }) => ({ row, field, value });
  if (result.matchedCount === byRow.size) return { saved: cellsToSave.map(toSaved), conflicts, invalid };

  // 읽고 쓰는 사이에 바뀐 행이 있다: 다시 읽어 실제로 들어간 칸만 저장됐다고 알린다.
  const after = await read([...byRow.keys()]);
  const saved = [];
  for (const cell of cellsToSave) {
    const row = after.get(cell.row);
    const now = row?.data?.[cell.field];
    if (row && sameValue(now, cell.value)) saved.push(toSaved(cell));
    else conflicts.push({ row: cell.row, field: cell.field, value: now ?? null, ...(row ? {} : { gone: true }) });
  }
  return { saved, conflicts, invalid };
};
