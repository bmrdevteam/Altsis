/**
 * 문항 해설·모범 답안을 달라는 말인가(#2874). 활동 문항에는 해설을 담는 칸이 없다. 모델이 이것을 모르고 「해설은 카드에 들어 있습니다」라고 답했다.
 */
const EXPLAIN_RE = /해설|풀이|모범\s*답안/;
const NOT_WANTED_RE = /(해설|풀이|모범\s*답안)\S*\s*(은|는|을|를)?\s*(빼|없이|필요\s*없|말고)/;

export const asksExplanation = (text) => EXPLAIN_RE.test(String(text || "")) && !NOT_WANTED_RE.test(String(text || ""));
