/**
 * 이 대화에서 만든 시트 초안을 고친 뒤, 실제로 달라진 곳. No domain imports.
 *
 * 시트 본문은 모델에 가지 않는다. 고친 결과에 열 이름만 주자 반 평균 줄을 넣고도 「반 평균 줄이 들어갔다는 확인이 없습니다.
 * 빠져 있으면 한 번 더 말씀해 주세요」라고 답했다(2026-12-28 chain2 ch-24b). 발표는 deck/revise.js revisedText가 같은 일을 한다.
 */
const text = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const NAMES_MAX = 6;
const quoted = (names) => `${names.slice(0, NAMES_MAX).map((name) => `「${name.slice(0, 40)}」`).join(", ")}${names.length > NAMES_MAX ? ` 밖에 ${names.length - NAMES_MAX}개` : ""}`;

const pagesOf = (sheet) => (Array.isArray(sheet?.ops) ? sheet.ops : []).filter(({ op, page }) => op === "page" && Array.isArray(page?.columns)).map(({ page }) => page);
const labelsOf = (page) => page.columns.map(({ label }) => text(label)).filter(Boolean);
/** 단위를 붙이거나 뗀 이름(「1주(회)」와 「1주」)은 같은 열이다. */
const bare = (label) => label.replace(/\([^)]*\)/g, "").replace(/\s/g, "");
const isFormula = (value) => typeof value === "string" && value.startsWith("=");

/** 줄의 이름(첫 글자 칸)과 사람이 적은 값. 수식은 줄 번호가 밀리면 글자가 달라져 견주지 않는다. */
const rowsOf = (page) => {
  const named = new Map();
  for (const row of Array.isArray(page.rows) ? page.rows : []) {
    const name = text((Array.isArray(row) ? row : []).find((cell) => typeof cell === "string" && !isFormula(cell) && text(cell)));
    if (!name || named.has(name)) continue;
    named.set(name, row.filter((cell) => cell !== null && cell !== "" && !isFormula(cell)).map(text).sort().join("|"));
  }
  return named;
};
const footOf = (page) => (Array.isArray(page.total) ? text(page.total.find((cell) => text(cell) && !isFormula(cell))) || "합계" : "");

const without = (names, others, key = (name) => name) => {
  const had = new Set(others.map(key));
  return names.filter((name) => !had.has(key(name)));
};

const footChange = (before, after) => {
  if (before === after) return "";
  if (!before) return `맨 아래 「${after}」 줄을 새로 넣음`;
  return after ? `맨 아래 줄이 「${before}」에서 「${after}」 줄로 바뀜` : `맨 아래 「${before}」 줄이 빠짐`;
};

const pageChanges = (before, after) => {
  const [oldLabels, newLabels, oldRows, newRows] = [labelsOf(before), labelsOf(after), rowsOf(before), rowsOf(after)];
  const [columnsIn, columnsOut] = [without(newLabels, oldLabels, bare), without(oldLabels, newLabels, bare)];
  const [oldNames, newNames] = [[...oldRows.keys()], [...newRows.keys()]];
  const [rowsIn, rowsOut] = [without(newNames, oldNames), without(oldNames, newNames)];
  const kept = newNames.filter((name) => oldRows.has(name));
  const edited = kept.filter((name) => oldRows.get(name) !== newRows.get(name));
  return [
    text(after.title) !== text(before.title) ? `새 제목 「${text(after.title)}」` : "",
    columnsIn.length ? `새 열 ${quoted(columnsIn)}` : "",
    columnsOut.length ? `빠진 열 ${quoted(columnsOut)}` : "",
    rowsIn.length ? `새 줄 ${quoted(rowsIn)}` : "",
    rowsOut.length ? `빠진 줄 ${quoted(rowsOut)}` : "",
    edited.length ? `값이 바뀐 줄 ${quoted(edited)}` : "",
    kept.join("\n") !== oldNames.filter((name) => newRows.has(name)).join("\n") ? `줄 순서가 ${quoted(kept)} 차례로 바뀜` : "",
    footChange(footOf(before), footOf(after)),
  ].filter(Boolean);
};

const SAME = 0.5;
/** 앞 시트를 고친 것인가: 앞 열이 절반 넘게 남았는가. 4월 장부처럼 새로 만든 시트는 견주지 않는다. */
const revises = (before, after) => {
  const [had, now] = [labelsOf(before).map(bare), new Set(labelsOf(after).map(bare))];
  const rows = [...rowsOf(before).keys()];
  const newRows = rowsOf(after);
  return had.filter((name) => now.has(name)).length > had.length * SAME && (!rows.length || rows.filter((name) => newRows.has(name)).length > rows.length * SAME);
};

/** @returns {string[]} 앞 시트와 달라진 곳. 한 쪽짜리 시트를 고친 것이 아니면 빈 배열 */
export const sheetChanges = (prior, draft) => {
  const [before, after] = [pagesOf(prior), pagesOf(draft)];
  return before.length === 1 && after.length === 1 && revises(before[0], after[0]) ? pageChanges(before[0], after[0]) : [];
};
