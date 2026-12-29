/** 답이 문서를 그대로 옮긴 것인지 본다(services/docDesign). 글이 정말 바뀌었으면 띄어쓰기 하나라도 고친 것이다. */
import { MARKS } from "./blocks.js";

const TABLE_RULE = /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/;
const FENCE = /^\s*```/;
/** 제목 앞의 번호는 코드가 매긴다. 답에 있든 없든 같은 제목이다 */
const ORDER = /^(#{1,6}) \d+[.)]? /;
/** 지어내지 말라는 규칙(#2595)에 따라 값만 비운 자리. 비운 것만으로는 부탁한 일을 한 것이 아니다 */
const BLANK = "(선생님이 채움)";

const linesOf = (text) =>
  String(text || "")
    .replace(/\\/g, "")
    .replace(MARKS, "")
    .split(/\n|<br\s*\/?>/i)
    .filter((line) => !TABLE_RULE.test(line) && !FENCE.test(line))
    .map((line) => line.replace(/[\s\u00a0]+/g, " ").replace(/ ?\| ?/g, "|").trim().replace(ORDER, "$1 "))
    .filter(Boolean);

const sameLine = (before, after) =>
  before === after || (after.includes(BLANK) && after.split(BLANK).every((part) => before.includes(part)));

/** 줄마다 글이 같은가. 적는 법(칸 나누기·제목 번호)만 다르거나 값을 비우기만 한 줄은 같은 줄로 본다 */
export const isUntouched = (before, written) => {
  const [was, now] = [linesOf(before), linesOf(written)];
  return was.length > 0 && was.length === now.length && was.every((line, i) => sameLine(line, now[i]));
};
