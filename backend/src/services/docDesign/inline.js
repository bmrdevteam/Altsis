/**
 * 꾸민 글 한 줄 읽기와 새 글 입히기(services/docDesign). 줄을 「같은 꾸밈의 조각」으로 나누고, 앞뒤의 표시(번호·■·●)와
 * 바탕 꾸밈, 굵게 쓴 곳의 꾸밈을 알아낸 뒤 새 글을 같은 꾸밈으로 쓴다. 색 이름이나 스타일 종류는 모른다. No DB.
 */

const TOKEN = /<(\/?)([a-z][a-z0-9-]*)\b[^<>]*>|\*\*/gi;
/** 겹쳐 감싼 태그의 한도. 편집기가 만드는 줄은 몇 겹뿐이다 */
const MAX_WRAPS = 20;
const VOID = new Set(["img", "input", "hr", "wbr"]);
const BOLD_TAGS = new Set(["strong", "b"]);
const ENTITIES = { "&nbsp;": "\u00a0", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };

const decode = (text) => text.replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (one) => ENTITIES[one]);
/** 이어진 빈칸은 화면에서 하나로 줄어든다. 써넣을 자리가 남도록 줄지 않는 빈칸으로 둔다. */
const encode = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/ {2,}/g, (spaces) => "\u00a0".repeat(spaces.length));

const WORD = /\p{L}/u;
const isBlank = (text) => !text.replace(/\u00a0/g, " ").trim();
const keyOf = (wraps) => wraps.map(({ open }) => open).join("");
const isBold = (wraps) => wraps.some(({ name }) => name === "**" || BOLD_TAGS.has(name));

/**
 * @typedef {{ name: string, open: string, close: string }} Wrap 글을 감싼 태그 하나(마크다운의 굵게는 이름이 「**」)
 * @typedef {{ text: string, wraps: Wrap[], atom?: string }} Run atom은 그림처럼 글이 아닌 것의 원문
 * @param {string} source 한 줄의 원문
 * @param {boolean} markdown 마크다운 줄인가. HTML 표의 칸 안에서는 ** 도 글자다
 * @returns {Run[]}
 */
export const readRuns = (source, markdown) => {
  const stars = markdown && (source.match(/\*\*/g)?.length ?? 0) % 2 === 0;
  const runs = [];
  let open = [];
  let from = 0;
  const push = (raw) => {
    if (!raw) return;
    const text = markdown ? raw : decode(raw);
    const last = runs[runs.length - 1];
    if (last && last.atom === undefined && keyOf(last.wraps) === keyOf(open)) last.text += text;
    else runs.push({ text, wraps: open });
  };
  for (const token of source.matchAll(TOKEN)) {
    const [whole, closing, tag] = token;
    if (!tag && !stars) continue;
    push(source.slice(from, token.index));
    from = token.index + whole.length;
    const name = tag?.toLowerCase() ?? "**";
    if (name === "br") push("\n");
    else if (VOID.has(name)) runs.push({ text: "", wraps: open, atom: whole });
    else if (closing || (!tag && open.some((one) => one.name === name))) {
      const at = open.map((one) => one.name).lastIndexOf(name);
      if (at >= 0) open = open.slice(0, at);
    } else if (open.length < MAX_WRAPS) open = [...open, { name, open: whole, close: tag ? `</${name}>` : "**" }];
  }
  push(source.slice(from));
  return runs;
};

const mostText = (runs) => {
  const sizes = new Map();
  runs.forEach(({ text, wraps }) => {
    const key = keyOf(wraps);
    sizes.set(key, { wraps, size: (sizes.get(key)?.size ?? 0) + text.trim().length });
  });
  return [...sizes.values()].sort((a, b) => b.size - a.size).map(({ wraps }) => wraps);
};

/**
 * 줄의 꼴. lead·tail은 글이 아니라 꾸밈인 조각(번호, ■, ●, 그림), base는 글의 꾸밈, accent는 굵게 쓴 곳의 꾸밈이다.
 * 번호와 기호는 글과 꾸밈이 다를 때만 표시로 본다. 「1. 목표」처럼 글에 이어 쓴 번호는 글이다.
 */
