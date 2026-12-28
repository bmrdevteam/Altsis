/**
 * 「요일이 위로, 교시가 옆으로」처럼 표의 어느 쪽에 무엇을 둘지 말한 부탁.
 * 「세로로·가로로」로 바꿔 말하며 뜻을 뒤집어, 네 턴 내내 표가 반대로 나왔다(2026-12-28 full1·full2 ch-12b).
 */
const ABOVE = /(\p{L}{1,8}?)(?:이|가|을|를|은|는)\s*(?:맨\s*)?위(?:로|에|쪽)/u;
const BESIDE = /(\p{L}{1,8}?)(?:이|가|을|를|은|는)\s*(?:왼쪽|옆)(?:으로|에)/u;
const TABLE = /표|가로|세로/;
const TABLE_LINE = /^\s*\|.*\|\s*$/m;

/** @param {{ message: string, doc?: string }} turn doc: 고치던 문서 */
export const tableSidesNote = ({ message, doc = "" }) => {
  const text = String(message || "");
  const above = text.match(ABOVE)?.[1];
  if (!above || !(TABLE.test(text) || TABLE_LINE.test(doc))) return "";
  const beside = text.match(BESIDE)?.[1];
  return `표에서 위로 갈 것은 「${above}」입니다. 이 말은 맨 윗줄(머리줄)에 ${above} 값이 하나씩 칸으로 늘어선다는 뜻입니다. 머리줄을 「| ${beside || ""} | ${above} 값 1 | ${above} 값 2 | …」로 쓰고, 맨 왼쪽 칸에는 ${beside ? `「${beside}」 값을` : "나머지 하나를"} 한 줄씩 내려 씁니다. 답에도 무엇을 윗줄에 두었는지 말하고 가로·세로라는 말로 바꾸지 마세요.`;
};
