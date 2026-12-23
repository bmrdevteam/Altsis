/**
 * 학생 기록(Archive.data[항목])에 바뀐 칸과 줄만 얹는 계산(DB를 읽지 않는다).
 *
 * 전에는 화면이 연 때의 항목 전체를 보내고 서버가 통째로 바꿔, 여러 선생님이 같은 학생 기록을 함께 쓰면
 * 나중에 저장한 쪽이 먼저 저장한 글을 덮었다. 함께 쓰는 것은 기능이라 막지 않고, 무엇을 바꿨는지만 받아 최신 기록에 얹는다.
 *
 * 변경(changes)
 *  - edited:  [{ rowId, base: { 칸: 고치기 전 값 }, values: { 칸: 새 값 } }]  한 줄 기록(object)은 rowId 없이 하나
 *  - added:   [{ rowId, values }]   rowId는 보내는 쪽이 정한다. 같은 저장이 두 번 와도 줄이 두 번 생기지 않는다
 *  - removed: [{ rowId, base }]     base는 지우기 전에 본 줄
 *  - order:   [rowId]               줄 차례를 바꾼 때만(엑셀)
 * 지금 값이 base와 같으면 새 값을 넣고, 이미 새 값이면 그대로 두고, 둘 다 아니면 충돌로 돌려준다(아무것도 바꾸지 않는다).
 *
 * 줄 번호(ROW_ID)
 *  - 여러 줄 기록의 줄을 가리키는 값으로 줄 안에 함께 저장한다. 양식 칸이 아니라 화면·문서·검색에는 내보내지 않는다.
 *  - 번호가 없는 옛 줄은 자리와 내용으로 번호를 만든다(withRowIds). 같은 내용이면 언제 만들어도 같아서,
 *    조회만 한 화면이 아는 번호와 처음 저장할 때 붙는 번호가 맞는다.
 */

import { createHash, randomUUID } from "node:crypto";
import _ from "lodash";

export const ROW_ID = "_rowId";
const ROW_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const CHANGE_MAX = 5000;

const isPlain = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isBlank = (value) => value === undefined || value === null || value === "";
const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

export const isArrayArchive = (item) => String(item?.dataType || "array") === "array";
export const newRowId = () => randomUUID();

/**
 * 두 칸 값이 같은 글인지. 빈칸(없음·null·"")은 서로 같고, 숫자와 숫자 글은 같다(엑셀은 숫자로 읽는다).
 * 파일 칸은 파일(key)로 견준다: 받을 때마다 바뀌는 서명 주소가 다르다고 고친 것이 아니다.
 */
export const sameCell = (a, b) => {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
  if (typeof a === "object" && typeof b === "object") {
    return a.key || b.key ? a.key === b.key : _.isEqual(a, b);
  }
  if (typeof a === "object" || typeof b === "object") return false;
  return String(a) === String(b);
};

const derivedRowId = (row, index) =>
  `r${createHash("sha256").update(`${index}|${JSON.stringify(row)}`).digest("hex").slice(0, 23)}`;

const numbered = (rows) => {
  const used = new Set();
  return (Array.isArray(rows) ? rows : []).map((raw, index) => {
    const row = isPlain(raw) ? raw : {};
    const own = ROW_ID_PATTERN.test(String(row[ROW_ID] ?? "")) && !used.has(row[ROW_ID]);
    const rowId = own ? row[ROW_ID] : derivedRowId(_.omit(row, ROW_ID), index);
    used.add(rowId);
    return { row: { ...row, [ROW_ID]: rowId }, derived: !own };
  });
};

/** 줄마다 번호가 있는 사본. 번호가 있으면 그대로, 없으면 자리와 내용으로 만든다. */
export const withRowIds = (rows) => numbered(rows).map((one) => one.row);

/** 고치는 곳(기록 화면·Alter)에 보내는 항목 값. 여러 줄 기록은 줄마다 번호가 있어, 고친 줄을 번호로 알려 줄 수 있다. */
export const editableSection = (item, value) =>
  isArrayArchive(item) && Array.isArray(value) ? withRowIds(value) : value;

