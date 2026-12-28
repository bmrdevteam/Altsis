/**
 * 교과목 항목: 교과목 이름에 붙이는 값(「영어」·「중국어」 이름, 과목 코드 등). No DB.
 *
 * 항목은 학교에 한 벌이고(School.subjectItems) 교과목의 이름으로 찾는다. 학기 교과목(Season.subjects)과
 * 수업·수강에 복사된 이름은 그대로라, 지난 학기와 이미 만든 수업의 문서에도 바로 나온다.
 * 저장 모양: { rev, labels: ["영어"], names: [{ column: "과목", name: "미적분", values: [{ label: "영어", value: "Calculus" }] }] }
 * column은 학기 교과목의 머리글(교과·과목). 이름과 항목에 점이 들어갈 수 있어 객체의 열쇠로 쓰지 않는다.
 */
export const SUBJECT_ITEM_LIMITS = Object.freeze({ labels: 20, label: 30, value: 200, names: 3000 });

const text = (value) =>
  typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
const nameKey = (column, name) => JSON.stringify([column, name]);

/** 출력 양식이 읽는 열쇠: `과목/영어`. 평가 열쇠(`1학기/점수`)와 같은 꼴이다. */
export const subjectItemKey = (column, label) => `${column}/${label}`;

/** 항목 이름으로 쓸 수 있는지. 「/」는 양식의 자료 경로를 가르는 글자다. */
const isLabel = (value) => value !== "" && value.length <= SUBJECT_ITEM_LIMITS.label && !value.includes("/");

const cleanName = (entry) => ({
  column: text(entry?.column),
  name: text(entry?.name),
  values: (Array.isArray(entry?.values) ? entry.values : [])
    .map((one) => ({ label: text(one?.label), value: text(one?.value) }))
    .filter((one) => one.label),
});

/** 저장된 값(없거나 mongoose 문서여도)을 일반 객체로 */
export const readSubjectItems = (stored) => ({
  labels: (stored?.labels || []).map(text).filter(Boolean),
  names: (stored?.names || []).map(cleanName),
});

/**
 * 바꿀 것만 받는다.
 * @param {{ labels?: unknown, rename?: unknown, names?: unknown }} body
 *   labels: 항목 이름 전체(빠진 항목은 값까지 지운다), rename: { from, to }, names: 값을 바꿀 교과목(그 교과목의 값 전체)
 * @returns {string|null} 잘못된 칸 이름
 */
export const subjectItemsInputError = ({ labels, rename, names } = {}) => {
  if (labels === undefined && rename === undefined && names === undefined) return "labels";
  if (labels !== undefined) {
    if (!Array.isArray(labels) || labels.length > SUBJECT_ITEM_LIMITS.labels) return "labels";
    const cleaned = labels.map(text);
    if (!cleaned.every(isLabel) || new Set(cleaned).size !== cleaned.length) return "labels";
  }
  if (rename !== undefined && (!isLabel(text(rename?.from)) || !isLabel(text(rename?.to)))) return "rename";
  if (names !== undefined) {
    if (!Array.isArray(names) || names.length > SUBJECT_ITEM_LIMITS.names) return "names";
    const bad = names
      .map(cleanName)
      .some((one) => !one.column || !one.name || one.values.some(({ value }) => value.length > SUBJECT_ITEM_LIMITS.value));
    if (bad) return "names";
  }
  return null;
};

/**
 * 지금 값에 바꿀 것을 입힌다(이름 바꾸기 → 항목 목록 → 교과목 값 순서).
 * @returns {{ labels: string[], names: object[] } | { error: string }} error는 잘못된 칸 이름
 */
export const applySubjectItems = (stored, { labels, rename, names } = {}) => {
  const current = readSubjectItems(stored);
  let nextLabels = current.labels;
  let relabel = (label) => label;
  if (rename !== undefined) {
    const [from, to] = [text(rename.from), text(rename.to)];
    if (!nextLabels.includes(from) || (from !== to && nextLabels.includes(to))) return { error: "rename" };
    relabel = (label) => (label === from ? to : label);
    nextLabels = nextLabels.map(relabel);
  }
  if (labels !== undefined) nextLabels = labels.map(text);

  const byName = new Map(
    current.names.map((one) => [
      nameKey(one.column, one.name),
      { ...one, values: one.values.map(({ label, value }) => ({ label: relabel(label), value })) },
    ])
  );
  for (const one of (names || []).map(cleanName)) byName.set(nameKey(one.column, one.name), one);

  const known = new Set(nextLabels);
  const nextNames = [...byName.values()]
    .map((one) => ({ ...one, values: one.values.filter(({ label, value }) => value && known.has(label)) }))
    .filter((one) => one.values.length > 0);
  if (nextNames.length > SUBJECT_ITEM_LIMITS.names) return { error: "names" };
  return { labels: nextLabels, names: nextNames };
};

/**
 * 교과목 한 벌의 항목 칸을 만드는 함수. 값이 없는 항목도 빈 글자로 넣는다(문서가 「비어 있음」을 안다).
 * @param {object} stored School.subjectItems
 * @returns {(column: string, name: string) => Record<string, string>}
 */
export const subjectItemCells = (stored) => {
  const { labels, names } = readSubjectItems(stored);
  const byName = new Map(names.map((one) => [nameKey(one.column, one.name), new Map(one.values.map((v) => [v.label, v.value]))]));
  return (column, name) => {
    const values = byName.get(nameKey(column, text(name)));
    return Object.fromEntries(labels.map((label) => [subjectItemKey(column, label), values?.get(label) || ""]));
  };
};

/** 항목 열쇠 → 원래 이름의 열쇠(`과목/영어` → `과목`). 문서가 빈 항목에 원래 이름을 넣을 때 쓴다. */
export const subjectItemBases = (stored, columns) => {
  const { labels } = readSubjectItems(stored);
  return Object.fromEntries([...new Set(columns)].flatMap((column) => labels.map((label) => [subjectItemKey(column, label), column])));
};
