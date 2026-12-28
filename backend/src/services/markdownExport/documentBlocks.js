/**
 * 글 에디터가 보낸 블록 목록을 받아들일 수 있는 모양으로 고른다.
 *
 * 답 글은 서버가 마크다운을 읽어 블록을 만든다(blocks.js). 글 에디터의 문서는 다르다. 에디터는 정렬·글자색·
 * 표 병합을 이미 구조로 알고 있어, 저장 문자열을 서버에서 다시 읽으면 그것을 잃는다. 그래서 에디터가 블록을
 * 직접 보낸다. 바깥에서 온 값이라 여기서 종류·길이·색을 모두 확인하고, 모르는 것은 버린다.
 *
 * blocks.js의 블록에 더해 받는 것:
 *   runs:      { strike?, underline?, color?: "RRGGBB", highlight?: "RRGGBB", script?: "super" | "sub" }, { footnote } (여기에 다는 각주의 글)
 *   heading·paragraph·quote: { align?: "left" | "center" | "right" | "justify" }
 *   paragraph: runs가 비어도 된다(빈 줄)
 *   list item: { checked?: boolean } (할 일 목록)
 *   { type: "grid", cols, rows: [[{ paragraphs: [{ runs, align? }], colspan, rowspan, header?, fill?: "RRGGBB" }]] }
 *   { type: "image", alt }
 *   { type: "pageBreak" }
 *   { type: "toc", entries: [{ level, text }] }
 * 용지 모양은 sanitizePage가 따로 고른다.
 */

export const DOCUMENT_LIMITS = Object.freeze({
  blocks: 5000,
  chars: 400_000,
  runsPerLine: 2000,
  listItems: 2000,
  cols: 63, // Word 표의 최대 열 수
  rows: 2000,
  cellParagraphs: 200,
});

const ALIGN = new Set(["left", "center", "right", "justify"]);
const HEX = /^#?([0-9a-f]{6})$/i;
const safeLink = (url) => (/^(https?:|mailto:)/i.test(String(url || "")) ? String(url).slice(0, 2000) : "");

const hex = (value) => {
  const m = typeof value === "string" ? value.trim().match(HEX) : null;
  return m ? m[1].toUpperCase() : undefined;
};
const align = (value) => (ALIGN.has(value) ? value : undefined);
const int = (value, min, max, fallback) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const compact = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== false));

/** 글자 수 예산. 문서 전체에서 한도를 넘으면 남은 글은 버린다. */
const makeBudget = () => {
  let left = DOCUMENT_LIMITS.chars;
  return (text) => {
    const taken = String(text ?? "").slice(0, left);
    left -= taken.length;
    return taken;
  };
};

const cleanRuns = (runs, take) => {
  if (!Array.isArray(runs)) return [];
  const out = [];
  for (const run of runs.slice(0, DOCUMENT_LIMITS.runsPerLine)) {
    if (!run || typeof run !== "object") continue;
    if (run.break === true) {
      out.push({ text: "", break: true });
      continue;
    }
    if (typeof run.footnote === "string") {
      const footnote = take(run.footnote.slice(0, 2000)).trim();
      if (footnote) out.push({ text: "", footnote });
      continue;
    }
    const text = take(typeof run.text === "string" ? run.text : "");
    if (!text) continue;
    out.push(
      compact({
        text,
        bold: run.bold === true,
        italic: run.italic === true,
        code: run.code === true,
        strike: run.strike === true,
        underline: run.underline === true,
        script: run.script === "super" || run.script === "sub" ? run.script : undefined,
        color: hex(run.color),
        highlight: hex(run.highlight),
        link: safeLink(run.link) || undefined,
      })
    );
  }
  return out;
};

const cleanCell = (cell, take) => {
  const source = cell && typeof cell === "object" ? cell : {};
  const paragraphs = (Array.isArray(source.paragraphs) ? source.paragraphs : [])
    .slice(0, DOCUMENT_LIMITS.cellParagraphs)
    .map((p) => compact({ runs: cleanRuns(p?.runs, take), align: align(p?.align) }));
  return compact({
    paragraphs: paragraphs.length ? paragraphs : [{ runs: [] }],
    colspan: int(source.colspan, 1, DOCUMENT_LIMITS.cols, 1),
    rowspan: int(source.rowspan, 1, DOCUMENT_LIMITS.rows, 1),
    header: source.header === true,
    fill: hex(source.fill),
  });
};