/** 줄 번호를 뺀 값. 줄의 값을 통째로 훑는 곳(문서·건수·Alter)에 넘길 때 쓴다. */
export const withoutRowIds = (value) =>
  Array.isArray(value) ? value.map((row) => (isPlain(row) ? _.omit(row, ROW_ID) : row)) : value;

const setCell = (row, field, value) => {
  if (value === undefined || value === null) delete row[field];
  else row[field] = value;
};

/** 바꾼 칸을 줄에 얹고, 그새 다른 값이 된 칸은 충돌로 모은다. */
const applyCells = (row, { base = {}, values }, conflicts) => {
  for (const [field, value] of Object.entries(values)) {
    if (sameCell(row[field], value)) continue;
    if (sameCell(row[field], base[field])) setCell(row, field, value);
    else conflicts.push({ kind: "cell", rowId: row[ROW_ID], field, mine: value ?? null, theirs: row[field] ?? null });
  }
};

const sameRow = (row, base) => Object.keys(base).every((field) => field === ROW_ID || sameCell(row[field], base[field]));

const reorder = (rows, order) => {
  const place = new Map(order.map((rowId, index) => [rowId, index]));
  const listed = _.sortBy(rows.filter((row) => place.has(row[ROW_ID])), (row) => place.get(row[ROW_ID]));
  // 보낸 쪽이 모르는 줄(그새 다른 사람이 더한 줄)은 제자리에 둔다.
  return rows.map((row) => (place.has(row[ROW_ID]) ? listed.shift() : row));
};

const mergeRows = (current, { edited = [], added = [], removed = [], order }) => {
  const rows = numbered(current);
  const conflicts = [];
  // 번호가 저장되지 않은 줄은 앞줄이 지워지면 자리가 밀려 번호가 달라진다. 그때는 내용이 같은 줄로 찾는다.
  const find = (rowId, base = {}) => {
    const exact = rows.find((one) => one.row[ROW_ID] === rowId);
    if (exact) return exact;
    return Object.keys(base).length ? rows.find((one) => one.derived && !one.claimed && sameRow(one.row, base)) : undefined;
  };
  const claim = (one, rowId) => {
    one.claimed = true;
    one.row[ROW_ID] = rowId;
  };

  for (const edit of edited) {
    const target = find(edit.rowId, edit.base);
    if (!target) {
      conflicts.push({ kind: "rowRemoved", rowId: edit.rowId, mine: edit.values, theirs: null });
      continue;
    }
    claim(target, edit.rowId);
    applyCells(target.row, edit, conflicts);
  }
  for (const { rowId, values } of added) {
    const target = rows.find((one) => one.row[ROW_ID] === rowId);
    if (target) applyCells(target.row, { values }, conflicts);
    else rows.push({ row: { ..._.omitBy(values, _.isNil), [ROW_ID]: rowId }, claimed: true });
  }
  for (const { rowId, base = {} } of removed) {
    const target = find(rowId, base);
    if (!target) continue;
    if (sameRow(target.row, base)) rows.splice(rows.indexOf(target), 1);
    else conflicts.push({ kind: "rowChanged", rowId, mine: null, theirs: withoutRowIds([target.row])[0] });
  }

  const next = rows.map((one) => one.row);
  return { next: order ? reorder(next, order) : next, conflicts };
};

/**
 * 최신 값에 변경을 얹는다. 충돌이 하나라도 있으면 next를 저장하지 않는다.
 * @param {{ dataType?: string }} item 기록 양식 항목
 * @param {unknown} current 지금 저장된 값
 * @param {object} changes 파일 머리의 변경
 * @returns {{ next: object|object[], conflicts: Array<{ kind: "cell"|"rowRemoved"|"rowChanged", rowId?: string, field?: string, mine: unknown, theirs: unknown }> }}
 */
export const mergeArchiveData = (item, current, changes) => {
  if (isArrayArchive(item)) return mergeRows(current, changes);
  const next = isPlain(current) ? { ...current } : {};
  const conflicts = [];
  for (const edit of changes.edited ?? []) applyCells(next, edit, conflicts);
  return { next, conflicts };
};

