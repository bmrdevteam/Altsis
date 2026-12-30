/**
 * 긴 문서를 번호 붙은 조각으로 나누고, 고친 조각만 갈아 끼워 다시 잇는다. No DB, 모델을 부르지 않는다.
 *
 * 고치지 않은 조각은 원문의 글자(사이의 빈 줄까지) 그대로다. 디자인이 있는 문서는 조각 앞에 디자인의 덩어리 번호를 함께 이어,
 * 다 이은 글에 docDesign이 꾸밈을 다시 입힌다.
 */
import { splitBlocks } from "../../../docDesign/blocks.js";

/** 이보다 긴 덩어리(긴 표·목록·코드)는 줄 사이에서 나눈다. 한 줄만 고치려고 표 전체를 다시 쓰지 않게 한다 */
const PIECE_CHARS = 1200;
const LINED = new Set(["grid", "list"]);

/** 줄 사이에서만 나눈다 */
const byLines = (text) => {
  if (text.length <= PIECE_CHARS) return [text];
  const out = [];
  for (const line of text.split("\n")) {
    const last = out.at(-1);
    if (last !== undefined && last.length + line.length < PIECE_CHARS) out[out.length - 1] = `${last}\n${line}`;
    else out.push(line);
  }
  return out;
};

const pieceUp = (blocks) =>
  blocks
    .flatMap(({ lead, text }, owner) => byLines(text).map((part, at) => ({ owner, lead: at ? "\n" : lead, text: part })))
    .map((piece, at) => ({ ...piece, id: at + 1 }));

/**
 * @typedef {{ id: number, owner: number, lead: string, text: string }} Piece lead는 이 조각 앞에 있던 글자
 * @param {string} source 편집기의 원문
 * @param {null | { blocks: { id: number, text: string }[] }} design docDesign readDesign의 결과
 * @returns {{ pieces: Piece[], tail: string }}
 */
export const splitPieces = (source, design) => {
  if (design) return { pieces: pieceUp(design.blocks.map(({ id, text }, at) => ({ lead: `${at ? "\n\n" : ""}[[${id}]]\n`, text }))), tail: "" };
  const text = String(source || "").replace(/\r\n?/g, "\n");
  let from = 0;
  const blocks = splitBlocks(text).map(({ raw }) => {
    const at = text.indexOf(raw, from);
    const lead = text.slice(from, at);
    from = at + raw.length;
    return { lead, text: raw };
  });
  return { pieces: pieceUp(blocks), tail: text.slice(from) };
};

const kindAt = (text, end) => splitBlocks(text).at(end)?.kind;
/** 표의 줄과 목록의 항목은 앞 줄에 바로 잇는다. 빈 줄을 두면 표가 둘로 갈라진다 */
const glue = (before, added) => {
  const kind = kindAt(added, 0);
  return LINED.has(kind) && kindAt(before, -1) === kind ? "\n" : "\n\n";
};

/**
 * @param {{ pieces: Piece[], tail: string }} whole
 * @param {Map<number, { text?: string, after?: string[] }>} edits text가 ""이면 뺀다. 0번의 after는 맨 앞에 더할 글
 */
export const joinPieces = ({ pieces, tail }, edits) => {
  const first = (edits.get(0)?.after ?? []).join("\n\n");
  let out = first;
  let dropped = null; // 바로 앞에서 뺀 조각
  for (const { id, owner, lead, text } of pieces) {
    const { text: now = text, after = [] } = edits.get(id) ?? {};
    const own = dropped?.owner === owner ? dropped.lead : lead; // 한 덩어리의 앞 조각을 빼면 그 앞 글자는 다음 조각이 이어받는다
    if (now) {
      if (out) out += own.startsWith("\n") ? own : `\n\n${own}`;
      else out = dropped ? own.replace(/^\n+/, "") : own;
      out += now;
    }
    dropped = now ? null : { owner, lead: own };
    for (const added of after) out += out ? `${glue(now || text, added)}${added}` : added;
  }
  return `${out}${tail}`;
};

/** 모델에 보이는 꼴 */
export const showPieces = (pieces) => pieces.map(({ id, text }) => `[[${id}]]\n${text}`).join("\n\n");

/** 앞에서부터 limit 글자까지의 조각. 적어도 하나는 준다 */
export const takePieces = (pieces, limit) => {
  let size = 0;
  const end = pieces.findIndex(({ text }) => (size += text.length) > limit);
  return end < 0 ? pieces : pieces.slice(0, Math.max(end, 1));
};

/** limit 글자 안팎의 묶음들로 */
export const groupPieces = (pieces, limit) => {
  const out = [];
  for (let from = 0; from < pieces.length; from += out.at(-1).length) out.push(takePieces(pieces.slice(from), limit));
  return out;
};

/** 문서의 차례: 제목 줄과 그 번호 */
export const outlineOf = (pieces) =>
  pieces.flatMap(({ id, text }) => (/^\s*#{1,6}\s/.test(text) ? [`[[${id}]] ${text.split("\n")[0].trim()}`] : [])).join("\n");

const EDIT = /^\s*(?:\\?\[){2}(\d{1,5})\s*([+-]?)(?:\\?\]){2}[ \t]*/;

/**
 * 모델이 적은 고친 곳을 읽는다.
 * @param {string} written
 * @param {{ has: (id: number) => boolean }} ids 이번에 보인 번호. 다른 번호는 버린다
 * @returns {{ id: number, sign: string, text: string }[]}
 */
export const readEdits = (written, ids) => {
  const out = [];
  for (const line of String(written || "").replace(/\r\n?/g, "\n").split("\n")) {
    const mark = EDIT.exec(line);
    if (mark) out.push({ id: Number(mark[1]), sign: mark[2], text: line.slice(mark[0].length) });
    else if (out.length) out.at(-1).text += `\n${line}`;
  }
  return out.map((one) => ({ ...one, text: one.text.replace(/^(?:[ \t]*\n)+|\s+$/g, "") })).filter(({ id, sign }) => ids.has(id) || (id === 0 && (sign === "+" || !sign)));
};

/** 고친 곳을 조각마다 모은다. 원문과 같은 글은 고친 것이 아니고, 글 없이 번호만 적은 것은 빼라는 말이 아니다 */
export const collectEdits = (edits, pieces) => {
  const now = new Map(pieces.map(({ id, text }) => [id, text]));
  const out = new Map();
  const at = (id) => out.get(id) ?? out.set(id, {}).get(id);
  for (const { id, sign, text } of edits) {
    if (sign === "-") at(id).text = "";
    else if (sign === "+") text && (at(id).after = [...(at(id).after ?? []), text]);
    else if (text && now.has(id) && text !== now.get(id)) at(id).text = text;
  }
  return out;
};
