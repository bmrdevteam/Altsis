/** 화면이 보낸 열린 발표를 모델이 읽을 글로. 쪽과 요소는 1부터 센 번호로 가리킨다(화면의 frontend/deck/src/draft/read.ts). */
import { maskSensitiveText } from "../../../aiSafety.js";
import { DECK_LOOKS, findLook } from "../../kernel/sampleLooks.js";
import { hexColor, usableLook } from "./look.js";

/** text는 모델에 보내는 글자 수, detailed는 이보다 짧으면 모든 쪽을 자세히 보내는 글자 수 */
const LIMITS = Object.freeze({ pages: 200, items: 80, lines: 60, line: 600, rows: 40, columns: 15, id: 120, notes: 3000, text: 16000, detailed: 3000 });
const KINDS = Object.freeze({ text: "글", shape: "도형", picture: "그림", table: "표", other: "그 밖" });

const list = (value) => (Array.isArray(value) ? value : []);
const line = (value) => String(value ?? "").replace(/[\s\u0000-\u001f]+/g, " ").trim();
const masked = (value) => maskSensitiveText(value).text;
const pick = (key, value) => (value === null || value === undefined ? {} : { [key]: value });

/** 다 읽지 못한 요소는 cut. 그 글을 고쳐 쓰면 읽지 못한 글이 지워진다. */
const readItem = (raw) => {
  const kind = KINDS[raw?.kind] ? raw.kind : "other";
  const lines = Array.isArray(raw?.lines) ? raw.lines.map(line) : null;
  const rows = kind === "table" ? list(raw?.rows).map((row) => list(row).map(line)) : null;
  const cut = (lines || []).length > LIMITS.lines || (rows || []).length > LIMITS.rows
    || [...(lines || []), ...(rows || []).flat()].some((text) => text.length > LIMITS.line) || (rows || []).some((row) => row.length > LIMITS.columns);
  return {
    id: String(raw?.id ?? "").slice(0, LIMITS.id), kind,
    box: list(raw?.box).slice(0, 4).map((value) => Math.round(Number(value) || 0)),
    ...pick("group", raw?.group ? String(raw.group).slice(0, LIMITS.id) : null),
    ...pick("lines", kind === "text" ? (lines || []).slice(0, LIMITS.lines).map((text) => text.slice(0, LIMITS.line)) : null),
    ...pick("rows", rows && rows.slice(0, LIMITS.rows).map((row) => row.slice(0, LIMITS.columns).map((text) => text.slice(0, LIMITS.line)))),
    ...pick("size", Number(raw?.size) > 0 ? Number(raw.size) : null),
    ...pick("color", hexColor(raw?.color)),
    ...pick("fill", hexColor(raw?.fill)),
    ...(cut && { cut }),
  };
};

/** 발표자 메모. 길어서 다 읽지 못했으면 notesCut */
const readNotes = (raw) => {
  const lines = String(raw ?? "").split("\n").map(line);
  if (!lines.some(Boolean)) return {};
  const cut = lines.length > LIMITS.lines || lines.join("\n").length > LIMITS.notes || lines.some((text) => text.length > LIMITS.line);
  return { notes: cut ? lines.join("\n").slice(0, LIMITS.notes).split("\n").slice(0, LIMITS.lines) : lines, ...(cut && { notesCut: true }) };
};

/** 열린 발표. 화면이 보내지 않았거나 아직 비어 있으면 null */
export const readDeckView = (raw) => {
  const pages = list(raw?.pages).slice(0, LIMITS.pages).map((page) => ({
    id: String(page?.id ?? "").slice(0, LIMITS.id),
    ...pick("bg", hexColor(page?.bg)),
    ...readNotes(page?.notes),
    items: list(page?.items).slice(0, LIMITS.items).map(readItem),
  }));
  if (!raw?.key || !pages.length) return null;
  const page = Math.min(Math.max(0, Math.trunc(Number(raw.page) || 0)), pages.length - 1);
  return { key: String(raw.key).slice(0, LIMITS.id), page, look: usableLook(raw.look), wears: findLook(DECK_LOOKS, raw.wears), pages };
};

