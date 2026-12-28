import type { TSubjectItemName, TSubjectItems, TSubjects } from "types/subjectItems";

/**
 * 교과목 항목의 값을 읽고 엑셀과 맞춘다. 저장 규칙은 서버의 utils/subjectItems.js.
 * 교과목 줄에서 항목은 마지막 칸(과목)의 이름에 붙는다. 앞 칸(교과)의 이름에도 따로 붙일 수 있다.
 */
export const NO_ITEMS: TSubjectItems = { labels: [], names: [] };

/** 출력 양식과 엑셀이 쓰는 이름: `과목/영어` */
export const subjectItemKey = (column: string, label: string) => `${column}/${label}`;

/** 서버와 같은 규칙(SUBJECT_ITEM_LIMITS) */
export const isItemLabel = (label: string) => label !== "" && label.length <= 30 && !label.includes("/");

export type TItemValues = Record<string, string>;

/** 이름마다 붙은 값. 같은 이름의 과목은 값도 하나다. */
export const itemValuesOf = ({ names }: TSubjectItems, column: string) => {
  const byName = new Map(
    names.filter((one) => one.column === column).map((one) => [one.name, Object.fromEntries(one.values.map((v) => [v.label, v.value])) as TItemValues])
  );
  return (name: string): TItemValues => byName.get(name) ?? {};
};

export const itemName = (column: string, name: string, values: TItemValues): TSubjectItemName => ({
  column,
  name,
  values: Object.entries(values).map(([label, value]) => ({ label, value })),
});

/** 한 칸의 서로 다른 이름(나온 차례대로) */
export const columnNames = (data: string[][], index: number) => Array.from(new Set(data.map((row) => row[index] ?? "").filter(Boolean)));

/** 머리글을 바꾸면 그 칸의 값도 새 머리글로 옮겨 적는다. 옛 머리글을 쓰는 지난 학기를 위해 옛 값은 남긴다. */
export const namesForNewLabels = ({ names }: TSubjectItems, before: string[], after: string[]): TSubjectItemName[] => {
  if (before.length !== after.length) return [];
  const taken = new Set(names.map((one) => one.column));
  return before.flatMap((old, i) =>
    old === after[i] || taken.has(after[i]) ? [] : names.filter((one) => one.column === old).map((one) => ({ ...one, column: after[i] }))
  );
};

/** 내려받을 엑셀: 교과목 칸, 과목의 항목, 값이 있는 교과의 항목 */
export const sheetOf = ({ label, data }: TSubjects, items: TSubjectItems): TSubjects => {
  const last = label.length - 1;
  const front = label.flatMap((column, index) => {
    if (index === last) return [];
    const valuesOf = itemValuesOf(items, column);
    const used = items.labels.filter((item) => data.some((row) => valuesOf(row[index])[item]));
    return used.map((item) => ({ head: subjectItemKey(column, item), cell: (row: string[]) => valuesOf(row[index])[item] ?? "" }));
  });
  const valuesOf = itemValuesOf(items, label[last]);
  const back = items.labels.map((item) => ({ head: item, cell: (row: string[]) => valuesOf(row[last])[item] ?? "" }));
  const extra = [...back, ...front];
  return {
    label: [...label, ...extra.map((one) => one.head)],
    data: data.map((row) => [...label.map((_l, i) => row[i] ?? ""), ...extra.map((one) => one.cell(row))]),
  };
};

/**
 * 엑셀의 열마다 교과목 칸인지 항목인지 짐작한다. 화면에서 바꿀 수 있다.
 * 지금 머리글이 파일에 다 있으면 나머지 열은 항목이고, 아니면 이미 있는 항목 이름만 항목이다.
 */
export const guessItemColumns = (heads: string[], label: string[], items: TSubjectItems): boolean[] => {
  const keepsLabel = label.length > 0 && label.every((column) => heads.includes(column));
  return heads.map((head) => (keepsLabel ? !label.includes(head) : head.includes("/") || items.labels.includes(head)));
};

/** 열의 머리글 → 붙을 칸과 항목 이름. `교과/영어`는 교과에, `영어`는 마지막 칸에 붙는다. */
const targetOf = (head: string, label: string[]) => {
  const cut = head.indexOf("/");
  const column = cut < 0 ? label[label.length - 1] : head.slice(0, cut).trim();
  return { index: label.indexOf(column), item: cut < 0 ? head : head.slice(cut + 1).trim() };
};

export type TSheetImport = { subjects: TSubjects; labels: string[]; names: TSubjectItemName[]; badHead?: string };

/** 엑셀의 열을 교과목과 항목으로 나눈다. 파일에 없는 항목의 값은 그대로 두고, 있는 항목의 빈칸은 지운다. */
export const importSheet = (sheet: TSubjects, isItem: boolean[], items: TSubjectItems): TSheetImport => {
  const label = sheet.label.filter((_head, i) => !isItem[i]);
  const rows = sheet.data.map((row) => ({ cells: row.filter((_cell, i) => !isItem[i]), row })).filter((one) => one.cells.some(Boolean));
  const columns = sheet.label.flatMap((head, at) => (isItem[at] ? [{ head, at, ...targetOf(head, label) }] : []));
  const badHead = columns.find((one) => one.index < 0 || !isItemLabel(one.item))?.head;
  const subjects = { label, data: rows.map((one) => one.cells) };
  if (badHead !== undefined || label.length === 0) return { subjects, labels: items.labels, names: [], badHead };

  const names = label.flatMap((column, index) => {
    const mine = columns.filter((one) => one.index === index);
    if (mine.length === 0) return [];
    const valuesOf = itemValuesOf(items, column);
    return columnNames(subjects.data, index).map((name) => {
      const written = rows.filter((one) => one.cells[index] === name);
      // 같은 이름이 여러 줄이면 처음 적힌 값을 쓴다.
      const values = Object.fromEntries(mine.map(({ at, item }) => [item, written.map((one) => one.row[at]).find(Boolean) ?? ""]));
      return itemName(column, name, { ...valuesOf(name), ...values });
    });
  });
  return { subjects, labels: Array.from(new Set([...items.labels, ...columns.map((one) => one.item)])), names };
};
