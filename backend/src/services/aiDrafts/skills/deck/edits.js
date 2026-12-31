/**
 * 열린 발표를 고치는 답의 모양과 검사. 모델은 쪽과 요소를 읽은 번호로 가리키고, 여기서 화면이 아는 번호로 바꾼다.
 * 고치는 것은 화면의 발표 엔진이 한다(frontend/deck/src/draft/edit.ts). 적지 않은 쪽과 요소는 아무도 건드리지 않는다.
 */
import { DECK_LIMITS, readChecks, readPages, text } from "./contract.js";
import { hexColor, readLook } from "./look.js";
import { isDecor } from "./view.js";
import { maskSensitiveText } from "../../../aiSafety.js";

export const EDIT_LIMITS = Object.freeze({ ops: 80, lines: 40, rows: 20, columns: 10 });
/** 이 발표에 있는 그림을 새 쪽에 다시 쓸 때의 번호(화면의 deck/src/draft/edit.ts) */
const KEPT = "item:";
const PAGE = { width: 1280, height: 720 };
const ALIGNS = new Set(["left", "center", "right"]);
/** 가려서 보낸 값. 이 글이 발표에 들어가면 원래 값이 지워진다. */
const HIDDEN = ["[개인정보]", "[연락처]", "[이메일]"];

const list = (value) => (Array.isArray(value) ? value : []);
const bad = (problem) => ({ problem });
const number = (value) => (value === null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value));
const wordy = (value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, DECK_LIMITS.line * 2);

const linesOf = (raw) => (typeof raw === "string" ? raw.split("\n") : list(raw)).map(wordy);

/** 가려 보낸 글이 그대로 돌아오면 원래 글로 되돌린다. 어느 글인지 알 수 없는 가려진 값이 남아 있으면 null */
const revealed = (values, originals) => {
  const sent = originals.map((value) => maskSensitiveText(value).text);
  const found = values.map((value, at) => {
    if (sent[at] === value) return originals[at];
    const same = [...new Set(originals.filter((_, index) => sent[index] === value))];
    return same.length === 1 ? same[0] : value;
  });
  return found.some((value) => HIDDEN.some((mark) => value.includes(mark)) && !originals.includes(value)) ? null : found;
};

const readBox = (raw) => {
  const [x, y, w, h] = [raw?.x, raw?.y, raw?.w, raw?.h].map(number);
  if ([x, y, w, h].includes(null) || w < 8 || h < 8 || x >= PAGE.width || y >= PAGE.height || x + w <= 0 || y + h <= 0) return null;
  return [x, y, w, h].map(Math.round);
};

/** 요소 하나를 고치는 일. item은 그 요소, raw는 모델이 적은 것 */
const ITEM_OPS = {
  text: (raw, item) => {
    if (item.kind !== "text" && item.kind !== "shape") return bad("글이 있는 요소만 text로 고칠 수 있습니다. 표는 rows입니다.");
    const lines = linesOf(raw.lines);
    if (!lines.some(Boolean)) return bad("lines에 고친 뒤의 줄을 모두 적으세요. 지우려면 remove입니다.");
    if (lines.length > EDIT_LIMITS.lines) return bad("줄이 너무 많습니다.");
    const told = revealed(lines, item.lines || []);
    return told ? { lines: told } : bad("가려진 값([연락처] 따위)이 든 줄은 그대로 두세요.");
  },
  rows: (raw, item) => {
    const rows = list(raw.rows).map((row) => list(row).map((cell) => wordy(cell)));
    const width = Math.max(0, ...rows.map((row) => row.length));
    if (item.kind !== "table") return bad("표가 아닙니다.");
    if (!rows.length || !width || rows.length > EDIT_LIMITS.rows || width > EDIT_LIMITS.columns) return bad("rows에 고친 뒤의 표를 머리 줄까지 모두 적으세요.");
    const cells = revealed(rows.flatMap((row) => [...row, ...Array(width - row.length).fill("")]), item.rows.flat());
    return cells ? { rows: rows.map((_, at) => cells.slice(at * width, (at + 1) * width)) } : bad("가려진 값([연락처] 따위)이 든 칸은 그대로 두세요.");
  },
  style: (raw, item) => {
    const size = number(raw.size);
    const [color, fill] = [hexColor(raw.color), hexColor(raw.fill)];
    const look = {
      ...(size >= 8 && size <= 200 && { size: Math.round(size) }), ...(color && { color }), ...(fill && { fill }),
      ...(typeof raw.bold === "boolean" && { bold: raw.bold }), ...(ALIGNS.has(raw.align) && { align: raw.align }),
    };
    if (item.kind === "picture" || item.kind === "other") return bad("글이나 도형, 표의 모양만 바꿀 수 있습니다.");
    return Object.keys(look).length ? look : bad("size, color, bold, align, fill 가운데 바꿀 것을 적으세요.");
  },
  box: (raw, item) => {
    const box = readBox(raw);
    if (item.group) return bad("묶음 안의 요소는 옮길 수 없습니다.");
    return box ? { box } : bad("x, y, w, h를 1280×720 화면 안으로 적으세요.");
  },
  remove: () => ({}),
};
/** 요소의 글을 통째로 다시 쓰는 일. 다 읽지 못한 요소에는 하지 않는다. */
const REWRITES = new Set(["text", "rows"]);

