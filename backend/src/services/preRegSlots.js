/**
 * 「사전 등록」 자리(#2662 #2684). 자리는 예약 칸 값이 채워지고 응답자가 없는 줄이고, 예약하면 그 줄이 응답이 된다.
 * 그 뒤로 응답 줄의 번호(_id)는 바뀌지 않는다: 다른 자리로 옮기면 빈 줄과 자리 값만 맞바꾸고, 지우면 새 빈 줄을 남긴다.
 * 그래서 옛 예약을 가리키는 화면·링크가 남의 자리를 가리키지 않고, 자리 수도 늘거나 줄지 않는다.
 *
 * 거절할 때 자리 되돌리기: 복수 날짜 예약은 날짜마다 자리를 하나씩 잡는데, 뒤 날짜 자리가 없으면 거절하면서
 * 앞에서 잡은 자리를 풀지 않아, 응답자는 거절된 줄 알고 그 자리는 다른 사람도 못 썼다. 거절할 때 잡은 자리를 비운 자리로 되돌린다.
 */

import { getDuplicateCheckFields } from "./altForms.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";
import { logger } from "../log/logger.js";

/** 잡은 자리를 응답 전으로: 응답자 칸을 비우고, 응답자가 채운 칸(예약 칸 말고)을 지운다. */
export const releaseSlots = async (Rows, slots, respondentFields) => {
  if (!slots?.length) return 0;
  const unset = Object.fromEntries(
    (respondentFields || []).filter((f) => !f.duplicateCheck?.enabled).map((f) => [`data.${f._id.toString()}`, ""])
  );
  await Rows.updateMany(
    { _id: { $in: slots.map((slot) => slot._id) } },
    {
      $set: { _respondent: null, _respondentId: null, _respondentName: null, _respondentClass: null, _submittedAt: null, _updatedAt: new Date() },
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    }
  );
  return slots.length;
};

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const blank = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && value.every(blank));
const plainData = (data) => (data instanceof Map ? Object.fromEntries(data) : data || {});
const slotSet = (ids, data) => Object.fromEntries(ids.map((id) => [`data.${id}`, data[id]]));

/** 「사전 등록」 예약 칸. 그 방식이 아니면 null. */
export const preRegFieldsOf = (form) => {
  const fields = getDuplicateCheckFields(form);
  return fields[0]?.duplicateCheck?.mode === "preRegistration" ? fields : null;
};

/**
 * 예약 칸을 얼마나 골랐나. 「사전 등록」이 아니면 null.
 * 모두 비웠으면(none) 자리를 잡지 않는 응답이다: 예전에는 빈 값의 자리를 찾다가 「이미 마감된 자리입니다」로 거절해, 조건에 따라 예약 칸이 숨으면 낼 수 없었다.
 * 일부만 비웠으면 비운 칸의 이름(missing)을 준다.
 */
export const slotPickOf = (form, valueOf) => {
  const fields = preRegFieldsOf(form);
  if (!fields) return null;
  const empty = fields.filter((f) => blank(valueOf(f._id.toString())));
  const none = empty.length === fields.length;
  return { none, missing: none ? [] : empty.map((f) => f.label) };
};

/** 다시 낼 때 자리를 못 옮긴 까닭 → 문장 종류 */
export const SLOT_MOVE_ERRORS = { MULTI: "multiDateBookingNoEdit", TAKEN: "combinationTaken", PART: "combinationIncomplete" };

/** 낸 응답만 고르는 조건: 「사전 등록」의 빈 자리는 응답이 아니다(#2624). */
export const responseRowFilter = (form) => ({
  ...submittedSheetRowFilter(),
  ...(preRegFieldsOf(form) ? { _respondent: { $ne: null } } : {}),
});

/**
 * 다시 낼 때 자리 값이 바뀌었으면 새 값의 빈 줄을 원자적으로 잡아 옛 자리 값을 넘긴다. 응답 줄에는 부르는 쪽이 새 값을 저장한다.
 * 빈 줄에 미리 적혀 있던 관리자 칸(장소 등)은 자리의 것이라 함께 맞바꾼다(slotInfo를 응답 줄에 넣는다). 저장하지 못하면 undo로 되돌린다.
 * 비워 낸 응답이 자리를 고르면 빈 줄을 없애며 잡고, 잡은 자리를 비우면 그 자리의 새 빈 줄을 남긴다. 그래서 값 없는 빈 줄이 생기지 않는다.
 * @returns {Promise<null | { error?: "TAKEN" | "MULTI" | "PART", params?: object, slotInfo?: object, undo?: () => Promise<void> }>} 자리 값이 그대로거나 「사전 등록」이 아니면 null
 */
