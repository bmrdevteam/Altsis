/**
 * HTML과 마크다운에서 글자만 남긴다. 남이 쓴 긴 글도 읽으므로, 어떤 내용이든 길이에 비례하는 시간만 쓴다.
 * 글에서 태그·그림을 걷는 곳은 정규식을 새로 쓰지 말고 여기 함수를 부른다.
 */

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

/**
 * 태그를 바꾼다. 마지막 ">" 뒤에는 태그가 없으므로 거기까지만 본다. 그래야 "<"마다 짝을 찾아 끝까지 훑는 일이 없다.
 * @param {string} text
 * @param {string} [instead] 태그 자리에 넣을 글
 * @param {RegExp} [tag] 바꿀 태그. `[^>]*>`로 끝나는 전역(g) 정규식만 쓴다
 */
export const replaceTags = (text, instead = " ", tag = /<[^>]*>/g) => {
  const end = text.lastIndexOf(">") + 1;
  return text.slice(0, end).replace(tag, instead) + text.slice(end);
};

/** 앞에서 뒤로만 찾는 indexOf. 찾은 자리를 기억해, 같은 글자를 찾아 같은 곳을 다시 훑지 않는다. */
const forwardFinder = (text, char) => {
  let found = -1;
  return (from) => {
    if (found < from && found < text.length) {
      const next = text.indexOf(char, from);
      found = next < 0 ? text.length : next;
    }
    return found;
  };
};

/**
 * 마크다운 그림 `![설명](주소)`을 바꾼다.
 * @param {string} text
 * @param {string} [instead] 그림 자리에 넣을 글
 */
export const replaceImages = (text, instead = " ") => {
  const closeOfName = forwardFinder(text, "]");
  const closeOfAddress = forwardFinder(text, ")");
  const kept = [];
  let from = 0;
  for (let open = text.indexOf("!["); open >= 0; open = text.indexOf("![", open)) {
    const middle = closeOfName(open + 2);
    const end = text[middle + 1] === "(" ? closeOfAddress(middle + 2) : text.length;
    if (end < text.length) {
      kept.push(text.slice(from, open), instead);
      from = end + 1;
      open = from;
    } else {
      open += 2;
    }
  }
  kept.push(text.slice(from));
  return kept.join("");
};

/** 표를 글로 옮긴 줄의 끝에 남은 빈 칸(「 | | 」)과 공백을 뗀다. */
export const trimRowEnd = (line) => {
  let end = line.length;
  while (end > 0 && (line[end - 1] === "|" || !line[end - 1].trim())) end -= 1;
  return line.slice(0, end);
};

/** @param {string} html @returns {string} */
export const htmlText = (html) =>
  replaceTags(withoutHiddenBlocks(html)).replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_all, name) => ENTITIES[name]);