const words = ({ lines, rows }) => (lines && JSON.stringify(lines.map(masked))) || (rows && JSON.stringify(rows.map((row) => row.map(masked))));
const itemText = (item, at) => {
  const { kind, box, group, size, color, fill } = item;
  return [
    `${at + 1} ${KINDS[kind]} [${box.join(",")}]`,
    size && `${size}pt`, color && `글자 ${color}`, fill && `바탕 ${fill}`, group && "묶음 안", words(item),
  ].filter(Boolean).join(" ");
};
const notesText = ({ notes }) => (notes ? [`발표자 메모 ${JSON.stringify(notes.map(masked))}`] : []);
const pageText = (page, at) => [`### ${at + 1}쪽${page.bg ? ` 바탕 ${page.bg}` : ""}`, ...page.items.map(itemText), ...notesText(page)].join("\n");
/** 자리와 색, 글 없는 도형을 뺀 쪽. 글과 표, 그림은 번호로 고칠 수 있다. */
const briefText = (page, at) => [
  `### ${at + 1}쪽 (글만)`,
  ...page.items.flatMap((item, index) => (isDecor(item) ? [] : [[`${index + 1} ${KINDS[item.kind]}`, item.size && `${item.size}pt`, words(item)].filter(Boolean).join(" ")])),
  ...notesText(page),
].join("\n");
const firstWords = ({ items }) => masked(items.flatMap(({ lines, rows }) => lines || rows?.[0] || []).find(Boolean) || "").slice(0, 60);
const headText = (page, at) => `### ${at + 1}쪽 (첫머리만) ${firstWords(page)}`;

/** 글이 없는 도형. 「글만」 보인 쪽에는 적지 않는다. */
export const isDecor = ({ kind }) => kind === "shape" || kind === "other";

/** 수가 쪽 번호라는 말. 못 알아본 말은 쪽을 말하지 않은 것으로 보아 모든 쪽의 글을 보인다. */
const PAGE_WORDS = Object.freeze({ after: ["쪽", "페이지", "슬라이드"], before: ["page", "pages", "slide", "slides"] });

/** 요청에 적힌 수와 같은 쪽(「3~5」는 사이까지)과, 쪽 번호로 말했는지. 쪽 번호가 아닌 수가 섞이면 한 쪽을 더 자세히 볼 뿐이다. */
const namedPages = (request, view) => {
  const said = String(request);
  const spans = [...said.matchAll(/(\d+)(?:\s*[~∼–-]\s*(\d+))?/g)].map((found) => {
    const [from, to = from] = found.slice(1).filter(Boolean).map(Number);
    const [before, after] = [said.slice(0, found.index).trimEnd().toLowerCase(), said.slice(found.index + found[0].length).trimStart()];
    return {
      pages: view.pages.map((_, at) => at).filter((at) => at + 1 >= from && at + 1 <= to),
      byPage: PAGE_WORDS.after.some((word) => after.startsWith(word)) || PAGE_WORDS.before.some((word) => before.endsWith(word)),
    };
  });
  return { pages: spans.flatMap(({ pages }) => pages), byPage: spans.some(({ pages, byPage }) => byPage && pages.length > 0) };
};

/**
 * 말한 쪽과 보고 있는 쪽은 자세히 보인다. 나머지는 쪽 번호로 말했으면 첫머리만, 아니면 글만 보인다. 짧은 발표는 모두 자세히 보인다.
 * 모델이 더 봐야 하면 read로 부르고(edits.js의 needs), 그 쪽을 also에 담아 다시 부른다.
 * @param {{ also?: Iterable<number>, whole?: boolean }} [wanted] also는 자세히 볼 쪽(0부터), whole은 모두 자세히(한 번에 답을 받아야 할 때)
 * @returns {{ text: string, brief: Set<number>, unread: Set<number> }} brief는 글만, unread는 첫머리만 보인 쪽(0부터)
 */
export const deckViewText = (view, request, { also = [], whole = false } = {}) => {
  const named = namedPages(request, view);
  const full = view.pages.map(pageText);
  const first = [...new Set([...also, ...named.pages, view.page])];
  const order = [...first, ...full.map((_, at) => at).filter((at) => !first.includes(at))];
  const [brief, unread] = [new Set(), new Set()];
  const all = whole || full.join("").length <= LIMITS.detailed;
  let left = LIMITS.text;
  const shown = [];
  order.forEach((at, turn) => {
    const page = view.pages[at];
    const levels = [
      (all || turn < first.length) && [full[at]],
      (all || turn < first.length || !named.byPage) && [briefText(page, at), brief],
      [headText(page, at), unread],
    ].filter(Boolean);
    const [text, mark] = levels.find(([said]) => turn === 0 || said.length <= left) || levels.at(-1);
    mark?.add(at);
    shown[at] = text;
    left -= text.length;
  });
  return { text: `모두 ${view.pages.length}쪽, 지금 보는 쪽은 ${view.page + 1}쪽\n${shown.join("\n")}`, brief, unread };
};

/** 발표에 있는 글 전부(가리지 않은 것). 없는 수를 짚을 때만 쓰고 모델에 보내지 않는다. */
export const viewWords = ({ pages }) => pages.flatMap(({ items, notes = [] }) => [...items.flatMap(({ lines, rows }) => lines || rows?.flat() || []), ...notes]).join("\n");
