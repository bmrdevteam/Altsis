/**
 * 양식 표의 빈 칸을 이름 붙은 채울 자리로 바꾼다. No DB.
 *  - 품목표처럼 열 머리 아래 빈 줄이 이어지면 줄 전체가 한 자리(kind "rows")다: 줄마다 「값 | 값」으로 채우고, 모자라면 줄을 늘린다.
 *  - 그 밖의 빈 칸은 한 칸이 한 자리다. 이름은 줄 머리와 열 머리에서 온다.
 *  - 결재 도장 칸과 서명 칸은 사람이 찍는 자리라 채울 자리로 내지 않는다.
 */

const STAMP = new Set(["담당", "담당자", "협조자", "기안", "기안자", "검토", "결재", "협조", "전결", "계", "부장", "팀장", "과장", "실장", "행정실장", "교무부장", "학년부장", "교감", "교장", "원장", "이사장", "대표", "소장"]);
const SIGN_WORDS = ["서명", "날인", "직인", "도장", "(인)"];
const COUNTER = new Set(["번호", "순번", "연번", "순", "no", "no."]);

const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const short = (text) => String(text || "").replace(/[:：]\s*$/, "").trim().slice(0, 40);
const isNumber = (text) => /^\d{1,3}[.)]?$/.test(String(text || "").trim());
export const isSignName = (name) => SIGN_WORDS.some((word) => squash(name).includes(word));

const NAME_TAILS = ["이름", "성명"];
/** 결재선에 서는 사람(「교감 이름」「부장」)인가. 결재가 돌면서 정해지는 칸이라 쓰는 사람에게 물을 사실이 아니다. */
export const isStampName = (name) => {
  const text = squash(name);
  const tail = NAME_TAILS.find((one) => text.endsWith(one)) || "";
  return STAMP.has(text.slice(0, text.length - tail.length));
};

const uniqueCells = (line) => [...new Set((line || []).filter(Boolean))];
const isFixed = (cell) => Boolean(cell) && !cell.blank && !cell.image && !cell.nested && !cell.marked;

/** 열 머리 줄: 두 칸 이상이고 모두 글이 있는 줄. */
const isHeadRow = (line) => {
  const cells = uniqueCells(line);
  return cells.length >= 2 && cells.every(isFixed);
};

const headOf = (table, r, c) => {
  for (let up = r - 1; up >= 0; up -= 1) {
    const line = table.grid[up];
    if (isHeadRow(line) && line[c]?.row === up) return { cell: line[c], row: up };
  }
  return null;
};

/** 결재 도장 줄: 머리 칸 가운데 절반 넘게 결재 자리 이름이다(품목표의 「담당」 한 칸은 아니다). */
const isStampLine = (line) => {
  const names = uniqueCells(line).filter(isFixed).map((cell) => squash(cell.text)).filter((name) => name !== "결재");
  return names.length >= 2 && names.filter((name) => STAMP.has(name)).length * 2 > names.length;
};

const fillable = (cell, r) => Boolean(cell) && cell.blank && !cell.th && cell.row === r;

/** 이 줄이 품목 줄인가: 열 머리 아래에서 빈 칸이 둘 이상(또는 번호 줄의 한 칸)이고, 나머지는 번호뿐이다. */
const itemLine = (table, r) => {
  const line = table.grid[r];
  const own = uniqueCells(line).filter((cell) => cell.row === r);
  const blanks = own.filter((cell) => fillable(cell, r));
  if (!blanks.length || own.some((cell) => !cell.blank && !isNumber(cell.text))) return null;
  const heads = blanks.map((cell) => headOf(table, r, cell.col));
  if (heads.some((head) => !head || head.row !== heads[0].row)) return null;
  const numbered = own.some((cell) => isNumber(cell.text));
  if (blanks.length < 2 && !numbered) return null;
  if (isStampLine(table.grid[heads[0].row])) return null;
  return { head: heads[0].row, cells: blanks, cols: blanks.map((cell) => cell.col).join(","), names: heads.map((head) => short(head.cell.text)) };
};

