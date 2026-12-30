/**
 * 발표 초안의 모양과 정리. 화면의 frontend/deck/src/draft/types.ts와 같다.
 * 긴 글은 자르지 않고 쪽을 나눈다(자르면 뜻이 끊긴다). 자리와 글자 크기는 화면이 정한다.
 */
import { maskSensitiveText } from "../../../aiSafety.js";
import { readLook } from "./look.js";

export const DECK_LAYOUTS = Object.freeze(["cover", "ask", "list", "points", "steps", "compare", "table", "big", "end"]);
/** 짜임과 칸의 이름을 선생님에게 말할 때(kernel/checkSection.js) */
export const DECK_NAMES = Object.freeze({
  cover: "표지", ask: "물음", list: "글머리", points: "개념", steps: "순서", compare: "비교", table: "표", big: "큰 글", end: "마무리",
  title: "제목", sub: "작은 제목", kicker: "제목 위의 말", foot: "맨 아래 줄", items: "항목", sides: "양쪽 칸", rows: "표의 줄", num: "큰 수",
  notes: "발표자 메모", picture: "그림", look: "스타일", style: "디자인", design: "디자인", layout: "짜임", pages: "쪽",
});
export const DECK_MODES = Object.freeze(["layout", "free"]);
export const DECK_LIMITS = Object.freeze({ pages: 20, defaultPages: 10, checks: 8, title: 120, line: 400, notes: 2000 });

/** 짜임마다 한 쪽에 놓는 항목 수 */
const ROOM = { points: 4, steps: 5, list: 6, end: 6 };
const COLUMNS = 5;
const ROWS = 8;
const SIDE_ITEMS = 5;

export const text = (value, max = DECK_LIMITS.line) =>
  maskSensitiveText(String(value ?? "").replace(/\s+/g, " ").trim()).text.slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);

/** {h, t} 또는 글 한 줄. 이름이 없으면 설명을 이름으로 */
const readItem = (raw) => {
  const plain = typeof raw === "string" || typeof raw === "number";
  const h = text(plain ? raw : raw?.h);
  const t = plain ? "" : text(raw?.t);
  if (!h && !t) return null;
  return h && t ? { h, t } : { h: h || t };
};
const readItems = (raw) => list(raw).map(readItem).filter(Boolean);

const readRows = (raw) => {
  const rows = list(raw).map((row) => list(row).slice(0, COLUMNS).map((cell) => text(cell))).filter((row) => row.some(Boolean));
  const width = Math.max(0, ...rows.map((row) => row.length));
  return rows.length > 1 && width > 1 ? rows.map((row) => [...row, ...Array(width - row.length).fill("")]) : null;
};

const chunk = (values, size) =>
  Array.from({ length: Math.ceil(values.length / size) }, (_, at) => values.slice(at * size, (at + 1) * size));

/** 항목이 하나뿐인 쪽은 나란히 놓을 것이 없어 글머리로 둔다. */
const withItems = (base, layout, items) => {
  const kind = items.length < 2 && (layout === "points" || layout === "steps") ? "list" : layout;
  return chunk(items, ROOM[kind]).map((part) => ({ ...base, layout: kind, items: part }));
};

/** AI가 준 쪽 하나를 쪽 여럿으로. 칸이 비어 그 짜임으로 만들 수 없으면 남은 글로 글머리 쪽을 만든다. */
const readPage = (raw) => {
  const layout = DECK_LAYOUTS.includes(raw?.layout) ? raw.layout : "list";
  const title = text(raw?.title, DECK_LIMITS.title);
  if (!title) return [];
  const sub = text(raw?.sub);
  const find = text(raw?.picture, 60);
  const base = { title, ...(find && { find }) };
  const [kicker, foot] = [text(raw?.kicker, 40), text(raw?.foot, 80)];
  if (layout === "cover") return [{ ...base, layout, ...(sub && { sub }), ...(kicker && { kicker }), ...(foot && { foot }) }];
  if (layout === "ask") return [{ ...base, layout, ...(sub && { sub }) }];

  const items = readItems(raw?.items);
  const sides = list(raw?.sides).slice(0, 2).map((side) => ({ h: text(side?.h), items: readItems(side?.items) }));
  const rows = readRows(raw?.rows);
  const num = text(raw?.num, 40);
  if (layout === "big" && num) return [{ ...base, layout, num, ...(sub && { sub }) }];
  if (layout === "compare" && sides.length === 2 && sides.every((side) => side.h && side.items.length)) {
    const [left, right] = sides.map((side) => chunk(side.items, SIDE_ITEMS));
    // 한쪽만 다음 쪽으로 넘어가면 빈 칸이 생기므로 양쪽이 함께 있을 때만 나눈다.
    if (left.length === right.length) {
      return left.map((part, at) => ({ ...base, layout, sides: [{ h: sides[0].h, items: part }, { h: sides[1].h, items: right[at] }] }));
    }
  }
  if (layout === "table" && rows) {
    const [head, ...body] = rows;
    return chunk(body, ROWS - 1).map((part) => ({ ...base, layout, rows: [head, ...part] }));
  }
  const rest = items.length
    ? items
    : rows
      ? rows.slice(1).map(([h, ...cells]) => ({ h: h || cells.find(Boolean) || "", t: cells.filter(Boolean).join(", ") }))
      : [...sides.flatMap((side) => [...(side.h ? [{ h: side.h }] : []), ...side.items]), ...[num, sub].filter(Boolean).map((h) => ({ h }))];
  return rest.length ? withItems(base, ROOM[layout] ? layout : "list", rest) : [{ ...base, layout: "ask" }];
};