export const preRegResubmit = async ({ Rows, form, existing, previousData, nextData }) => {
  const ids = preRegFieldsOf(form)?.map((f) => f._id.toString());
  if (!ids || ids.every((id) => sameValue(previousData[id], nextData[id]))) return null;
  const was = slotPickOf(form, (id) => previousData[id]);
  const next = slotPickOf(form, (id) => nextData[id]);
  if (was.none && next.none) return null;
  if (ids.some((id) => Array.isArray(nextData[id]) || Array.isArray(previousData[id]))) return { error: "MULTI" };
  if (next.missing.length) return { error: "PART", params: { fields: next.missing.join(", ") } };
  if (next.none) {
    const { sheet, form: formId, board, _respondent } = existing;
    const row = { sheet, form: formId, board, _respondent, data: previousData };
    const opened = await keepSlotOpen({ Rows, form, row, respondentFields: form.fields.filter((f) => f.permission === "respondent") });
    return { undo: async () => void (opened && (await Rows.deleteOne({ _id: opened._id, _respondent: null }))) };
  }
  const empty = { ...submittedSheetRowFilter(), form: existing.form, _id: { $ne: existing._id }, _respondent: null };
  const target = { ...empty, ...slotSet(ids, nextData) };
  const infoOf = (slotData) => form.fields.filter((f) => f.permission === "owner" && !["approval", "circulation"].includes(f.type)).map((f) => f._id.toString()).filter((id) => !ids.includes(id) && !blank(slotData[id]));
  if (was.none) {
    const taken = await Rows.findOneAndDelete(target);
    if (!taken) return { error: "TAKEN" };
    const slotData = plainData(taken.data);
    return { slotInfo: Object.fromEntries(infoOf(slotData).map((id) => [id, slotData[id]])), undo: async () => void (await Rows.create(taken.toObject ? taken.toObject() : taken)) };
  }
  const before = await Rows.findOneAndUpdate(
    target,
    { $set: { ...slotSet(ids, previousData), _updatedAt: new Date() } },
    { new: false }
  );
  if (!before) return { error: "TAKEN" };
  const slotData = plainData(before.data);
  const infoIds = infoOf(slotData);
  const free = { _id: before._id, _respondent: null, ...slotSet(ids, previousData) };
  if (infoIds.length) await Rows.updateOne(free, { $set: Object.fromEntries(infoIds.map((id) => [`data.${id}`, previousData[id] ?? null])) });
  const undo = async () => {
    const back = await Rows.updateOne(free, { $set: slotSet([...ids, ...infoIds], slotData) });
    if (!back.modifiedCount) logger.error(`preReg slot ${before._id}: could not give the slot back`);
  };
  return { slotInfo: Object.fromEntries(infoIds.map((id) => [id, slotData[id]])), undo };
};

/**
 * 예약을 지우기 전에 그 자리를 새 빈 줄로 남긴다(#2684: 줄째 지워 그 시간을 아무도 못 잡았다). 응답 줄은 부르는 쪽이 지운다.
 * 응답과 채점은 옮기지 않고, 관리자가 자리에 적어 둔 칸(장소 등)만 옮긴다. 이미 빈 자리이거나 예약 값이 없는 줄이면 null.
 */
export const keepSlotOpen = async ({ Rows, form, row, respondentFields }) => {
  const slotIds = form ? preRegFieldsOf(form)?.map((f) => f._id.toString()) : null;
  if (!slotIds || !row?._respondent || row.isDraft || row._seatFreed) return null;
  const data = plainData(row.data);
  if (slotIds.every((id) => blank(data[id]))) return null;
  const answers = new Set((respondentFields || []).map((f) => f._id.toString()).filter((id) => !slotIds.includes(id)));
  const kept = Object.fromEntries(Object.entries(data).filter(([id]) => slotIds.includes(id) || (!id.startsWith("_") && !answers.has(id))));
  return Rows.create({ sheet: row.sheet, form: row.form, board: row.board, _respondent: null, data: kept, _submittedAt: null, _updatedAt: new Date(), isDraft: false });
};
