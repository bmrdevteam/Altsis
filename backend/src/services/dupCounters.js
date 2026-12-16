/**
 * 자유 모드 중복 검사 카운터.
 *
 * - 조합 키마다 쓴 수를 원자적으로 센다(동시 제출 막기).
 * - 같은 응답자가 같은 조합을 두 번 잡지 못하게 응답자 키도 함께 잡는다.
 * - 카운터가 실제 제출본보다 작으면(검사를 나중에 켬, 일괄 추가·가져오기·관리자 수정 등)
 *   먼저 실제 수만큼 올린 뒤 잡는다. 그래서 카운터가 어긋나도 중복이 들어오지 않는다.
 *
 * 모델은 { Counter, Row }로 받는다 (AltFormDupCounter, AltSheetRow).
 */
import { submittedSheetRowFilter } from "../utils/sheetRowQuery.js";
import {
  buildDupCounterKeys,
  getDuplicateCheckFields,
  multiDateDupField,
  planDupCounterMove,
} from "./altForms.js";

/** 같은 응답자의 조합 키 */
export const respondentDupKey = (key, respondentId) =>
  `${key}#respondent:${String(respondentId)}`;

/** 조합 키에 맞는 제출본 찾기 조건 (배열 값은 요소가 같으면 맞음) */
export const dupKeyRowQuery = (formId, key, options = {}) => {
  const query = { form: formId, ...submittedSheetRowFilter() };
  for (const [fieldId, value] of Object.entries(JSON.parse(key))) {
    query[`data.${fieldId}`] = value;
  }
  if (options.respondentId) query._respondent = options.respondentId;
  if (options.excludeRowId) query._id = { $ne: options.excludeRowId };
  return query;
};

const distinct = (keys) => [...new Set(keys || [])];

/** 카운터를 실제 제출본 수 아래로 두지 않는다 (올리기만 함). */
async function syncCounterUp({ Counter, Row }, formId, counterKey, rowQuery) {
  const actual = await Row.countDocuments(rowQuery);
  if (actual <= 0) return;
  try {
    await Counter.updateOne(
      { form: formId, key: counterKey, count: { $lt: actual } },
      { $set: { count: actual } },
      { upsert: true }
    );
  } catch (err) {
    // 이미 더 큰 카운터가 있어 upsert가 부딪힘: 그대로 둔다
    if (err.code !== 11000) throw err;
  }
}

/** 카운터 하나를 limit 안에서 원자적으로 1 올린다. */
async function claimCounter(Counter, formId, key, limit) {
  const filter = { form: formId, key, count: { $lt: limit } };
  try {
    const counter = await Counter.findOneAndUpdate(
      filter,
      { $inc: { count: 1 } },
      { upsert: true, new: true }
    );
    return !!counter;
  } catch (err) {
    if (err.code !== 11000) throw err;
    // upsert 충돌: 이미 있는 카운터로 다시
    const counter = await Counter.findOneAndUpdate(
      filter,
      { $inc: { count: 1 } },
      { new: true }
    );
    return !!counter;
  }
}

/** 카운터들을 1씩 내린다 (0 아래로는 안 내림). */
export async function releaseCounterKeys({ Counter }, formId, counterKeys) {
  for (const key of counterKeys || []) {
    await Counter.findOneAndUpdate(
      { form: formId, key, count: { $gt: 0 } },
      { $inc: { count: -1 } }
    );
  }
}

/** 행이 잡고 있던 조합 키와 응답자 키를 놓는다. */
export const rowCounterKeys = (keys, respondentId) => [
  ...(keys || []),
  ...(respondentId
    ? distinct(keys).map((key) => respondentDupKey(key, respondentId))
    : []),
];

/**
 * 조합 키들을 잡는다. 하나라도 못 잡으면 잡은 것을 모두 놓는다.
 * @returns {Promise<{ ok: boolean, claimed: string[], failedKey?: string, mine?: boolean }>}
 *   claimed는 놓을 때 releaseCounterKeys에 그대로 넘기는 카운터 키 목록.
 *   mine이 true면 같은 응답자가 이미 잡은 조합이라 막혔다.
 */
export async function claimDupKeys(models, formId, keys, allowedCount, options = {}) {
  const { respondentId, excludeRowId, mineKeys = distinct(keys) } = options;
  const claimed = [];
  const fail = async (failedKey, mine) => {
    await releaseCounterKeys(models, formId, claimed);
    return { ok: false, claimed: [], failedKey, mine };
  };
  for (const key of keys || []) {
    await syncCounterUp(
      models,
      formId,
      key,
      dupKeyRowQuery(formId, key, { excludeRowId })
    );
    if (!(await claimCounter(models.Counter, formId, key, allowedCount))) {
      return fail(key, false);
    }
    claimed.push(key);
  }
  if (respondentId) {
    for (const key of mineKeys) {
      const mineKey = respondentDupKey(key, respondentId);
      await syncCounterUp(
        models,
        formId,
        mineKey,
        dupKeyRowQuery(formId, key, { respondentId, excludeRowId })
      );
      if (!(await claimCounter(models.Counter, formId, mineKey, 1))) {
        return fail(key, true);
      }
      claimed.push(mineKey);
    }
  }
  return { ok: true, claimed };
}

/** 자유 모드 중복 검사 설정: { dupFields, allowedCount, dateField } 또는 null */
export const freeDupSetup = (form) => {
  const dupFields = getDuplicateCheckFields(form);
  if (dupFields.length === 0) return null;
  if ((dupFields[0]?.duplicateCheck?.mode || "free") !== "free") return null;
  return {
    dupFields,
    allowedCount: dupFields[0]?.duplicateCheck?.allowedCount || 1,
    dateField: multiDateDupField(dupFields),
  };
};

/** 행 데이터가 잡는 조합 키 */
export const rowDupKeys = (setup, data) =>
  buildDupCounterKeys(setup.dupFields, (fieldId) => data?.[fieldId], setup.dateField);

/**
 * 재제출: 이전 조합은 놓고 새 조합만 잡는다. 새 조합을 잡지 못하면 저장하지 않는다.
 * @returns {Promise<{ ok: boolean, claimed: string[], release: string[], mine?: boolean }>}
 *   release는 저장한 뒤 releaseCounterKeys로 놓을 카운터 키.
 */
export async function claimMovedDupKeys(models, form, previousData, nextData, options = {}) {
  const setup = freeDupSetup(form);
  if (!setup) return { ok: true, claimed: [], release: [] };
  const { respondentId, rowId } = options;
  const oldKeys = rowDupKeys(setup, previousData);
  const newKeys = rowDupKeys(setup, nextData);
  const { claim, release } = planDupCounterMove(oldKeys, newKeys);
  const oldSet = new Set(oldKeys);
  const newSet = new Set(newKeys);
  const result = await claimDupKeys(models, form._id, claim, setup.allowedCount, {
    respondentId,
    excludeRowId: rowId,
    mineKeys: distinct(newKeys).filter((key) => !oldSet.has(key)),
  });
  if (!result.ok) return { ok: false, claimed: [], release: [], mine: result.mine };
  const mineRelease = respondentId
    ? distinct(oldKeys)
        .filter((key) => !newSet.has(key))
        .map((key) => respondentDupKey(key, respondentId))
    : [];
  return { ok: true, claimed: result.claimed, release: [...release, ...mineRelease] };
}
