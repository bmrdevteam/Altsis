/**
 * 「사전 등록」 자리 되돌리기(#2662). 복수 날짜 예약은 날짜마다 자리를 하나씩 잡는데, 뒤 날짜 자리가 없으면 거절하면서
 * 앞에서 잡은 자리를 풀지 않아, 응답자는 거절된 줄 알고 그 자리는 다른 사람도 못 썼다. 거절할 때 잡은 자리를 비운 자리로 되돌린다.
 */

import { getDuplicateCheckFields } from "./altForms.js";
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";

/** 잡은 자리를 응답 전으로: 응답자 칸을 비우고, 응답자가 채운 칸(예약 칸 말고)을 지운다. */
export const releaseSlots = async (Rows, slots, respondentFields) => {
  if (!slots?.length) return 0;
  const unset = Object.fromEntries(
    (respondentFields || []).filter((f) => !f.duplicateCheck?.enabled).map((f) => [`data.${f._id.toString()}`, ""])
  );
  await Rows.updateMany(
    { _id: { $in: slots.map((slot) => slot._id) } },
    {
      $set: { _respondent: null, _respondentId: null, _respondentName: null, _submittedAt: null, _updatedAt: new Date() },
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    }
  );
  return slots.length;
};

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const respondentOf = (row) => ({ _respondent: row._respondent, _respondentId: row._respondentId, _respondentName: row._respondentName, _submittedAt: row._submittedAt || new Date() });

/**
 * 「사전 등록」 응답을 고쳐 다른 자리로 옮긴다(#2684). 응답이 자리 줄이라, 예전에는 잡고 있던 자리 줄의 값만 바뀌어
 * 같은 자리가 둘이 되고(새 자리는 다른 사람도 잡을 수 있고) 옛 자리는 없어졌다.
 * 새 값의 빈 자리를 원자적으로 잡아 응답을 옮기고, 옛 자리는 빈 자리로 되돌린다.
 * @param {{ Rows, form, existing, previousData: object, nextData: object, dupFields: object[], respondentFields: object[], baseFilter: object }} args
 * @returns {Promise<{ moved: false } | { moved: true, row } | { moved: false, error: "TAKEN" | "MULTI" }>}
 */
export const movePreRegSlot = async ({ Rows, existing, previousData, nextData, dupFields, respondentFields, baseFilter }) => {
  const ids = dupFields.map((f) => f._id.toString());
  if (ids.every((id) => sameValue(previousData[id], nextData[id]))) return { moved: false };
  if (ids.some((id) => Array.isArray(nextData[id]) || Array.isArray(previousData[id]))) return { moved: false, error: "MULTI" };
  const keep = Object.fromEntries(Object.entries(nextData).filter(([id]) => !ids.includes(id)).map(([id, value]) => [`data.${id}`, value]));
  const row = await Rows.findOneAndUpdate(
    { ...baseFilter, form: existing.form, _id: { $ne: existing._id }, _respondent: null, ...Object.fromEntries(ids.map((id) => [`data.${id}`, nextData[id]])) },
    { $set: { ...respondentOf(existing), ...keep, _updatedAt: new Date() } },
    { new: true }
  );
  if (!row) return { moved: false, error: "TAKEN" };
  await releaseSlots(Rows, [existing], respondentFields);
  return { moved: true, row };
};

const preRegFieldsOf = (form) => {
  const fields = getDuplicateCheckFields(form);
  return fields[0]?.duplicateCheck?.mode === "preRegistration" ? fields : null;
};

/** 다시 낼 때: 「사전 등록」이고 자리 값이 바뀌었으면 옮긴다. 해당 없으면 null. */
export const preRegResubmit = async ({ Rows, form, existing, previousData, nextData, respondentFields }) => {
  const dupFields = preRegFieldsOf(form);
  if (!dupFields) return null;
  return movePreRegSlot({ Rows, existing, previousData, nextData, dupFields, respondentFields, baseFilter: submittedSheetRowFilter() });
};

/** 응답자가 자기 「사전 등록」 예약을 지우면 자리 줄은 남기고 빈 자리로 되돌린다(#2684: 줄째 지워 그 시간을 아무도 못 잡았다). */
export const cancelPreRegSlot = async ({ Rows, form, row, respondentFields }) => {
  if (!form || !row?._respondent || !preRegFieldsOf(form)) return false;
  await releaseSlots(Rows, [row], respondentFields);
  return true;
};
