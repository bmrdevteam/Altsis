/**
 * 양식에 견본 스타일 여섯 가지를 입힌다. 문서의 docDress·시트의 sheetDress처럼 다 만든 뒤에 코드가 입히고, 글과 자료 칸의 내용은 건드리지 않는다.
 *
 * 양식의 칸은 글자색이 없다(늘 검은 글씨). 그래서 화면의 견본(frontend components/samples/looks.ts)에서 짙은 바탕에 흰 글씨인 머리 칸을
 * 여기서는 같은 색의 옅은 바탕으로 둔다. 종이에 뽑는 1px 줄이라 줄은 화면의 줄보다 한 단계 짙다. No DB.
 */
const SANS = "Pretendard";
const SERIF = "Noto Serif KR";
const PAPER = "#ffffff";
const line = (borderWidth, borderColor, borderStyle = "solid") => Object.freeze({ borderWidth, borderColor, borderStyle });

/**
 * head: 머리 칸, label: 줄 이름 칸, body: 칸의 줄, edge: 표의 바깥 테두리(없으면 칸의 줄과 같다),
 * frame: 칸에 줄이 없고 바깥만 두른 표(상장)의 테두리, title·section: 양식 제목과 표 위의 작은 제목
 */
export const FORM_LOOKS = Object.freeze({
  // 청람: 남색 바깥 줄 안에 하늘빛 머리
  indigo: { font: SANS, title: ["24px", 700], section: ["15px", 700], head: ["#cfe0f5", 700], label: ["#edf2f9", 600], body: line(1, "#a9bdd8"), edge: line(2, "#1f4e93"), frame: line(4, "#1f4e93") },
  // 단청: 녹청 머리, 상장은 겹줄 테
  dancheong: { font: SERIF, title: ["25px", 700], section: ["15px", 700], head: ["#bcd6cd", 700], label: ["#eef4f1", 600], body: line(1, "#9dbab0"), edge: line(2, "#1f6353"), frame: line(8, "#1f6353", "double") },
  // 백자: 바탕을 거의 두지 않고 가는 글씨와 옅은 줄
  porcelain: { font: SERIF, title: ["22px", 500], section: ["14px", 600], head: ["#eef1f6", 600], label: [PAPER, 600], body: line(1, "#c9d2e0"), edge: line(1, "#8fa6d4"), frame: line(2, "#8fa6d4") },
  // 살구: 살구빛 머리와 따뜻한 줄
  apricot: { font: SANS, title: ["24px", 700], section: ["15px", 700], head: ["#ffd9c2", 700], label: ["#fff1e8", 600], body: line(1, "#edbfa6"), edge: line(2, "#f0a284"), frame: line(6, "#f0a284") },
  // 모눈: 굵은 글씨와 검은 격자
  grid: { font: SANS, title: ["28px", 700], section: ["17px", 700], head: ["#dededa", 700], label: ["#f2f2f0", 700], body: line(1, "#111111"), edge: line(2, "#111111"), frame: line(8, "#111111") },
  // 먹: 먹색 하나, 상장은 겹줄 테
  ink: { font: SERIF, title: ["24px", 700], section: ["15px", 700], head: ["#e4e4e4", 700], label: ["#f4f4f4", 600], body: line(1, "#8c8c8c"), edge: line(2, "#1a1a1a"), frame: line(6, "#1a1a1a", "double") },
});

const PLAIN_BACKS = new Set(["", PAPER, "#fff", "rgb(255, 255, 255)"]);
const LABEL_WEIGHT = 600;
/** 이보다 크게 잡은 제목(상장·증명서)은 크기를 줄이지 않는다. */
const BIG_TITLE = 28;
const TITLE_CHARS = 40;
const SECTION_CHARS = 24;

const plain = (html) => String(html || "").replace(/<[^<>]*>/g, "").replace(/&nbsp;/g, " ").trim();
const backOf = (cell) => String(cell?.backgroundColor || "").toLowerCase();
const hasText = (cell) => cell?.type === "paragraph" && Boolean(plain(cell.data?.text));
const isBare = (cell) => cell?.borderStyle === "none" || cell?.borderWidth === 0;
const isTime = (cell) => cell?.type === "time" || cell?.type === "timeRange";
const isMarked = (cell) => cell?.isHeader === true || (hasText(cell) && (!PLAIN_BACKS.has(backOf(cell)) || Number(cell.fontWeight) >= LABEL_WEIGHT));
const rowsOf = (block) => (block?.type === "table" && Array.isArray(block.data?.table) ? block.data.table.map((row) => (Array.isArray(row) ? row : [])) : []);
const isBareTable = (block) => block?.type === "table" && rowsOf(block).flat().every(isBare);

