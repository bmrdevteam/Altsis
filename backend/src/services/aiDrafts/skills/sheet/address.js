/** 시트의 칸 주소(A1)와 범위(A1:C3). 줄과 칸 번호는 0부터 센다. 엑셀이 받는 끝(XFD1048576)까지만 주소로 본다. */
const MAX = Object.freeze({ rows: 1048576, columns: 16384 });

export const columnIndex = (name) => [...String(name).toUpperCase()].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;

export const columnName = (index) => {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
};

export const cellAddress = ({ row, column }) => `${columnName(column)}${row + 1}`;

export const readCell = (raw) => {
  const found = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(String(raw ?? "").trim());
  if (!found) return null;
  const cell = { row: Number(found[2]) - 1, column: columnIndex(found[1]) };
  return cell.row >= 0 && cell.row < MAX.rows && cell.column < MAX.columns ? cell : null;
};

export const readColumn = (raw) => {
  const name = String(raw ?? "").trim();
  return /^[A-Za-z]{1,3}$/.test(name) && columnIndex(name) < MAX.columns ? columnIndex(name) : null;
};

/** 「B2:D9」나 「B2」. 끝이 앞에 와도 바로 세운다. */
export const readRange = (raw) => {
  const [from, to = from] = String(raw ?? "").split(":").map(readCell);
  if (!from || !to || String(raw).split(":").length > 2) return null;
  return {
    top: Math.min(from.row, to.row), left: Math.min(from.column, to.column),
    bottom: Math.max(from.row, to.row), right: Math.max(from.column, to.column),
  };
};

export const rangeAddress = ({ top, left, bottom, right }) => {
  const [from, to] = [cellAddress({ row: top, column: left }), cellAddress({ row: bottom, column: right })];
  return from === to ? from : `${from}:${to}`;
};

export const sizeOf = ({ top, left, bottom, right }) => (bottom - top + 1) * (right - left + 1);
