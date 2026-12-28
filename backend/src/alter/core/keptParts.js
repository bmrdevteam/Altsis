/**
 * 고친 문서에서 그대로 있어야 할 것과 함께 바뀌어야 할 것을 앞뒤 판을 견주어 본다. No domain imports.
 *
 * - 「준비물이랑 시간은 빼지 말고」에 준비물 여럿이 빠졌는데 답은 「준비물은 그대로 두었고」였다(2026-12-28 chain2 ch-14b).
 *   이름이 문서의 어느 줄인지는 앞 문서에서 찾고(「- 준비물: …」, 「| 준비물 | … |」) 그 줄에 늘어놓은 것만 센다.
 *   문장으로 쓴 자리나 항목 통째는 줄여 말할 수 있어 보지 않는다(저장된 답에서 열 건 가운데 하나만 맞았다).
 * - 6모둠을 7모둠으로 바꾸고 표 머리에는 「6개 모둠 합계」가 남았다(chain2 ch-19a).
 */
const squash = (text) => String(text || "").replace(/[\s*_`"'“”‘’「」]/g, "");
const LABEL_LINE = /^\s*(?:[-*]\s+)?(?:\*\*)?([^:*|\n]{2,20}?)(?:\*\*)?\s*:(?:\*\*)?\s*(\S.*)$/;
const ROW = /^\s*\|\s*(?:\*\*)?([^|*]{2,20}?)(?:\*\*)?\s*\|\s*([^|]+?)\s*\|\s*$/;
const ITEMS_MIN = 3;
const ITEM_CHARS = 24;

/** 괄호 안의 쉼표에서는 끊지 않는다. */
const itemsOf = (text) =>
  String(text)
    .replace(/\([^)]*\)/g, "")
    .split(/[,·、]/)
    .map((one) => one.replace(/[.*]/g, "").trim())
    .filter(Boolean);

/** 문서에서 이름을 붙여 늘어놓은 줄: { name, items } */
const listedParts = (content) =>
  String(content || "")
    .split("\n")
    .map((line) => line.match(LABEL_LINE) || line.match(ROW))
    .filter(Boolean)
    .map(([, name, text]) => ({ name: name.trim(), items: itemsOf(text) }))
    .filter(({ items }) => items.length >= ITEMS_MIN && items.every((one) => one.length <= ITEM_CHARS));

const INSIDE = "에";
/** 이 토막이 그 줄 전체를 말하는가. 「산출물에는 최종 설명서를」처럼 그 안의 하나만 말한 것은 아니다. */
const speaksOf = (part, { name, items }) => {
  const [said, own] = [squash(part), squash(name)];
  return said.includes(own) && !said.includes(`${own}${INSIDE}`) && !items.some((one) => said.includes(squash(one)));
};

/**
 * 그대로 둔다고 한 줄에서 새 문서 어디에도 없는 것.
 * @param {{ parts: string[], prior: string, content: string }} turn parts: 무엇을 둔다고 했는지 말한 토막(routing/rules/keepAsk.js)
 * @returns {string[]} 「준비물」에서 빠진 것: …
 */
export const lostFromKept = ({ parts = [], prior, content }) => {
  if (!parts.length || !prior || !content) return [];
  const now = squash(content);
  return listedParts(prior)
    .filter((row) => parts.some((part) => speaksOf(part, row)))
    .map(({ name, items }) => ({ name, lost: items.filter((one) => !now.includes(squash(one))) }))
    .filter(({ lost }) => lost.length)
    .map(({ name, lost }) => `「${name}」에서 빠진 것: ${lost.join(", ")}`);
};

/** 빠뜨린 문서를 한 번 돌려보내는 말 */
export const keptNote = (rows) =>
  `사용자가 그대로 두거나 빼지 말라고 한 자리에서 빠진 것이 있습니다: ${rows.join("; ")}. 그 줄은 앞 문서대로 되살리고, 분량을 줄여야 하면 다른 곳을 줄여 문서 전체로 다시 부르세요.`;

/** 「6개 모둠」처럼 수·단위 뒤에 무엇을 센 것인지까지 있는 말. 한 자리 수는 이만큼 맞아야 같은 것을 말한다. */
const COUNTED = /(?<![\d,.~])(\d{1,3})\s?(\p{L}{1,2}) (\p{L}{2})/gu;
const countedIn = (content) => {
  const found = new Map();
  for (const [, number, unit, noun] of String(content || "").matchAll(COUNTED)) {
    const key = `${unit} ${noun}`;
    const numbers = found.get(key) || new Map();
    found.set(key, numbers.set(number, (numbers.get(number) || 0) + 1));
  }
  return found;
};
/** 이번 말이 그 수를 그 단위나 그 이름과 함께 말했는가(「7모둠」·「7개 모둠」). */
const saysCount = (request, number, words) => words.some((word) => new RegExp(`(?<!\\d)${number}\\s?${word}`, "u").test(request));

/** 말한 새 수로 일부만 바꾸고 남겨 둔 앞의 수. @returns {string[]} */
export const leftoverCounts = ({ prior, content, request }) => {
  const now = countedIn(content);
  return [...countedIn(prior)].flatMap(([key, before]) => {
    const after = now.get(key) || new Map();
    const fresh = [...after.keys()].find((number) => !before.has(number) && saysCount(String(request || ""), number, key.split(" ")));
    if (!fresh) return [];
    return [...before]
      .filter(([number, count]) => after.has(number) && after.get(number) < count && !saysCount(String(request || ""), number, key.split(" ")))
      .map(([number]) => `남아 있는 앞의 수 「${number}${key}」(새 수 「${fresh}${key}」)`);
  });
};
