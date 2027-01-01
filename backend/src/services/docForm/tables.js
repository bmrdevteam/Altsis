/**
 * 응답 문서(기안문) 양식의 표를 칸 자리(글자 위치)와 줄·열로 읽는다. HTML 표(편집기)와 마크다운 표를 같은 꼴로 낸다. No DB.
 *
 * 예전에는 빈 칸을 하나씩 보고 바로 왼쪽 글만 이름으로 붙여, 품목표의 칸이 모두 같은 이름(「1」)이나 「빈칸」이 됐다.
 * 이름은 줄 머리와 열 머리가 함께 정하므로 합친 칸(colspan·rowspan)까지 펼친 격자가 먼저 있어야 한다.
 */

const TAG_RE = /<(\/?)(table|tr|td|th)\b([^<>]*)>/gi;
const IMAGE_RE = /data:image|<img\b|!\[[\s\S]*\]\(|<<KEEP_IMAGE_/i;
const MD_RULE_RE = /^[\s|:-]*-{3,}[\s|:-]*$/;

/** 글자만: 태그를 지우고 공백을 하나로. */
export const plainText = (html) =>
  String(html || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(?:p|div|li)>/gi, " ")
    .replace(/<[^<>]+>/g, "")
    .replace(/&nbsp;|&#160;|\u00a0|\u3000/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/\*\*|__(?=\S)/g, "")
    .replace(/\s+/g, " ")
    .trim();

const spanOf = (attrs, name) => {
  const m = String(attrs || "").match(new RegExp(`\\b${name}\\s*=\\s*["']?(\\d+)`, "i"));
  return m ? Math.min(Math.max(Number(m[1]), 1), 60) : 1;
};

const withText = (cell, inner) => {
  const image = IMAGE_RE.test(inner);
  const text = image ? "" : plainText(inner);
  return { ...cell, raw: inner, text, image, blank: !image && !cell.nested && !text };
};

const htmlTables = (src) => {
  const tables = [];
  const stack = [];
  for (const m of src.matchAll(TAG_RE)) {
    const [whole, closing, tag, attrs] = m;
    const name = tag.toLowerCase();
    const top = stack[stack.length - 1];
    if (name === "table") {
      if (!closing) {
        if (top?.cell) top.cell.nested = true;
        stack.push({ kind: "html", start: m.index, rows: [], row: null, cell: null });
      } else if (top) {
        stack.pop();
        tables.push({ kind: "html", start: top.start, end: m.index + whole.length, rows: top.rows });
      }
      continue;
    }
    if (!top) continue;
    if (name === "tr") {
      if (!closing) top.row = { start: m.index, cells: [] };
      else if (top.row) {
        top.rows.push({ ...top.row, end: m.index + whole.length });
        top.row = null;
      }
      continue;
    }
    if (!closing) {
      top.cell = { th: name === "th", start: m.index + whole.length, open: { start: m.index, text: whole }, colspan: spanOf(attrs, "colspan"), rowspan: spanOf(attrs, "rowspan") };
    } else if (top.cell && top.row) {
      top.row.cells.push(withText({ ...top.cell, end: m.index }, src.slice(top.cell.start, m.index)));
      top.cell = null;
    }
  }
  return tables;
};

const mdCells = (line, lineStart) => {
  const cells = [];
  let at = line.indexOf("|") + 1;
  while (at > 0 && at <= line.length) {
    const next = line.indexOf("|", at);
    const end = next < 0 ? line.length : next;
    const inner = line.slice(at, end);
    if (next < 0 && !inner.trim()) break;
    cells.push(withText({ th: false, start: lineStart + at, end: lineStart + end, colspan: 1, rowspan: 1 }, inner));
    if (next < 0) break;
    at = next + 1;
  }
  return cells;
};

const mdTables = (src, taken) => {
  const tables = [];
  let block = [];
  const flush = () => {
    const rule = block.findIndex((line) => MD_RULE_RE.test(line.text));
    if (rule > 0) {
      const rows = block
        .filter((_, i) => i >= rule - 1 && i !== rule)
        .map((line) => ({ start: line.start, end: line.start + line.text.length, cells: mdCells(line.text, line.start) }));
      tables.push({ kind: "md", start: rows[0].start, end: rows[rows.length - 1].end, rows });
    }
    block = [];
  };
  let at = 0;
  for (const text of src.split("\n")) {
    const inHtml = taken.some((table) => at >= table.start && at < table.end);
    if (text.includes("|") && !inHtml) block.push({ text, start: at });
    else flush();
    at += text.length + 1;
  }
  flush();
  return tables;
};

/** 합친 칸을 펼친 격자: grid[줄][열] = 칸(합친 칸은 덮는 자리마다 같은 칸). 칸에는 시작한 줄·열(row·col)을 적는다. */
const gridOf = (rows) => {
  const grid = rows.map(() => []);
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of row.cells) {
      while (grid[r][c]) c += 1;
      Object.assign(cell, { row: r, col: c });
      for (let dr = 0; dr < cell.rowspan && r + dr < rows.length; dr += 1) {
        for (let dc = 0; dc < cell.colspan; dc += 1) grid[r + dr][c + dc] = cell;
      }
      c += cell.colspan;
    }
  });
  return grid;
};

/**
 * @param {string} src 양식 원문
 * @returns {Array<{ kind: "html"|"md", start: number, end: number, rows: object[], grid: object[][] }>} 글 순서대로
 */
export const readTables = (src) => {
  const text = String(src || "");
  const html = htmlTables(text);
  return [...html, ...mdTables(text, html)]
    .filter((table) => table.rows.length)
    .sort((a, b) => a.start - b.start)
    .map((table) => ({ ...table, grid: gridOf(table.rows) }));
};

/** 이 자리를 담은 가장 안쪽 칸과 그 표. 표 밖이면 null. */
export const cellAt = (tables, pos) => {
  let hit = null;
  for (const table of tables) {
    if (pos < table.start || pos > table.end) continue;
    for (const row of table.rows) {
      const cell = row.cells.find((one) => pos >= one.start && pos <= one.end);
      if (cell && (!hit || cell.end - cell.start < hit.cell.end - hit.cell.start)) hit = { table, cell };
    }
  }
  return hit;
};
