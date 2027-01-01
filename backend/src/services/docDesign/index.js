/**
 * 문서의 디자인 지키기(2026-12-27 양식 디자인). 꾸민 문서를 덩어리마다 「모델이 볼 글」과 「꾸밈의 틀」로 나누고, 새 글을 그 틀에 다시 쓴다.
 *
 * 왜: 「이 양식의 스타일을 유지하면서 환경 수업 계획안으로 만들어 주세요」에 모델은 표의 HTML을 읽고도 꾸밈 없는 마크다운으로
 * 새로 썼고, 화면은 그 글로 문서를 통째로 바꿨다. 색과 표를 모델이 옮겨 적게 하면 비싸고(글 900자에 HTML 1만 자) 빠뜨린다.
 * 그래서 모델은 덩어리 번호([[3]])와 글만 주고받고, 꾸밈은 코드가 원문에서 되쓴다. 스타일 종류를 모르므로 어떤 디자인이든 같다. No DB.
 */
import { MARK, MARKS, splitBlocks } from "./blocks.js";
import { formOf, keepsWords, sameForm, sharedForms } from "./forms.js";
import { isNumbered, lineShape, lineText, writeLine } from "./inline.js";
import { pairBlocks } from "./pair.js";
import { readRows, readTable, tableText, writeTable } from "./table.js";