/** 칸의 구실: head | label | body | bare(줄 없는 칸). 머리나 줄 이름을 하나도 표시하지 않은 표는 자리로 짐작한다. */
const roleReader = (rows) => {
  const marked = rows.flat().some(isMarked);
  const headRow = !marked && rows.length > 1 && rows[0].length > 1 && rows[0].every(hasText);
  return (row, col) => {
    const cell = rows[row][col];
    if (isBare(cell)) return "bare";
    if (cell.isHeader === true || (headRow && row === 0)) return "head";
    if (isMarked(cell) || (col === 0 && isTime(cell))) return "label";
    const next = rows[row][col + 1];
    return !marked && !headRow && hasText(cell) && next && !hasText(next) ? "label" : "body";
  };
};

const cellStyle = (cell, role, look) => {
  const base = { fontFamily: look.font };
  if (role === "bare") return base;
  if (role === "body") return { ...base, ...look.body, ...(PLAIN_BACKS.has(backOf(cell)) ? {} : { backgroundColor: PAPER }) };
  const [backgroundColor, fontWeight] = look[role];
  const align = cell.align || cell.textAlign || "center";
  return { ...base, ...look.body, backgroundColor, fontWeight, align, textAlign: align };
};

const textStyle = ([fontSize, fontWeight], look, data) => ({ fontFamily: look.font, fontSize, fontWeight, ...(data?.textAlign ? {} : { textAlign: "center" }) });

/** 문단: 맨 앞의 짧은 글은 제목, 표나 그래프 바로 위의 짧은 글은 작은 제목, 그 밖은 글꼴만 */
const paragraphStyle = (blocks, index, look) => {
  const { data } = blocks[index];
  const text = plain(data?.text);
  const isLine = text && !/[.?!]$/.test(text);
  const isNumbered = /^\d+[.)]/.test(text);
  const isFirst = blocks.slice(0, index).every(isBareTable);
  if (isLine && isFirst && !isNumbered && text.length <= TITLE_CHARS) {
    const style = textStyle(look.title, look, data);
    return parseInt(data.fontSize, 10) >= BIG_TITLE ? { ...style, fontSize: data.fontSize } : style;
  }
  if (isLine && text.length <= SECTION_CHARS && ["table", "chart"].includes(blocks[index + 1]?.type)) {
    const [fontSize, fontWeight] = look.section;
    return { fontFamily: look.font, fontSize, fontWeight };
  }
  return { fontFamily: look.font };
};

const tableStyle = (block, look) => {
  const hasFrame = Number(block.data?.borderWidth) > 0;
  if (isBareTable(block)) return hasFrame ? { fontFamily: look.font, ...look.frame } : { fontFamily: look.font };
  return { fontFamily: look.font, ...look.edge };
};

/** 같은 모양의 칸끼리 묶는다. 표 하나에 고치기 하나면 된다. */
const cellGroups = (rows, look, isNew) => {
  const roleOf = roleReader(rows);
  const groups = new Map();
  rows.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (!cell || !isNew(cell.id)) return;
      const style = cellStyle(cell, roleOf(r, c), look);
      const key = JSON.stringify(style);
      if (!groups.has(key)) groups.set(key, { style, at: [] });
      groups.get(key).at.push([r, c]);
    })
  );
  return [...groups.values()];
};

/**
 * 스타일을 입히는 고치기(dressBlock) 목록. 화면과 서버의 formDraftApply가 적용한다.
 * @param {object[]} blocks 입힐 블록 전체
 * @param {string} lookId
 * @param {(id: string) => boolean} [isNew] 입힐 블록·칸을 고른다(다듬기에서 새로 넣은 것만 입힐 때)
 * @returns {{ op: "dressBlock", blockId: string, data: object, cells?: { style: object, at: number[][] }[] }[]}
 */
export const formDressOps = (blocks, lookId, isNew = () => true) => {
  const look = Object.hasOwn(FORM_LOOKS, lookId) ? FORM_LOOKS[lookId] : null;
  if (!look || !Array.isArray(blocks)) return [];
  return blocks.flatMap((block, index) => {
    const op = { op: "dressBlock", blockId: String(block?.id || "") };
    if (block?.type === "paragraph") return isNew(block.id) ? [{ ...op, data: paragraphStyle(blocks, index, look) }] : [];
    if (block?.type !== "table") return [];
    const cells = cellGroups(rowsOf(block), look, isNew);
    return cells.length ? [{ ...op, data: isNew(block.id) ? tableStyle(block, look) : {}, cells }] : [];
  });
};

/** 지금 양식이 입고 있는 스타일. 머리·줄 이름 칸의 바탕과 줄 색이 절반 넘게 같아야 한다. 없으면 "" */
export const wornFormLook = (blocks) => {
  const cells = (Array.isArray(blocks) ? blocks : []).flatMap((block) => rowsOf(block).flat()).filter((cell) => cell && !isBare(cell) && isMarked(cell));
  const wears = (look) => (cell) => [look.head[0], look.label[0]].includes(backOf(cell)) && String(cell.borderColor || "").toLowerCase() === look.body.borderColor;
  const found = Object.entries(FORM_LOOKS).find(([, look]) => cells.filter(wears(look)).length * 2 > cells.length);
  return found ? found[0] : "";
};