const cleanBlock = (block, take) => {
  if (!block || typeof block !== "object") return null;
  switch (block.type) {
    case "heading":
      return compact({ type: "heading", level: int(block.level, 1, 6, 1), runs: cleanRuns(block.runs, take), align: align(block.align) });
    case "paragraph":
      return compact({ type: "paragraph", runs: cleanRuns(block.runs, take), align: align(block.align) });
    case "quote":
      return compact({ type: "quote", runs: cleanRuns(block.runs, take), align: align(block.align) });
    case "pageBreak":
      return { type: "pageBreak" };
    case "toc":
      return {
        type: "toc",
        entries: (Array.isArray(block.entries) ? block.entries : [])
          .slice(0, DOCUMENT_LIMITS.listItems)
          .map((entry) => ({ level: int(entry?.level, 1, 3, 1), text: take(typeof entry?.text === "string" ? entry.text : "").slice(0, 300) }))
          .filter(({ text }) => text.trim()),
      };
    case "rule":
      return { type: "rule" };
    case "code":
      return { type: "code", text: take(typeof block.text === "string" ? block.text : "") };
    case "image":
      return { type: "image", alt: take(typeof block.alt === "string" ? block.alt : "").slice(0, 300) };
    case "list": {
      const items = (Array.isArray(block.items) ? block.items : []).slice(0, DOCUMENT_LIMITS.listItems).map((item) =>
        compact({
          level: int(item?.level, 0, 4, 0),
          runs: cleanRuns(item?.runs, take),
          checked: typeof item?.checked === "boolean" ? item.checked : undefined,
        })
      );
      // checked: false도 뜻이 있다(빈 네모). compact가 지우므로 다시 붙인다.
      (Array.isArray(block.items) ? block.items : []).slice(0, items.length).forEach((item, idx) => {
        if (item?.checked === false) items[idx].checked = false;
      });
      if (!items.length) return null;
      return { type: "list", ordered: block.ordered === true, start: int(block.start, 0, 99999, 1), items };
    }
    case "grid": {
      const rows = (Array.isArray(block.rows) ? block.rows : [])
        .slice(0, DOCUMENT_LIMITS.rows)
        .map((row) => (Array.isArray(row) ? row : []).slice(0, DOCUMENT_LIMITS.cols).map((cell) => cleanCell(cell, take)));
      if (!rows.length) return null;
      return { type: "grid", cols: int(block.cols, 1, DOCUMENT_LIMITS.cols, 1), rows };
    }
    default:
      return null;
  }
};

/**
 * @param {unknown} input 글 에디터가 보낸 블록 목록
 * @returns {object[]} 받아들인 블록. 목록이 아니면 null.
 */
export const sanitizeDocumentBlocks = (input) => {
  if (!Array.isArray(input)) return null;
  const take = makeBudget();
  const blocks = [];
  for (const raw of input.slice(0, DOCUMENT_LIMITS.blocks)) {
    const block = cleanBlock(raw, take);
    if (block) blocks.push(block);
  }
  return blocks;
};

/** 여백(mm). 화면(frontend utils/pageSetup.ts)과 같다 */
const MARGINS = { narrow: { top: 13, side: 13 }, normal: { top: 20, side: 18 }, wide: { top: 25, side: 30 } };
const NUMBERS = ["auto", "all", "none"];
const line = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 200) : "");

/** 글 에디터가 보낸 용지 모양. 보내지 않았으면 null(답 내려받기와 같은 모양) */
export const sanitizePage = (page) => {
  if (!page || typeof page !== "object") return null;
  return {
    landscape: page.landscape === true,
    margin: Object.hasOwn(MARGINS, page.margin) ? MARGINS[page.margin] : MARGINS.normal,
    header: line(page.header),
    footer: line(page.footer),
    number: NUMBERS.includes(page.number) ? page.number : "auto",
  };
};
