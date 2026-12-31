/**
 * 관리자 양식 표에 줄·칸을 끼운다. 화면의 frontend editor/functions/tableGrid.ts, editor/parser/tableRepeat.ts와 같은 규칙이다.
 * 두 쪽이 어긋나지 않게 tests/services/__fixtures__/formTableInsert.cases.json을 함께 본다.
 *
 * 표는 늘 네모꼴이다: 합친 칸에 가려진 칸도 자리를 지키고, 합친 칸(왼쪽 위)만 rowSpan·colSpan을 갖는다.
 */
const spanOf = (value) => {
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? 1 : Math.abs(n);
};

/** 가려지지 않은 칸과 그 자리 */
const shownCells = (table) => {
  const covered = table.map((row) => row.map(() => false));
  const shown = [];
  table.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (covered[r][c] || !cell) return;
      shown.push({ cell, r, c });
      for (let y = r; y < Math.min(table.length, r + spanOf(cell.rowSpan)); y += 1) {
        for (let x = c; x < Math.min(table[y].length, c + spanOf(cell.colSpan)); x += 1) covered[y][x] = true;
      }
    })
  );
  return shown;
};

/** `at` 자리에 걸친 합친 칸을 한 줄 늘린다. */
const growAcross = (table, at, span, placeOf) => {
  for (const one of shownCells(table)) {
    const start = placeOf(one);
    if (start < at && start + spanOf(one.cell[span]) > at) one.cell[span] = spanOf(one.cell[span]) + 1;
  }
};

const pointsTo = (cell, by) =>
  cell?.type === "data" && Array.isArray(cell.dataText) && cell.dataText.some((t) => t?.tag === "DATA" && String(t.location || "").startsWith(`${by}//`));

/** 자료를 반복하는 줄. 저장된 수가 없으면 그 자료를 가리키는 칸이 처음 나오는 줄 */
const repeatRowOf = ({ dataRepeat, table }) => {
  const by = String(dataRepeat?.by || "");
  if (!by) return null;
  const raw = dataRepeat.index;
  const saved = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  if (Number.isInteger(saved) && saved >= 0 && saved < table.length) return saved;
  const found = table.findIndex((row) => row.some((cell) => pointsTo(cell, by)));
  return found >= 0 ? found : null;
};

/** 표 자료(block.data)에 줄을 끼운다. 받은 것을 바로 고친다. */
export const insertTableRow = (data, place, newCell) => {
  const at = Math.min(data.table.length, Math.max(0, place));
  const row = repeatRowOf(data);
  if (row !== null) data.dataRepeat = { ...data.dataRepeat, index: row >= at ? row + 1 : row };
  growAcross(data.table, at, "rowSpan", ({ r }) => r);
  data.table.splice(at, 0, Array.from({ length: data.table[0]?.length || 1 }, newCell));
};

/** 표 자료(block.data)에 칸을 끼운다. 받은 것을 바로 고친다. */
export const insertTableColumn = (data, place, newCell) => {
  const at = Math.max(0, place);
  growAcross(data.table, at, "colSpan", ({ c }) => c);
  if (!Array.isArray(data.columns)) data.columns = [];
  data.columns.splice(at, 0, 1);
  for (const row of data.table) row.splice(at, 0, newCell());
};
