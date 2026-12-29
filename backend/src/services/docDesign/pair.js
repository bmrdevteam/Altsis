/**
 * 새 글의 덩어리마다 본보기로 삼을 원문의 덩어리를 고른다(services/docDesign). No DB.
 * 차례: 모델이 적은 번호 → 글이 같은 덩어리 → 앞뒤가 정해진 자리의 덩어리 → 꼴이 가장 닮은 덩어리.
 * 번호가 없어도(고친 글, 번호를 빠뜨린 글) 뒤의 셋으로 이어진다.
 */
import { formOf } from "./forms.js";
import { readRows } from "./table.js";

const PROSE = new Set(["text", "list", "quote"]);
const PLACEHOLDER = /^\s*\([^)\n]*\)\s*$/;
const isBox = ({ table }) => table?.cols === 1;
const isHeadingTag = ({ aligned }) => /^<h[1-6]/i.test(aligned?.[0] ?? "");

/** 이 본보기로 이 글을 쓸 수 있는가 */
const fits = (block, model, { marked = false } = {}) => {
  if (model.kind === "kept") return marked && (PLACEHOLDER.test(block.raw) || block.kind === "other");
  if (block.kind === "grid") return ["table", "grid"].includes(model.kind);
  if (block.kind === "heading") return model.kind === "heading" || isHeadingTag(model) || (marked && (isBox(model) || model.kind === "aligned"));
  if (!PROSE.has(block.kind)) return false;
  if (marked && (isBox(model) || (model.kind === "heading" && !block.raw.includes("\n")))) return true;
  return PROSE.has(model.kind) || (block.kind === "text" && model.kind === "aligned" && (marked || !isHeadingTag(model)));
};

/** 상자 번호 뒤에 표가 아니라 문단으로 이어 쓴 글은 그 상자의 글이다 */
const intoBoxes = (news, byId) => {
  const out = [];
  let box = null;
  for (const block of news) {
    const marked = block.id !== undefined;
    if (!marked && box && PROSE.has(block.kind)) box.raw += `\n${block.raw}`;
    else {
      const next = { ...block };
      out.push(next);
      box = marked && block.kind !== "grid" && isBox(byId.get(block.id) ?? {}) ? next : null;
    }
  }
  return out;
};

const signOf = ({ kind, aligned, hashes = "", shape }) => [kind, aligned?.[0], hashes.trim(), shape?.base.map(({ open }) => open).join("")].join("|");

/** 닮은 정도. usual은 같은 꾸밈의 덩어리가 문서에서 차지하는 몫이라, 드문 제목 줄 대신 흔한 본문 줄을 고르게 한다. */
const likeness = (block, model, usual) => {
  if (block.kind === "heading") return (model.hashes?.trim() === /^\s*(#+)/.exec(block.raw)[1] ? 2 : 0) + usual;
  if (block.kind !== "grid") return (model.kind === block.kind ? 2 : 0) + usual;
  const { rows, ruled } = readRows(block.raw);
  if (!model.table) return 1;
  const head = model.table.rows[0].cells;
  return (
    (model.table.cols === rows[0].length ? 4 : 0) +
    (model.table.headed === (ruled && rows[0].length > 1) ? 2 : 0) +
    (head.every(({ text }, i) => text === rows[0][i]) ? 4 : 0)
  );
};

/**
 * @param {import("./blocks.js").Block[]} news
 * @param {object[]} models readDesign의 덩어리
 * @returns {{ block: object, model: object|null }[]}
 */
export const pairBlocks = (news, models) => {
  const byId = new Map(models.map((model) => [model.id, model]));
  const pairs = intoBoxes(news, byId).map((block) => {
    const marked = byId.get(block.id);
    return { block, model: marked && fits(block, marked, { marked: true }) ? marked : null };
  });

  const taken = new Set(pairs.flatMap(({ model }) => (model ? [model.id] : [])));
  const twins = new Map();
  models.forEach((model) => {
    const form = formOf(model.text);
    twins.set(form, [...(twins.get(form) ?? []), model]);
  });
  pairs.forEach((pair) => {
    const twin = pair.model ? null : (twins.get(formOf(pair.block.raw)) ?? []).find(({ id }) => !taken.has(id));
    if (!twin) return;
    pair.model = twin;
    taken.add(twin.id);
  });

  // 앞뒤 덩어리의 본보기가 정해졌고 그 사이의 수가 같으면 차례대로 짝짓는다
  for (let from = 0; from < pairs.length; from += 1) {
    if (pairs[from].model) continue;
    let to = from;
    while (to < pairs.length && !pairs[to].model) to += 1;
    const [before, after] = [pairs[from - 1]?.model.id ?? 0, pairs[to]?.model.id ?? models.length + 1];
    if (after - before - 1 === to - from) {
      for (let i = from; i < to; i += 1) {
        const model = byId.get(before + 1 + i - from);
        if (!taken.has(model.id) && fits(pairs[i].block, model)) {
          pairs[i].model = model;
          taken.add(model.id);
        }
      }
    }
    from = to;
  }

  const signs = new Map(models.map((model) => [model, signOf(model)]));
  const common = new Map();
  signs.forEach((sign) => common.set(sign, (common.get(sign) ?? 0) + 1 / models.length));
  let last = 0;
  // 아직 쓰지 않은 뒤쪽 덩어리를 조금 앞세워 문서의 차례를 지킨다
  const scoreOf = (block, model) => likeness(block, model, common.get(signs.get(model))) + (!taken.has(model.id) && model.id > last ? 0.5 : 0);
  return pairs.map(({ block, model }) => {
    const scored = model ? [] : models.filter((one) => fits(block, one)).map((one) => ({ one, score: scoreOf(block, one) }));
    const chosen = model ?? (scored.length ? scored.reduce((best, next) => (next.score > best.score ? next : best)).one : null);
    if (chosen) last = chosen.id;
    return { block, model: chosen };
  });
};