export const lineShape = (source, markdown) => {
  const runs = readRuns(source, markdown);
  const words = runs.filter(({ text }) => WORD.test(text));
  const [base = [], accent = null] = mostText(words.length ? words : runs.filter(({ text }) => !isBlank(text)));
  const plain = ({ text, wraps, atom }) => atom === undefined && (keyOf(wraps) === keyOf(base) || WORD.test(text)) && !isBlank(text);
  const first = runs.findIndex(plain);
  const last = runs.findLastIndex(plain);
  const none = first < 0;
  return {
    markdown,
    base,
    accent,
    lead: none ? runs.filter(({ atom }) => atom !== undefined) : runs.slice(0, first),
    body: none ? [] : runs.slice(first, last + 1),
    tail: none ? [] : runs.slice(last + 1),
  };
};

/** 모델에게 보일 글: 표시는 빼고, 바탕과 다른 꾸밈은 굵게로 적는다. 줄 전체가 굵으면 그것은 꾸밈이라 적지 않는다. */
export const lineText = ({ base, body }) =>
  body
    .map(({ text, wraps, atom }) => {
      if (atom !== undefined) return "";
      if (keyOf(wraps) === keyOf(base) || isBlank(text)) return text;
      const [, before, inner, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
      return `${before}**${inner}**${after}`;
    })
    .join("")
    .replace(/\u00a0/g, " ")
    .trim();

const wrapped = (wraps, inner) => `${wraps.map(({ open }) => open).join("")}${inner}${[...wraps].reverse().map(({ close }) => close).join("")}`;
const rawRun = ({ text, wraps, atom }, markdown) => wrapped(wraps, atom ?? (markdown ? text : encode(text).replace(/\n/g, "<br>")));

const LINK = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
/** HTML 칸 안에서는 마크다운이 글자로 보인다. 링크는 태그로, 목록 기호는 점으로, 나머지 표시는 걷는다. */
const cellHtml = (text) =>
  encode(text.replace(/`([^`\n]+)`/g, "$1").replace(/^[-*]\s+/gm, "• "))
    .replace(LINK, '<a href="$2">$1</a>')
    .replace(/\n/g, "<br>");

const NUMBER = /\d+/;
/** 번호를 다는 제목인가 */
export const isNumbered = ({ lead }) => lead.some(({ text }) => NUMBER.test(text));
const renumber = (text, order) => (order ? text.replace(NUMBER, (was) => String(order).padStart(was.length, "0")) : text);

/** 표시 번호가 있는 줄에 모델이 번호를 또 적었으면 뗀다 */
const withoutOwnNumber = (shape, text) => (isNumbered(shape) ? text.replace(/^\s*(?:\*\*)?\d{1,2}[.)]?(?:\*\*)?\s+(?=\S)/, "") : text);

/**
 * 이 꼴로 새 글을 쓴다.
 * @param {ReturnType<typeof lineShape>} shape
 * @param {string} text 새 글. 굵게(**)만 꾸밈으로 읽는다
 * @param {number} [order] 번호 표시에 적을 차례
 */
export const writeLine = (shape, text, order) => {
  const { markdown, base, accent, lead, tail } = shape;
  const said = withoutOwnNumber(shape, text.trim());
  const pieces = said.split("**");
  const paired = pieces.length % 2 === 1 ? pieces : [said];
  const whole = paired.length === 3 && !paired[0].trim() && !paired[2].trim();
  const strong = markdown ? { name: "**", open: "**", close: "**" } : { name: "strong", open: "<strong>", close: "</strong>" };
  const bold = accent ?? (isBold(base) ? base : [...base, strong]);
  const written = paired
    .map((piece, i) => (piece ? wrapped(i % 2 && !(whole && isBold(base)) ? bold : base, markdown ? piece : cellHtml(piece)) : ""))
    .join("");
  const marks = (runs) => runs.map((run) => rawRun(run.atom === undefined ? { ...run, text: renumber(run.text, order) } : run, markdown)).join("");
  return `${marks(lead)}${written}${marks(tail)}`;
};
