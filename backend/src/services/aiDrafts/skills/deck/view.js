/** 화면이 보낸 열린 발표를 모델이 읽을 글로. 쪽과 요소는 1부터 센 번호로 가리킨다(화면의 frontend/deck/src/draft/read.ts). */
import { maskSensitiveText } from "../../../aiSafety.js";
import { hexColor, usableLook } from "./look.js";

const LIMITS = Object.freeze({ pages: 200, items: 80, lines: 60, line: 600, rows: 40, columns: 15, id: 120, text: 16000 });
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

/** 열린 발표. 화면이 보내지 않았거나 아직 비어 있으면 null */
export const readDeckView = (raw) => {
  const pages = list(raw?.pages).slice(0, LIMITS.pages).map((page) => ({
    id: String(page?.id ?? "").slice(0, LIMITS.id),
    ...pick("bg", hexColor(page?.bg)),
    items: list(page?.items).slice(0, LIMITS.items).map(readItem),
  }));
  if (!raw?.key || !pages.length) return null;
  const page = Math.min(Math.max(0, Math.trunc(Number(raw.page) || 0)), pages.length - 1);
  return { key: String(raw.key).slice(0, LIMITS.id), page, look: usableLook(raw.look), pages };
};

const itemText = ({ kind, box, group, lines, rows, size, color, fill }, at) =>
  [
    `${at + 1} ${KINDS[kind]} [${box.join(",")}]`,
    size && `${size}pt`, color && `글자 ${color}`, fill && `바탕 ${fill}`, group && "묶음 안",
    lines && JSON.stringify(lines.map(masked)), rows && JSON.stringify(rows.map((row) => row.map(masked))),
  ].filter(Boolean).join(" ");
const pageText = ({ bg, items }, at) => [`### ${at + 1}쪽${bg ? ` 바탕 ${bg}` : ""}`, ...items.map(itemText)].join("\n");
const firstWords = ({ items }) => masked(items.flatMap(({ lines, rows }) => lines || rows?.[0] || []).find(Boolean) || "").slice(0, 60);

/** 요청에 적힌 수와 같은 쪽과 보고 있는 쪽. 긴 발표에서는 이 쪽부터 읽힌다. 쪽 번호가 아닌 수가 섞여도 읽는 차례만 달라진다. */
const namedPages = (request, view) => {
  const named = (String(request).match(/\d+/g) || []).map((n) => Number(n) - 1).filter((at) => view.pages[at]);
  return [...new Set([...named, view.page])];
};

/** @returns {{ text: string, unread: Set<number> }} unread는 길어서 첫머리만 보인 쪽(0부터) */
export const deckViewText = (view, request) => {
  const texts = view.pages.map(pageText);
  const first = namedPages(request, view);
  const order = [...first, ...texts.map((_, at) => at).filter((at) => !first.includes(at))];
  let left = LIMITS.text;
  const unread = new Set(order.filter((at) => {
    left -= texts[at].length;
    return left < 0 && at !== order[0];
  }));
  const shown = view.pages.map((page, at) => (unread.has(at) ? `### ${at + 1}쪽 (길어서 첫머리만) ${firstWords(page)}` : texts[at]));
  return { text: `모두 ${view.pages.length}쪽, 지금 보는 쪽은 ${view.page + 1}쪽\n${shown.join("\n")}`, unread };
};

/** 발표에 있는 글 전부(가리지 않은 것). 없는 수를 짚을 때만 쓰고 모델에 보내지 않는다. */
export const viewWords = ({ pages }) => pages.flatMap(({ items }) => items.flatMap(({ lines, rows }) => lines || rows?.flat() || [])).join("\n");
