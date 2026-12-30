/**
 * 홈페이지 초안의 모양과 검사. 그리는 것은 화면이 한다(frontend/src/components/samples/siteDraft.ts).
 * AI는 구역의 내용과 스타일 이름만 정한다. HTML과 색은 받지 않는다.
 */
import { hasHidden, many, pair, readBlock, readBlocks, shape, text } from "../../kernel/index.js";

export const SITE_LIMITS = Object.freeze({ blocks: 14, ops: 30, title: 120, menu: 7, /** 한 초안에 찾아 넣는 그림. 문서 안에 담기므로 많으면 무겁다 */ pictures: 8 });

const said = (max, need = false) => text(max, { lines: true, need });
const name = text(60, { need: true });
const title = said(80, true);
const heading = { kicker: text(40), title };
const items = (max, textMax = 300, more = {}) => many(shape({ title: name, text: said(textMax), ...more }), max);
/** 사진 자리에 찾아 넣을 그림의 낱말(photos.js) */
const find = text(60);

export const SITE_KINDS = Object.freeze({
  hero: shape({ kicker: text(60), title, text: said(300), go: text(30), more: text(30) }),
  figures: shape({ items: many(shape({ value: text(20, { need: true }), label: text(40, { need: true }) }), 4) }),
  cards: shape({ ...heading, items: items(9) }),
  story: shape({ ...heading, text: many(text(600), 5), photo: text(40), find, flip: (raw) => (raw === true ? true : "") }),
  steps: shape({ ...heading, items: many(shape({ when: text(40, { need: true }), title: name, text: said(300) }), 10) }),
  gallery: shape({ ...heading, items: items(9, 200, { find }) }),
  faq: shape({ ...heading, items: many(shape({ q: text(120, { need: true }), a: said(500, true) }), 10) }),
  facts: shape({ ...heading, rows: many(pair(24, 300), 10) }),
  quote: shape({ text: said(300, true), by: text(60) }),
  call: shape({ title, text: said(200), go: text(30, { need: true }) }),
});
/** 구역과 칸의 이름을 선생님에게 말할 때(kernel/checkSection.js) */
export const SITE_NAMES = Object.freeze({
  hero: "첫머리", figures: "수 구역", cards: "카드 구역", story: "이야기 구역", steps: "차례 구역", gallery: "사진 구역", faq: "묻고 답하기",
  facts: "안내 구역", quote: "인용 구역", call: "끝맺는 말",
  title: "제목", kicker: "윗말", text: "글", items: "항목", rows: "줄", go: "단추", more: "둘째 단추", photo: "사진", find: "사진", menu: "메뉴", foot: "바닥글",
  name: "홈페이지 이름", look: "스타일", blocks: "구역",
});
/** 화면이 꼭 읽는 글이 비었으면 빈 글로 채운다. */
const EMPTY = Object.freeze({
  hero: { kicker: "", text: "" }, story: { kicker: "", photo: "" }, quote: { by: "" }, call: { text: "" },
  cards: { kicker: "" }, steps: { kicker: "" }, gallery: { kicker: "" }, faq: { kicker: "" }, facts: { kicker: "" },
});
const whole = (block) => ({ ...EMPTY[block.kind], ...block, ...(block.items && block.kind !== "faq" && block.kind !== "figures" && { items: block.items.map((one) => ({ text: "", ...one })) }) });

const list = (value) => (Array.isArray(value) ? value : []);

/** 메뉴의 번호는 AI가 1부터 센다. 화면은 0부터 센다. */
const readMenu = (raw, count) =>
  list(raw).flatMap((entry) => {
    const [label, to] = [text(20)(entry?.[0]), Number(entry?.[1])];
    return label && Number.isInteger(to) && to >= 1 && to <= count ? [[label, to - 1]] : [];
  }).slice(0, SITE_LIMITS.menu);

/** 이름과 바닥글은 모든 화면에 늘 보인다. 채울 자리가 든 채로 두지 않고 비운다(check가 따로 알린다). */
const settled = (said) => (said?.includes("(선생님이 채움)") ? "" : said);