const rowBlocks = (table) => {
  const blocks = [];
  let open = null;
  table.grid.forEach((_, r) => {
    const line = itemLine(table, r);
    if (line && open && open.head === line.head && open.cols === line.cols && open.last === r - 1) {
      open.lines.push(line.cells);
      open.last = r;
      return;
    }
    open = line ? { head: line.head, cols: line.cols, names: line.names, first: r, last: r, lines: [line.cells] } : null;
    if (open) blocks.push(open);
  });
  return blocks;
};

const rowSlot = (table, block) => {
  const counter = block.names.findIndex((name) => COUNTER.has(squash(name)));
  const columns = block.names.filter((_, i) => i !== counter);
  if (!columns.length) return null;
  const first = block.lines[0][0];
  const lastLine = block.lines[block.lines.length - 1];
  const last = lastLine[lastLine.length - 1];
  return {
    kind: "rows",
    columns,
    counter,
    lines: block.lines.map((cells) => cells.map(({ start, end, raw }) => ({ start, end, raw }))),
    rowRange: { table, first: block.first, last: block.last },
    count: block.lines.length,
    label: `${columns[0]} 표`,
    name: columns.join(" | "),
    raw: "",
    start: first.start,
    end: last.end,
  };
};

/** 칸 이름: 격자에서 줄 머리·열 머리. */
export const cellName = (table, cell) => {
  const { row: r, col: c } = cell;
  const line = table.grid[r];
  const beside = c > 0 ? line[c - 1] : null;
  const left = line.slice(0, c).filter(isFixed).pop();
  const head = headOf(table, r, c);
  const allTh = head && uniqueCells(table.grid[head.row]).every((one) => one.th);
  const crossed = uniqueCells(line).filter((one) => one.blank && one.row === r).some((one) => line[one.col - 1]?.blank || line[one.col + one.colspan]?.blank);
  if (head && (crossed || allTh || !isFixed(beside))) {
    const lead = left && !isNumber(left.text) ? `${short(left.text)} ` : left ? `${short(left.text)}번 ` : "";
    return `${lead}${short(head.cell.text)}`.trim();
  }
  if (isFixed(beside)) return short(beside.text);
  const above = r > 0 ? table.grid[r - 1][c] : null;
  return isFixed(above) && above.text.length <= 20 ? short(above.text) : left ? short(left.text) : "";
};

/** 표의 빈 칸 자리들. */
export const tableSlots = (tables) => {
  const slots = [];
  for (const table of tables) {
    const inBlock = new Set();
    for (const block of rowBlocks(table)) {
      const slot = rowSlot(table, block);
      if (!slot) continue;
      slots.push(slot);
      for (const cells of block.lines) for (const cell of cells) inBlock.add(cell);
    }
    table.rows.forEach((row, r) => {
      // 그림이 있는 줄은 머리 장식(로고·교표)이다.
      if (row.cells.some((cell) => cell.image)) return;
      for (const cell of row.cells) {
        if (!fillable(cell, r) || inBlock.has(cell)) continue;
        const head = headOf(table, r, cell.col);
        const above = r > 0 && isStampLine(table.grid[r - 1]);
        // 결재선 줄(「담당자 | (빈칸) | 부장 | …」): 직책 바로 옆은 그 사람 이름 자리고, 남는 칸은 자리가 아니다.
        const inLine = isFixed(row.cells[0]) && STAMP.has(squash(row.cells[0].text)) && row.cells.length > 2;
        const beside = cell.col > 0 ? table.grid[r][cell.col - 1] : null;
        const nameOf = inLine && isFixed(beside) && STAMP.has(squash(beside.text));
        if ((inLine && !nameOf) || above || (head && isStampLine(table.grid[head.row]) && head.row === r - 1)) continue;
        const name = cellName(table, cell);
        if (isSignName(name)) continue;
        slots.push({ ...(nameOf ? { kind: "person", optional: true } : {}), cell: table.kind, label: name || "빈칸", name: name || "빈칸", raw: cell.raw, start: cell.start, end: cell.end });
      }
    });
  }
  return slots;
};
