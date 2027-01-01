/**
 * 머지 문법({{…}})의 태그를 찾아 바꾼다. 문법의 뜻은 mergeEngine.js가 정하고, 여기는 찾기만 한다.
 * 본문은 누구나 길게 쓸 수 있으므로, 닫히지 않은 태그가 아무리 많아도 길이에 비례하는 시간만 쓴다.
 */
import { forwardFinder } from "./forwardFinder.js";

const CLOSE = "}}";
const isSpace = (char) => char !== undefined && !char.trim();

/**
 * 여는 표시(open)마다 같은 줄에서 닫히는 태그를 앞에서부터 하나씩 낸다.
 * @param {string} text
 * @param {RegExp} open 태그의 여는 표시(전역 정규식)
 * @param {{ closing?: string, minimum?: number }} options closing: 블록을 닫는 태그, minimum: 태그 안 글의 최소 길이
 */
function* findTags(text, open, { closing = "", minimum = 0 } = {}) {
  const closeAt = forwardFinder(text, CLOSE);
  const lineAt = forwardFinder(text, "\n");
  const blockEndAt = closing ? forwardFinder(text, closing) : null;
  for (let found = open.exec(text); found; found = open.exec(text)) {
    const from = open.lastIndex;
    const close = closeAt(from + minimum);
    if (close === text.length) return;
    if (lineAt(from) < close) {
      open.lastIndex = found.index + 1;
      continue;
    }
    const tagEnd = close + CLOSE.length;
    const blockEnd = blockEndAt ? blockEndAt(tagEnd) : tagEnd;
    if (blockEndAt && blockEnd === text.length) return;
    const end = blockEnd + closing.length;
    yield { start: found.index, end, arg: text.slice(from, close), inner: text.slice(tagEnd, blockEnd) };
    open.lastIndex = end;
  }
}

const replaceFound = (text, tags, replace, eatSpace) => {
  const kept = [];
  let from = 0;
  for (const { start, end, arg, inner } of tags) {
    const instead = replace(arg, inner);
    if (instead === undefined) continue;
    kept.push(text.slice(from, start), instead);
    from = end;
    while (eatSpace && isSpace(text[from])) from += 1;
  }
  kept.push(text.slice(from));
  return kept.join("");
};

const namedTag = (name) => new RegExp(`\\{\\{#(?:${name})\\s+`, "g");

/**
 * {{#이름 인자}}를 바꾼다.
 * @param {string} text
 * @param {string} name 태그 이름. 여럿이면 |로 잇는다
 * @param {(arg: string) => string|undefined} replace undefined면 그대로 둔다
 * @param {{ eatSpace?: boolean }} [options] eatSpace: 뒤의 빈 칸·빈 줄도 함께 뺀다
 */
export const replaceMergeTags = (text, name, replace, { eatSpace = false } = {}) =>
  replaceFound(text, findTags(text, namedTag(name)), replace, eatSpace);

/** {{#이름 인자}}…{{/이름}}을 바꾼다. replace(인자, 안의 글) */
export const replaceMergeBlocks = (text, name, replace) =>
  replaceFound(text, findTags(text, namedTag(name), { closing: `{{/${name}}}` }), replace);

/** 처음 나오는 {{#이름 인자}} 하나. 없으면 null */
export const firstMergeTag = (text, name) => findTags(text, namedTag(name)).next().value ?? null;

/** {{변수}}를 바꾼다. */
export const replaceMergeVariables = (text, replace) =>
  replaceFound(text, findTags(text, /\{\{/g, { minimum: 1 }), replace);

const EACH = { open: "{{#each}}", close: "{{/each}}" };

/** {{#each}}…{{/each}}를 바꾼다. 인자가 없는 블록이라 여는 표시가 글자 그대로다. */
export const replaceMergeEach = (text, replace) => {
  const closeAt = forwardFinder(text, EACH.close);
  const kept = [];
  let from = 0;
  for (let open = text.indexOf(EACH.open); open >= 0; open = text.indexOf(EACH.open, from)) {
    const close = closeAt(open + EACH.open.length);
    if (close === text.length) break;
    kept.push(text.slice(from, open), replace(text.slice(open + EACH.open.length, close)));
    from = close + EACH.close.length;
  }
  kept.push(text.slice(from));
  return kept.join("");
};
