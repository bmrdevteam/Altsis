/** HTML에서 글자만 남긴다. 남이 올린 큰 파일도 읽으므로, 어떤 내용이든 길이에 비례하는 시간만 쓴다. */

const ENTITIES = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };

/**
 * 보이지 않는 덩이(script·style·head)를 안의 글까지 뺀다.
 * 정규식 하나로 찾으면 닫히지 않은 태그마다 파일 끝까지 다시 훑는다.
 * 그래서 닫는 태그가 더 없는 이름은 기억해 두고 다시 찾지 않는다.
 */
const withoutHiddenBlocks = (html) => {
  const opening = /<(script|style|head)\b/gi;
  const unclosed = new Set();
  const kept = [];
  let from = 0;
  for (let open = opening.exec(html); open; open = opening.exec(html)) {
    const name = open[1].toLowerCase();
    if (unclosed.has(name)) continue;
    const closing = new RegExp(`</${name}\\s*>`, "gi");
    closing.lastIndex = opening.lastIndex;
    if (closing.test(html)) {
      kept.push(html.slice(from, open.index));
      from = closing.lastIndex;
      opening.lastIndex = from;
    } else {
      unclosed.add(name);
    }
  }
  kept.push(html.slice(from));
  return kept.join(" ");
};

/** 마지막 ">" 뒤에는 태그가 없다. 거기까지만 보면 "<"마다 짝을 찾아 끝까지 훑는 일이 없다. */
const withoutMarks = (html) => {
  const end = html.lastIndexOf(">") + 1;
  return html.slice(0, end).replace(/<[^>]*>/g, " ") + html.slice(end);
};

/** @param {string} html @returns {string} */
export const htmlText = (html) =>
  withoutMarks(withoutHiddenBlocks(html)).replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_all, name) => ENTITIES[name]);