const changedCells = (before, after, fields) => fields.filter((field) => !sameCell(before[field], after[field]));

/**
 * 고치기 전 값과 고친 값을 견줘 변경을 만든다(서버 안에서 기록을 쓰는 곳: Alter). 화면은 archiveChanges.ts가 같은 일을 한다.
 * 줄은 번호로 짝을 맞추므로 base는 withRowIds를 거친 값이어야 한다.
 */
export const diffArchiveData = (item, base, next) => {
  const editOf = (before, after) => {
    const fields = changedCells(before, after, _.without(_.union(Object.keys(before), Object.keys(after)), ROW_ID));
    if (!fields.length) return null;
    return { base: _.pick(before, fields), values: Object.fromEntries(fields.map((field) => [field, after[field] ?? null])) };
  };
  if (!isArrayArchive(item)) {
    const edit = editOf(isPlain(base) ? base : {}, isPlain(next) ? next : {});
    return { edited: edit ? [edit] : [], added: [], removed: [] };
  }
  const before = new Map((Array.isArray(base) ? base : []).map((row) => [row[ROW_ID], row]));
  const edited = [];
  const added = [];
  for (const row of Array.isArray(next) ? next : []) {
    const old = before.get(row[ROW_ID]);
    if (!old) {
      added.push({ rowId: newRowId(), values: _.omit(row, ROW_ID) });
      continue;
    }
    before.delete(row[ROW_ID]);
    const edit = editOf(old, row);
    if (edit) edited.push({ rowId: row[ROW_ID], base: _.omit(old, ROW_ID), values: edit.values });
  }
  return { edited, added, removed: [...before.values()].map((row) => ({ rowId: row[ROW_ID], base: _.omit(row, ROW_ID) })) };
};

/**
 * 받은 변경의 모양과 칸 이름을 본다. 어긋나면 그 칸 이름(또는 "changes"), 맞으면 null.
 * @param {{ dataType?: string, fields?: Array<{ label: string }> }} item
 */
export const invalidChange = (item, changes) => {
  if (!isPlain(changes)) return "changes";
  const array = isArrayArchive(item);
  const lists = ["edited", "added", "removed"].map((key) => changes[key] ?? []);
  if (lists.some((list) => !Array.isArray(list)) || _.sumBy(lists, "length") > CHANGE_MAX) return "changes";
  const [edited, added, removed] = lists;
  if (!array && (added.length || removed.length || changes.order)) return "changes";
  if (changes.order !== undefined && (!Array.isArray(changes.order) || changes.order.some((rowId) => typeof rowId !== "string"))) return "changes";

  const labels = new Set((item?.fields ?? []).map((field) => field?.label));
  for (const one of [...edited, ...added, ...removed]) {
    if (!isPlain(one) || (array && !ROW_ID_PATTERN.test(String(one.rowId ?? "")))) return "changes";
    if (has(one, "base") && !isPlain(one.base)) return "changes";
  }
  for (const one of [...edited, ...added]) {
    if (!isPlain(one.values)) return "changes";
    const unknown = Object.keys(one.values).find((field) => !labels.has(field));
    if (unknown !== undefined) return unknown;
  }
  return null;
};

/**
 * 항목 전체를 받은 저장(바뀐 화면을 아직 받지 않은 탭)에 지금 줄의 번호를 이어 준다.
 * 내용이 같은 줄에 먼저, 남은 줄은 같은 자리에 잇는다. 이어 줄 줄이 없으면 새 번호다.
 */
export const adoptRowIds = (current, rows) => {
  const before = withRowIds(current);
  const left = new Set(before);
  const take = (row) => {
    left.delete(row);
    return row[ROW_ID];
  };
  const list = (Array.isArray(rows) ? rows : []).map((row) => _.omit(isPlain(row) ? row : {}, ROW_ID));
  const same = list.map((row) => {
    const hit = [...left].find((old) => sameRow(old, row) && sameRow(row, old));
    return hit ? take(hit) : null;
  });
  return list.map((row, index) => ({
    ...row,
    [ROW_ID]: same[index] ?? (left.has(before[index]) ? take(before[index]) : newRowId()),
  }));
};