const ALIGNED = /^(<(p|h[1-6])\b[^<>]*>)([\s\S]*)(<\/\2>)\s*$/i;
const HEADING = /^(\s*#{1,6}\s+)([\s\S]*)$/;
const ITEM = /^(\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?|\s*>\s?)(.*)$/;
const STYLED = /<table\b|<(?:p|h[1-6]|span)\b[^<>]*style=/i;

/** 이보다 긴 문서는 한 번에 다시 쓰는 일이 없다. 짝짓기 비용도 여기서 묶인다 */
const MAX_BLOCKS = 1500;

const same = (text) => text;
const itemShape = (raw) => lineShape(ITEM.exec(raw.split("\n")[0])?.[2] ?? "", true);

/** 덩어리 하나의 틀. text는 모델이 볼 글이고, 글이 없는 덩어리(간격·선·장식 표)는 ""이다. */
const readBlock = ({ kind, raw }) => {
  const table = kind === "table" ? readTable(raw) : null;
  if (table) return { kind, raw, table, text: table.rows.some(({ cells }) => cells.some(({ text }) => text)) ? tableText(table) : "" };
  const aligned = kind === "aligned" ? ALIGNED.exec(raw) : null;
  if (aligned) {
    const shape = lineShape(aligned[3], false);
    return { kind, raw, aligned: [aligned[1], aligned[4]], shape, text: lineText(shape) };
  }
  if (kind === "heading") {
    const [, hashes, said] = HEADING.exec(raw);
    const shape = lineShape(said, true);
    return { kind, raw, hashes, shape, text: `${hashes}${lineText(shape)}` };
  }
  if (kind === "text") {
    const shape = lineShape(raw, true);
    return { kind, raw, shape, text: lineText(shape) };
  }
  if (kind === "list" || kind === "quote") {
    const text = raw.replace(/^.*$/gm, (line) => {
      const [, sign, said] = ITEM.exec(line) ?? [null, "", line];
      return `${sign}${lineText(lineShape(said, true))}`;
    });
    return { kind, raw, shape: itemShape(raw), text };
  }
  if (kind === "grid") return { kind, raw, text: raw };
  // 표로 읽지 못한 HTML, 그림, 코드. 원문 그대로 두거나 뺄 수만 있다
  return { kind: kind === "rule" ? "rule" : "kept", raw, text: kind === "rule" ? "" : kind === "image" ? "(그림)" : "(그대로 두는 부분)" };
};

/**
 * 꾸민 문서의 디자인.
 * @param {string} markdown 편집기가 저장한 원문
 * @param {{ mask?: (text: string) => string }} [options] mask: 모델에게 보이기 전에 가리는 함수. 가린 채 돌아온 글은 원문으로 되살린다
 * @returns {null | { blocks: object[], end: string[], outline: string }} 꾸밈이 없거나 너무 긴 글이면 null
 */
export const readDesign = (markdown, { mask = same } = {}) => {
  if (!STYLED.test(String(markdown || ""))) return null;
  const blocks = [];
  let waiting = [];
  for (const read of splitBlocks(markdown).map(readBlock)) {
    // 간격·선·장식, 그리고 글보다 먼저 나오는 그림(교표)은 뒤따르는 덩어리에 딸린다
    if (!read.text || (read.kind === "kept" && !blocks.length)) waiting.push(read.raw);
    else {
      blocks.push({ ...read, id: blocks.length + 1, text: mask(read.text), before: waiting });
      waiting = [];
    }
  }
  if (!blocks.length || blocks.length > MAX_BLOCKS) return null;
  return { blocks, end: waiting, outline: blocks.map(({ id, text }) => `[[${id}]]\n${text}`).join("\n\n") };
};

const plainTable = (text) => {
  const { rows, ruled } = readRows(text);
  const lines = text.split("\n").filter((line) => line.trim());
  return ruled || !rows.length ? text : [lines[0], `|${" --- |".repeat(rows[0].length)}`, ...lines.slice(1)].join("\n");
};

/** 자료 칸에 실으면 꺾쇠가 ‹ ›로 바뀐다(alter/core/untrusted.js). 모델이 그대로 옮겨 적은 줄바꿈을 되돌린다. */
const SHOWN_BREAK = /‹br\s*\/?›/gi;
/** 약한 모델이 번호의 괄호를 마크다운처럼 \\[\\[3\\]\\]로 적거나 본문 전체를 코드 칸에 넣은 것 */
const ESCAPED_MARK = /\\\[\\\[(\d{1,4})\\\]\\\]/g;
const FENCED = /^\s*```(?:markdown|md)?[ \t]*\n([\s\S]*)\n```\s*$/;

/** 번호를 단 덩어리의 표를 마크다운 줄로. 모델이 HTML 표로 답해도 원래 표의 꾸밈을 입힐 수 있다 */
const asLines = (block) => {
  if (block.kind === "grid") return { ...block, raw: plainTable(block.raw) };
  const table = block.kind === "table" && block.id !== undefined ? readTable(block.raw) : null;
  return table ? { ...block, kind: "grid", raw: plainTable(tableText(table)) } : block;
};

/**
 * 모델이 쓴 글에서 덩어리 번호를 떼어 낸다. 글은 어디서든 읽히는 마크다운이 되고, 번호는 그 글에 묶어 따로 준다.
 * @param {string} written
 * @returns {{ content: string, marks: Map<string, number> }}
 */
export const takeMarks = (written) => {
  const shown = String(written || "").replace(SHOWN_BREAK, "<br>").replace(ESCAPED_MARK, "[[$1]]");
  const inside = FENCED.exec(shown)?.[1];
  const source = inside !== undefined && MARK.test(inside) ? inside : shown;
  if (!source.split("\n").some((line) => MARK.test(line))) return { content: source, marks: new Map() };
  const blocks = splitBlocks(source).map(asLines);
  return {
    content: blocks.map(({ raw }) => raw).join("\n\n"),
    marks: new Map(blocks.filter(({ id }) => id !== undefined).map(({ id, raw }) => [formOf(raw), id])),
  };
};

/** 답에 섞인 덩어리 번호를 뺀다 */
export const withoutMarks = (text) => String(text || "").replace(MARKS, "");

const HEAD_SIGN = /^\s*#{1,6}\s+/;
const strip = (raw) => raw.replace(HEAD_SIGN, "").replace(/^\s*>\s?/, "").trim();
const asRows = ({ kind, raw }) => (kind === "grid" ? readRows(raw) : { rows: [[raw.split("\n").map((line) => (HEAD_SIGN.test(line) ? line.trim() : strip(line))).filter(Boolean).join("<br>")]], ruled: false });

const writeItems = ({ shape }, { raw }) =>
  raw.replace(/^.*$/gm, (line) => {
    const [, sign, said] = ITEM.exec(line) ?? [];
    return sign ? `${sign}${writeLine(shape, said)}` : line;
  });
const writers = {
  table: (model, block) => writeTable(model.table, asRows(block)),
  aligned: (model, block) => `${model.aligned[0]}${writeLine(model.shape, strip(block.raw))}${model.aligned[1]}`,
  heading: (model, block, order) => `${model.hashes}${writeLine(model.shape, strip(block.raw).replace(/\n/g, " "), order)}`,
  kept: (model) => model.raw,
  grid: (_model, block) => block.raw,
};
/** 문단·목록·인용은 서로의 글꾸밈을 빌려 쓴다. 목록이 없던 문서에 목록을 더해도 글꼴이 이어진다. */
const writeProse = (model, block) => (block.kind === "text" ? writeLine(model.shape, block.raw) : writeItems(model, block));
const write = (model, block, order) => (writers[model.kind] ?? writeProse)(model, block, order);

const numbered = ({ kind, shape }) => kind === "heading" && isNumbered(shape);

const dressBlocks = (design, blocks) => {
  const news = blocks.filter(({ kind }) => kind !== "rule");
  const used = new Set();
  let order = 0;
  const pairs = pairBlocks(news, design.blocks);
  const parts = pairs.flatMap(({ block, model }) => {
    if (!model) return [block.raw];
    if (numbered(model)) order += 1;
    const lead = used.has(model.id) ? [] : model.before;
    used.add(model.id);
    return [...lead, sameForm(block.raw, model.text) && !numbered(model) ? model.raw : write(model, block, order)];
  });
  const whole = [...parts, ...design.end].join("\n\n");
  if (!keepsWords(pairs.map(({ block, model }) => (model?.kind === "kept" ? "" : block.raw)).join("\n"), whole)) return null;
  const plain = pairs.filter(({ model }) => !model).length;
  return { content: whole, dressed: pairs.length - plain, plain };
};

/**
 * 새 글에 디자인을 입힌다.
 * @param {NonNullable<ReturnType<typeof readDesign>>} design
 * @param {string} content 번호를 뗀 새 글
 * @param {Map<string, number>} [marks] takeMarks가 준 번호
 * @returns {null | { content: string, dressed: number, plain: number }} dressed·plain은 꾸밈을 입힌·입히지 못한 덩어리 수. 글이 하나라도 빠지면 null
 */
export const dress = (design, content, marks = new Map()) =>
  dressBlocks(design, splitBlocks(content).map((block) => ({ ...block, id: marks.get(formOf(block.raw)) })));

/** 번호가 든 글에 바로 입힌다. 글이 같은 덩어리가 여럿인 긴 문서도 번호대로 제 꾸밈을 찾는다. */
export const dressMarked = (design, marked) => dressBlocks(design, splitBlocks(marked).map(asLines));

/** 모델이 본문을 [[0]]으로 시작하면 디자인 없이 쓰겠다는 뜻이다. 말의 뜻은 모델이 가르고 코드는 이 번호만 본다. */
export const wantsPlain = (marks) => marks.size > 0 && [...marks.values()].every((id) => id === 0);

const HAS_PART = 0.25;
/** 이 글이 앞의 글을 고친 것인가: 글자까지 같은 덩어리가 넷에 하나는 남아 있다 */
const continues = (before, content) => before.length > 0 && sharedForms(before, splitBlocks(content).map(({ raw }) => raw)) >= before.length * HAS_PART;
export const comesFromDesign = (design, content) => continues(design.blocks.map(({ text }) => text), content);
export const comesFromText = (text, content) => continues(splitBlocks(text).map(({ raw }) => raw), content);