const ALL_SEEN = Object.freeze({ brief: new Set(), unread: new Set() });

/**
 * @param {unknown} raw AI 답
 * @param {ReturnType<import("./view.js").readDeckView>} view
 * @param {{ brief: Set<number>, unread: Set<number> }} seen 글만, 첫머리만 보인 쪽(deckViewText)
 * @returns needs는 자세히 보여야 할 수 있는 일이 있던 쪽(0부터)
 */
export const readEdits = (raw, view, { brief, unread } = ALL_SEEN) => {
  const problems = [];
  const needs = new Set();
  const pages = [];
  const ops = [];
  const pageAt = (n) => (Number.isInteger(Number(n)) ? view.pages[Number(n) - 1] : undefined);
  const itemAt = (page, n) => page?.items[Number(n) - 1];
  const wrongPage = (n) => `${n ?? "?"}쪽은 없습니다. 읽은 쪽 번호(1~${view.pages.length})로 적으세요.`;

  /** 새 쪽들을 pages에 더하고 그 번호를 준다. picture가 수면 그 쪽(page)에 있던 그림이다. */
  const addPages = (values, page) =>
    list(values).flatMap((value) => {
      const kept = itemAt(page, value?.picture);
      return readPages([{ ...value, ...(typeof value?.picture === "number" && { picture: "" }) }]).map((made, at) => {
        const { find, ...rest } = made;
        const [, , width, height] = kept?.box || [];
        const own = kept?.kind === "picture" && at === 0 ? { kept: { id: `${KEPT}${kept.id}`, width, height } } : find && { find };
        return pages.push({ ...rest, ...own }) - 1;
      });
    });

  /** 보여 주지 않은 것을 짐작해 적은 일인가: 첫머리만 본 쪽의 요소, 글만 본 쪽의 자리와 도형 */
  const isBlind = ({ op, at }, page, index) => {
    if (op === "read") return brief.has(index) || unread.has(index);
    const items = ITEM_OPS[op] || op === "picture" ? [at].flat().map((n) => itemAt(page, n)) : [];
    return (unread.has(index) && (op === "redo" || op === "notes" || items.length > 0)) || (brief.has(index) && (op === "box" || items.some((item) => (item ? isDecor(item) : op === "picture"))));
  };

  const PAGE_OPS = {
    background: (one, page) => (hexColor(one.color) ? { page: page.id, color: hexColor(one.color) } : bad("color를 #rrggbb로 적으세요.")),
    notes: (one, page) => {
      if (page.notesCut) return bad(`${one.page}쪽의 메모는 길어 다 읽지 못했으니 고칠 수 없습니다.`);
      const lines = linesOf(one.lines);
      if (lines.length > EDIT_LIMITS.lines) return bad("줄이 너무 많습니다.");
      if (!lines.some(Boolean) && !page.notes) return bad("lines에 발표자 메모를 적으세요.");
      const told = revealed(lines, page.notes || []);
      return told ? { page: page.id, lines: told } : bad("가려진 값([연락처] 따위)이 든 줄은 그대로 두세요.");
    },
    redo: (one, page) => {
      const made = addPages(one.pages, page);
      return made.length ? { page: page.id, pages: made } : bad("pages에 새 쪽의 글을 적으세요.");
    },
    move: (one, page) => {
      const after = Number(one.after) === 0 ? null : pageAt(one.after)?.id;
      return after === undefined || after === page.id ? bad("after에 어느 쪽 뒤로 옮길지 적으세요. 맨 앞은 0입니다.") : { page: page.id, after, to: Number(one.after) };
    },
    delete: (_one, page) => ({ page: page.id }),
    picture: (one, page) => {
      const find = text(one.find, 60);
      const item = itemAt(page, one.at);
      const box = readBox(one);
      if (!find) return bad("find에 찾을 낱말을 적으세요.");
      if (one.at !== undefined && (item?.kind !== "picture" || item.group)) return bad("그림이 아니거나 묶음 안의 그림입니다. 새로 넣으려면 at 없이 x, y, w, h를 적으세요.");
      return item || box ? { page: page.id, ...(item && { item: item.id }), ...(box && { box }), find } : bad("새 그림의 자리를 x, y, w, h로 적으세요.");
    },
  };

  const readOne = (one) => {
    const { op } = one ?? {};
    if (op === "insert") {
      const after = one.after === undefined ? view.page + 1 : Number(one.after);
      if (after !== 0 && !pageAt(after)) return [bad(wrongPage(one.after))];
      const made = addPages(one.pages, null);
      return [made.length ? { after: after ? pageAt(after).id : null, pages: made, n: after } : bad("pages에 새 쪽의 글을 적으세요.")];
    }
    const wanted = one?.page === "all" ? view.pages.map((_, at) => at + 1) : Array.isArray(one?.page) ? one.page : [one?.page];
    return wanted.flatMap((n) => {
      const page = pageAt(n);
      if (!page) return [bad(wrongPage(n))];
      const shown = { n: Number(n) };
      if (isBlind(one, page, n - 1)) {
        needs.add(n - 1);
        return [bad(`${n}쪽은 자세히 읽지 못해 고칠 수 없습니다.`)];
      }
      if (op === "read") return [];
      if (PAGE_OPS[op]) return [{ ...PAGE_OPS[op](one, page), ...shown }];
      if (!ITEM_OPS[op]) return [bad(`「${op}」은(는) 없는 일입니다.`)];
      return (Array.isArray(one.at) ? one.at : [one.at]).map((at) => {
        const item = itemAt(page, at);
        if (!item) return bad(`${n}쪽에 ${at ?? "?"}번 요소가 없습니다.`);
        if (REWRITES.has(op) && item.cut) return bad(`${n}쪽 ${at}번은 글이 길어 다 읽지 못했으니 고칠 수 없습니다.`);
        const read = ITEM_OPS[op](one, item);
        return read.problem ? bad(`${n}쪽 ${at}번: ${read.problem}`) : { page: page.id, item: item.id, ...(item.group && { group: item.group }), ...read, ...shown };
      });
    });
  };

  const given = list(raw?.ops);
  if (given.length > EDIT_LIMITS.ops) problems.push(`한 번에 ${EDIT_LIMITS.ops}가지까지만 할 수 있습니다.`);
  given.slice(0, EDIT_LIMITS.ops).forEach((one) =>
    readOne(one).forEach((read) => (read.problem ? problems.push(read.problem) : ops.push({ op: one.op, ...read }))));
  // 모든 쪽을 지우면 발표가 남지 않는다
  const gone = new Set(ops.filter(({ op }) => op === "delete").map(({ page }) => page));
  if (gone.size >= view.pages.length && !ops.some(({ op }) => op === "insert")) {
    problems.push("모든 쪽을 지울 수는 없습니다.");
    ops.splice(0, ops.length, ...ops.filter(({ op }) => op !== "delete"));
  }
  const title = text(raw?.title, DECK_LIMITS.title);
  return {
    title, ops, pages, needs, problems: [...new Set(problems)].slice(0, 8), checks: readChecks(raw?.check), say: String(raw?.say ?? "").trim().slice(0, 2000),
    style: text(raw?.style),
    look: readLook({ ...view.look, ...raw?.look }, title.length, view.look),
    dress: typeof raw?.look === "string" ? raw.look : "",
  };
};

/** 고치면서 쓴 글. 요청과 자료, 발표에 없는 수를 짚을 때 본다. */
export const editTexts = (ops) => ops.flatMap(({ n, lines, rows }) => (lines || rows ? [{ page: n, texts: lines || rows.flat() }] : []));
