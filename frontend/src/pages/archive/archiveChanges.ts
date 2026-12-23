import _ from "lodash";
import { TSchoolFormArchiveField } from "types/schools";

/**
 * 기록 화면이 서버에 보내는 「바뀐 것」. 뜻과 합치는 규칙은 backend/src/services/archiveMerge.js에 있다.
 *
 * 화면이 항목 전체를 보내면 그새 다른 선생님이 저장한 칸과 줄을 덮는다. 처음 읽은 값(base)과 지금 값을 견줘
 * 고친 칸, 더한 줄, 지운 줄만 보내고, 최신 기록에 합치는 일은 서버가 한다.
 */

/** 여러 줄 기록의 줄 번호. 양식 칸이 아니라 화면에는 보이지 않는다. */
export const ROW_ID = "_rowId";

type Cells = Record<string, any>;
type Fields = Pick<TSchoolFormArchiveField, "label" | "type">[] | undefined;

export type ArchiveEdit = { rowId?: string; base: Cells; values: Cells };
export type ArchiveChanges = {
  edited: ArchiveEdit[];
  added: { rowId: string; values: Cells }[];
  removed: { rowId: string; base: Cells }[];
  order?: string[];
};

/** 같은 칸을 다른 사람이 먼저 다르게 저장했을 때 서버가 돌려주는 두 값 */
export type ArchiveConflict = {
  /** cell: 같은 칸을 다르게 씀, rowRemoved: 내가 고친 줄을 다른 사람이 지움, rowChanged: 내가 지운 줄을 다른 사람이 고침 */
  kind: "cell" | "rowRemoved" | "rowChanged";
  rowId?: string;
  field?: string;
  mine: any;
  theirs: any;
};
export type ConflictChoice = "mine" | "theirs";

const isBlank = (value: any) => value === undefined || value === null || value === "";

/** 두 칸 값이 같은 글인지. 서버(archiveMerge.sameCell)와 같은 규칙이다. */
export const sameCell = (a: any, b: any): boolean => {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b);
  if (typeof a === "object" && typeof b === "object") {
    return a.key || b.key ? a.key === b.key : _.isEqual(a, b);
  }
  if (typeof a === "object" || typeof b === "object") return false;
  return String(a) === String(b);
};

export const newRowId = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;

/** 표에서 막 더한 줄에 번호를 붙인다. 표가 같은 줄 객체를 계속 쓰므로 그 객체에 적는다. */
export const ensureRowIds = (rows: Cells[]) => {
  for (const row of rows) if (!row[ROW_ID]) row[ROW_ID] = newRowId();
  return rows;
};

const isFile = (field: { type?: string }) => field.type === "file" || field.type === "file-image";
const labelsOf = (fields: Fields) => (fields ?? []).map((field) => field.label);
/** 여러 줄 기록의 표는 파일 칸을 고치지 못한다. 보내지 않아야 있던 파일이 남는다. */
const rowLabelsOf = (fields: Fields) => labelsOf((fields ?? []).filter((field) => !isFile(field)));

const cellsOf = (row: Cells, labels: string[]) =>
  Object.fromEntries(labels.map((label) => [label, row[label] ?? null]));
const changedLabels = (base: Cells, current: Cells, labels: string[]) =>
  labels.filter((label) => !sameCell(base[label], current[label]));

/** 한 줄 기록에서 바뀐 칸. 바뀐 것이 없으면 null */
export const diffObject = (base: Cells | undefined, current: Cells | undefined, fields: Fields): ArchiveChanges | null => {
  const labels = changedLabels(base ?? {}, current ?? {}, labelsOf(fields));
  if (!labels.length) return null;
  return {
    edited: [{ base: cellsOf(base ?? {}, labels), values: cellsOf(current ?? {}, labels) }],
    added: [],
    removed: [],
  };
};

/** 여러 줄 기록에서 고친 칸·더한 줄·지운 줄. 바뀐 것이 없으면 null */
export const diffRows = (base: Cells[], current: Cells[], fields: Fields): ArchiveChanges | null => {
  const labels = rowLabelsOf(fields);
  const left = new Map(base.map((row) => [row[ROW_ID], row]));
  const changes: ArchiveChanges = { edited: [], added: [], removed: [] };
  for (const row of current) {
    const rowId = row[ROW_ID];
    const before = left.get(rowId);
    if (!before) {
      changes.added.push({ rowId, values: cellsOf(row, labels) });
      continue;
    }
    left.delete(rowId);
    const changed = changedLabels(before, row, labels);
    if (changed.length) changes.edited.push({ rowId, base: cellsOf(before, labels), values: cellsOf(row, changed) });
  }
  changes.removed = Array.from(left.values()).map((row) => ({ rowId: row[ROW_ID], base: cellsOf(row, labels) }));

  const order = current.map((row) => row[ROW_ID]);
  const natural = [
    ...base.map((row) => row[ROW_ID]).filter((rowId) => !left.has(rowId)),
    ...changes.added.map((row) => row.rowId),
  ];
  if (!_.isEqual(order, natural)) changes.order = order;
  return changes.edited.length || changes.added.length || changes.removed.length || changes.order ? changes : null;
};

