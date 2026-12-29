/**
 * 보기의 바뀌지 않는 번호(#2676). 보기 글(options)은 그대로 두고 같은 순서로 번호(optionIds)를 함께 저장한다.
 * 글을 고치거나 보기를 더하고 지워도 번호로 같은 보기를 알아, 낸 답·정답·표시 조건이 어느 글로 바뀌었는지 짐작하지 않는다.
 *
 * 답은 계속 글로 저장한다: 같은 데이터베이스를 번호를 모르는 서버도 읽고, 집계·내보내기·Alter가 모두 글을 읽는다.
 * 번호가 없는 옛 양식은 자리로 번호를 매긴다(o1, o2 …). 화면(frontend altBoard/optionIds.ts)이 같은 규칙을 쓴다.
 */
import crypto from "crypto";
import { movePrices } from "./depositAccount.js";
import { renamePairs } from "./optionRename.js";

const ID_RE = /^[A-Za-z0-9-]{1,40}$/;

const validIds = (ids, options) =>
  Array.isArray(ids) && ids.length === options.length && ids.every((id) => ID_RE.test(String(id))) && new Set(ids.map(String)).size === ids.length;

/** 이 칸 보기들의 번호. 저장된 것이 맞지 않으면(옛 양식, 번호를 모르는 서버가 고침) 자리 번호. */
export const optionIdsOf = (field) => {
  const options = Array.isArray(field?.options) ? [...field.options] : [];
  const ids = Array.isArray(field?.optionIds) ? [...field.optionIds] : null;
  return validIds(ids, options) ? ids.map(String) : options.map((_, i) => `o${i + 1}`);
};

/** 양식 수정 전 보기 글과 번호. */
export const optionSnapshot = (form) =>
  new Map(
    (form.fields || []).filter((f) => Array.isArray(f.options)).map((f) => [String(f._id), { texts: [...f.options], ids: optionIdsOf(f) }])
  );

const filled = (text) => typeof text === "string" && text !== "";
const repeated = (list, text) => list.indexOf(text) !== list.lastIndexOf(text);

/** 번호가 같은데 글이 바뀐 보기: [옛 글, 새 글]. 같은 글이 둘인 보기는 답이 어느 쪽인지 알 수 없어 뺀다. */
const pairsById = (old, field) => {
  const textOf = new Map(field.optionIds.map((id, i) => [id, field.options[i]]));
  return old.texts
    .map((text, i) => [text, textOf.get(old.ids[i])])
    .filter(([was, now]) => filled(was) && filled(now) && was !== now && !repeated(old.texts, was));
};

/** 번호를 보내지 않은 저장(옛 화면, Alter 도구): 같은 글과 고친 짝은 옛 번호를 잇고 나머지는 새 번호. */
const idsByText = (old, options, pairs) => {
  const idOf = new Map((old?.texts || []).map((text, i) => [text, old.ids[i]]));
  for (const [was, now] of pairs) idOf.set(now, idOf.get(was));
  const used = new Set();
  return options.map((text) => {
    const id = idOf.get(text);
    const keep = id && !used.has(id) ? id : crypto.randomUUID();
    used.add(keep);
    return keep;
  });
};

const swap = (value, map) => (map.has(value) ? map.get(value) : value);

/** 정답이 보기에 없는 옛 글이면 새 글로. 화면은 이미 바꿔 보내므로 보기에 있는 글은 두고, 도구가 보낸 옛 정답만 바뀐다. */
const settleAnswer = (field, map) => {
  const fix = (value) => (field.options.includes(value) ? value : swap(value, map));
  if (Array.isArray(field.correctAnswer)) field.correctAnswer = field.correctAnswer.map(fix);
  else if (field.correctAnswer !== undefined) field.correctAnswer = fix(field.correctAnswer);
};

/** 표시 조건: 번호가 가리키는 보기의 지금 글을 값으로 둔다. 번호가 없으면 값으로 번호를 찾는다. */
const settleCondition = (cond, target, map, sentIds) => {
  if (!Array.isArray(target?.options) || !target.options.length) {
    const { optionId, ...rest } = cond;
    return rest;
  }
  const at = sentIds && cond.optionId ? target.optionIds.indexOf(String(cond.optionId)) : -1;
  const value = at >= 0 && filled(target.options[at]) ? target.options[at] : map ? swap(cond.value, map) : cond.value;
  const found = target.options.indexOf(value);
  const { optionId, ...rest } = cond;
  return { ...rest, value, ...(found >= 0 ? { optionId: at >= 0 ? target.optionIds[at] : target.optionIds[found] } : {}) };
};

/**
 * 저장할 칸들의 번호를 정하고 정답·표시 조건을 맞춘다. fields를 새로 만들어 돌려준다.
 * @param {Map<string, {texts: string[], ids: string[]}>} before 고치기 전 보기(optionSnapshot)
 * @param {object[]} fields 저장할 칸(보통 객체)
 * @param {{ sentIds?: boolean }} options sentIds: 화면이 보기와 함께 번호를 옮겨 보냈다는 표시. 없으면 번호를 믿지 않고 글로 짝을 짓는다.
 * @returns {{ fields: object[], renames: Map<string, Map<string, string>> }} renames: 칸마다 { 옛 글: 새 글 }
 */
export const settleOptions = (before, fields, { sentIds = false } = {}) => {
  const renames = new Map();
  const trusted = new Map();
  const next = (fields || []).map((source) => {
    const { optionIds, ...field } = source;
    if (!Array.isArray(field.options)) return field;
    const old = before.get(String(field._id));
    const byId = sentIds && validIds(optionIds, field.options);
    trusted.set(String(field._id), byId);
    let pairs;
    if (byId) {
      field.optionIds = optionIds.map(String);
      pairs = old ? pairsById(old, field) : [];
    } else {
      pairs = old ? renamePairs(old.texts, field.options) : [];
      field.optionIds = idsByText(old, field.options, pairs);
    }
    // 「입금 계좌」의 보기 금액: 새 칸이 새 번호를 받으면 같은 자리의 번호로, 아니면 남은 보기의 것만
    if (field.deposit) field.deposit = movePrices(field.deposit, old || byId ? field.optionIds : optionIdsOf(source), field.optionIds);
    if (pairs.length) {
      renames.set(String(field._id), new Map(pairs));
      settleAnswer(field, renames.get(String(field._id)));
    }
    return field;
  });
  const byId = new Map(next.map((field) => [String(field._id), field]));
  for (const field of next) {
    if (!Array.isArray(field.displayCondition?.conditions)) continue;
    field.displayCondition = {
      ...field.displayCondition,
      conditions: field.displayCondition.conditions.map((cond) =>
        settleCondition(cond, byId.get(String(cond.fieldId)), renames.get(String(cond.fieldId)), trusted.get(String(cond.fieldId)))
      ),
    };
  }
  return { fields: next, renames };
};