/** 새 홈페이지. 구역을 하나라도 버렸으면 메뉴의 번호가 어긋나므로 살아남은 자리로 옮긴다. */
const readSite = (raw) => {
  const asked = list(raw?.blocks).slice(0, SITE_LIMITS.blocks);
  const { blocks, problems, places } = readBlocks(SITE_KINDS, asked, SITE_LIMITS.blocks);
  const menu = readMenu(raw?.menu, asked.length).flatMap(([label, to]) => {
    const now = places.indexOf(to);
    return now < 0 ? [] : [[label, now]];
  });
  return { problems, site: blocks.length ? { name: settled(text(60)(raw?.name)) || settled(text(60)(raw?.title)), menu, blocks: blocks.map(whole), foot: settled(said(200)(raw?.foot)) } : null };
};

const bad = (problem) => ({ problem });
const OPS = Object.freeze({
  set: (raw, { at }) => {
    const n = at(raw.n);
    const block = readBlock(SITE_KINDS, raw.block);
    if (!n) return bad("n에 있는 구역의 번호를 적으세요.");
    return block ? { op: "set", n, block: whole(block) } : bad("block의 kind와 꼭 있어야 하는 글을 확인하세요.");
  },
  insert: (raw, { at }) => {
    const after = raw.after === 0 ? 0 : at(raw.after);
    const block = readBlock(SITE_KINDS, raw.block);
    if (after === null) return bad("after에 앞 구역의 번호(맨 앞이면 0)를 적으세요.");
    return block ? { op: "insert", after, block: whole(block), ...(text(20)(raw.menu) && { menu: text(20)(raw.menu) }) } : bad("block의 kind와 꼭 있어야 하는 글을 확인하세요.");
  },
  remove: (raw, { at }) => (at(raw.n) ? { op: "remove", n: at(raw.n) } : bad("n에 있는 구역의 번호를 적으세요.")),
  move: (raw, { at }) => {
    const [n, after] = [at(raw.n), raw.after === 0 ? 0 : at(raw.after)];
    return n && after !== null && n !== after ? { op: "move", n, after } : bad("n과 after에 있는 구역의 번호를 적으세요.");
  },
  text: (raw, { at, textOf }) => {
    const n = at(raw.n);
    const [from, to] = [String(raw.from ?? "").trim(), text(600)(raw.to)];
    if (!n || !from) return bad("n과 from을 적으세요.");
    return textOf(n).some((line) => line.includes(from)) ? { op: "text", n, from, to } : bad(`${n}번 구역의 한 줄 안에 「${from.slice(0, 40)}」가 없습니다. 있는 글자 그대로 적으세요.`);
  },
  name: (raw) => (text(60)(raw.text) ? { op: "name", text: text(60)(raw.text) } : bad("text를 적으세요.")),
  foot: (raw) => (said(200)(raw.text) ? { op: "foot", text: said(200)(raw.text) } : bad("text를 적으세요.")),
});

const readEdits = (raw, view) => {
  const at = (n) => (Number.isInteger(n) && n >= 1 && n <= view.sections.length ? n : null);
  const textOf = (n) => view.sections[n - 1].lines;
  const read = list(raw?.edits).slice(0, SITE_LIMITS.ops).map((op) => {
    const value = Object.hasOwn(OPS, op?.op) ? OPS[op.op](op, { at, textOf }) : bad("쓸 수 없는 op입니다.");
    return { name: String(op?.op ?? "op 없음").slice(0, 20), value: !value.problem && hasHidden(value) ? bad("가려진 값은 다시 적을 수 없습니다. 그 자리는 두세요.") : value };
  });
  return {
    ops: read.flatMap(({ value }) => (value.problem ? [] : value)),
    problems: read.flatMap(({ name: op, value }) => (value.problem ? [`${op}: ${value.problem}`] : [])).slice(0, 8),
  };
};

/**
 * AI 답 → 홈페이지 초안
 * @param {object|null} view 열린 홈페이지(view.js). 우리 스타일의 홈페이지일 때만 구역을 고칠 수 있다
 * @returns {{ title: string, look: string, say: string, site: object|null, ops: object[], checks: string[], problems: string[] }}
 */
export const readSiteDraft = (raw, view) => {
  const { site, problems } = readSite(raw);
  const edits = view && !site ? readEdits(raw, view) : { ops: [], problems: [] };
  return {
    title: text(SITE_LIMITS.title)(raw?.title), look: text(20)(raw?.look), say: said(1000)(raw?.say),
    site, ops: edits.ops, problems: [...problems, ...edits.problems],
    checks: many(text(160), 6)(raw?.check) ?? [],
  };
};