/** 저장하는 동안에도 쓸 수 있다. 저장된 값에, 보낸 뒤(sent) 더 쓴 칸(now)을 얹는다. */
export const keepTyped = (saved: Cells, sent: Cells, now: Cells, fields: Fields): Cells => ({
  ...saved,
  ..._.pick(now, changedLabels(sent, now, labelsOf(fields))),
});

/** 여러 줄 기록의 keepTyped. 보낸 뒤 더한 줄은 남기고, 지운 줄은 뺀다. */
export const keepTypedRows = (saved: Cells[], sent: Cells[], now: Cells[], fields: Fields): Cells[] => {
  const sentBy = _.keyBy(sent, ROW_ID);
  const nowBy = _.keyBy(now, ROW_ID);
  const savedIds = new Set(saved.map((row) => row[ROW_ID]));
  return [
    ...saved.flatMap((row) => {
      const [before, current] = [sentBy[row[ROW_ID]], nowBy[row[ROW_ID]]];
      if (!before) return [row];
      return current ? [keepTyped(row, before, current, fields)] : [];
    }),
    ...now.filter((row) => !sentBy[row[ROW_ID]] && !savedIds.has(row[ROW_ID])),
  ];
};

/**
 * 고른 대로 변경을 고쳐 다시 보낼 것을 만든다.
 * 내 글이면 base를 방금 본 상대 값으로 바꿔 보낸다. 그사이 또 다른 값이 되었으면 서버가 다시 알려 준다.
 */
export const applyChoices = (
  changes: ArchiveChanges,
  conflicts: ArchiveConflict[],
  choices: ConflictChoice[]
): ArchiveChanges => {
  const next = _.cloneDeep(changes);
  conflicts.forEach((conflict, index) => {
    const mine = choices[index] === "mine";
    const { rowId, field } = conflict;
    const edit = next.edited.find((one) => one.rowId === rowId);
    if (conflict.kind === "cell" && field) {
      if (!edit) return;
      if (mine) edit.base[field] = conflict.theirs;
      else delete edit.values[field];
    } else if (conflict.kind === "rowRemoved" && rowId && edit) {
      next.edited = next.edited.filter((one) => one !== edit);
      if (mine) next.added.push({ rowId, values: { ...edit.base, ...edit.values } });
    } else if (conflict.kind === "rowChanged") {
      if (mine) next.removed = next.removed.map((one) => (one.rowId === rowId ? { ...one, base: conflict.theirs } : one));
      else next.removed = next.removed.filter((one) => one.rowId !== rowId);
    }
  });
  return next;
};

/** 엑셀에서 줄 번호를 적는 열 */
export const EXCEL_ROW_COLUMN = "#_row";

/**
 * 엑셀에서 읽은 줄에 지금 줄의 번호를 이어 준다. 번호 열이 맞으면 그 줄, 없거나 겹치면(줄을 복사해 더함) 내용이 같은 줄,
 * 그것도 없으면 새 줄이다.
 */
export const matchExcelRows = (rows: Cells[], base: Cells[], fields: Fields): Cells[] => {
  const labels = rowLabelsOf(fields);
  const left = new Set(base);
  const take = (find: (row: Cells) => boolean) => {
    const hit = Array.from(left).find(find);
    if (hit) left.delete(hit);
    return hit;
  };
  const byId = rows.map((row) => take((old) => old._id === row._id && !!row[ROW_ID] && old[ROW_ID] === row[ROW_ID]));
  return rows.map((row, index) => {
    const old =
      byId[index] ?? take((one) => one._id === row._id && !changedLabels(one, row, labels).length);
    return old ? { ...old, ...cellsOf(row, labels) } : { ...row, [ROW_ID]: newRowId() };
  });
};

/** 한 줄 기록: 엑셀에 있는 학생의 글 칸만 바꾼다. 엑셀에 없는 학생과 파일 칸은 그대로 둔다. */
export const applyExcelObjects = (rows: Cells[], base: Cells[], fields: Fields): Cells[] => {
  const labels = rowLabelsOf(fields);
  const byArchive = new Map(rows.map((row) => [row._id, row]));
  return base.map((row) => {
    const excel = byArchive.get(row._id);
    return excel ? { ...row, ...cellsOf(excel, labels) } : row;
  });
};
