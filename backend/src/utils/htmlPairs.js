/**
 * HTML 글에서 여는 태그와 닫는 태그의 짝을 찾아 바꾼다. 남이 쓴 긴 글도 읽으므로 길이에 비례하는 시간만 쓴다.
 * `<b>[\s\S]*?</b>` 같은 정규식은 닫히지 않은 태그마다 글 끝까지 다시 훑는다.
 */
import { forwardFinder } from "./forwardFinder.js";

/** 닫는 태그(`</이름>`)의 자리. 더 없으면 기억해 두고 다시 찾지 않는다. */
const closingFinder = (html, name) => {
  const closing = new RegExp(`</${name}>`, "gi");
  let found = { index: -1, end: 0 };
  return (from) => {
    if (found && found.index < from) {
      closing.lastIndex = from;
      const next = closing.exec(html);
      found = next && { index: next.index, end: closing.lastIndex };
    }
    return found;
  };
};

/**
 * `<이름 …>안의 글</이름>`을 앞에서부터 바꾼다. 같은 이름이 겹치면 처음 나오는 닫는 태그가 짝이다.
 * @param {string} html
 * @param {string} names 태그 이름. 여럿이면 |로 잇고, 정규식의 글자 모음(h[1-6])도 된다
 * @param {(tag: { name: string, attrs: string, inner: string }) => string|undefined} replace undefined면 그 태그를 그대로 두고 안을 이어 본다
 */
export const replaceTagPairs = (html, names, replace) => {
  const opening = new RegExp(`<(${names})\\b([^<>]*)>`, "gi");
  const closers = new Map();
  const kept = [];
  let from = 0;
  for (let open = opening.exec(html); open; open = opening.exec(html)) {
    const name = open[1].toLowerCase();
    if (!closers.has(name)) closers.set(name, closingFinder(html, name));
    const close = closers.get(name)(opening.lastIndex);
    const instead = close && replace({ name, attrs: open[2], inner: html.slice(opening.lastIndex, close.index) });
    if (typeof instead !== "string") continue;
    kept.push(html.slice(from, open.index), instead);
    from = close.end;
    opening.lastIndex = from;
  }
  kept.push(html.slice(from));
  return kept.join("");
};

/** 여는 글자부터 닫는 글자까지 모두 뺀다(주석). 닫히지 않은 것은 둔다. */
export const withoutSpans = (text, open, close) => {
  const closeAt = forwardFinder(text, close);
  const kept = [];
  let from = 0;
  for (let start = text.indexOf(open); start >= 0; start = text.indexOf(open, from)) {
    const end = closeAt(start + open.length);
    if (end === text.length) break;
    kept.push(text.slice(from, start));
    from = end + close.length;
  }
  kept.push(text.slice(from));
  return kept.join("");
};