/** 색을 고르지 못했을 때 정해 둔 색 가운데 하나를 고르는 수. 같은 제목이면 늘 같다. */
const seedOf = (value) => [...value].reduce((sum, char) => sum + char.codePointAt(0), 0);

const readNotes = (raw) => String(raw ?? "").split("\n").map((line) => text(line, DECK_LIMITS.notes)).filter(Boolean).join("\n").slice(0, DECK_LIMITS.notes);

/** 쪽 하나로 남았을 때만 그 쪽의 디자인을 함께 둔다. 나뉜 쪽의 글과는 맞지 않는다. 발표자 메모는 첫 쪽에 둔다. */
const readWithDesign = (raw) => {
  const notes = readNotes(raw?.notes);
  const pages = readPage(raw).map((page, at) => ({ ...page, ...(notes && at === 0 && { notes }) }));
  return pages.length === 1 && raw?.design ? [{ ...pages[0], design: raw.design }] : pages;
};

export const readPages = (raw) => list(raw).flatMap(readWithDesign).slice(0, DECK_LIMITS.pages);
export const readChecks = (raw) => [...new Set(list(raw).map((line) => text(line, 160)).filter(Boolean))].slice(0, DECK_LIMITS.checks);

/**
 * AI 답 → 발표 초안(그림과 쪽 디자인은 아직 없다). 쪽이 하나도 없으면 null
 * 쪽의 find는 찾을 그림의 낱말, design은 AI가 함께 보낸 쪽 디자인(아직 보지 않은 것)이다.
 */
export const readDeck = (raw) => {
  const pages = readPages(raw?.pages);
  if (!pages.length) return null;
  const title = text(raw?.title, DECK_LIMITS.title) || pages[0].title;
  return { title, look: readLook(raw?.look, seedOf(title)), dress: typeof raw?.look === "string" ? raw.look : "", style: text(raw?.style), pages, fixed: readChecks(raw?.fixed), checks: readChecks(raw?.check) };
};

/** 쪽에 보여야 하는 글. 「자유」로 그린 쪽에 빠진 글이 없는지 볼 때 쓴다. */
export const pageTexts = ({ title, sub, num, kicker, foot, items = [], sides = [], rows = [] }) =>
  [title, sub, num, kicker, foot, ...items.flatMap(({ h, t }) => [h, t]), ...sides.flatMap((side) => [side.h, ...side.items.flatMap(({ h, t }) => [h, t])]), ...rows.flat()].filter(Boolean);

/** 낱말의 수(쉼표를 뺀 꼴). 「2026」·「0.04」 */
const numbersIn = (value) => (String(value).match(/\d[\d,]*(?:\.\d+)?/g) || []).map((found) => found.replace(/,/g, ""));

/**
 * 요청과 자료에 없는 수가 있는 쪽. 한 자리 수(「3가지」)와 차례 번호는 자료에서 세어 나온 것이 많아 뺀다.
 * @param {{ title?: string, page?: number, texts: string[] }[]} written 새 쪽은 title, 고친 쪽은 page(1부터)
 */
export const strangeNumbers = (written, source) => {
  const known = new Set(numbersIn(source));
  return written.flatMap(({ texts, ...where }) => {
    const found = [...new Set(texts.flatMap(numbersIn))].filter((value) => value.length > 1 && !known.has(value));
    return found.length ? [{ ...where, numbers: found.slice(0, 4) }] : [];
  });
};
/** 새로 쓴 쪽들의 글 */
export const newTexts = (pages) => pages.map((page) => ({ title: page.title, texts: [...pageTexts(page), page.notes || ""] }));
