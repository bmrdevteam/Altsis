import { particle } from "../../aiAlterPublic.js";

/**
 * 초안에 딸린 「확인할 것」(check)의 지시문 한 곳. 화면이 그대로 보이는 글이라 스킬마다 같은 규칙이 든다.
 * 홈페이지에만 있던 「안쪽 이름을 쓰지 마세요」가 발표와 시트에는 없어 「cover의 sub에 요약했습니다」가 카드에 나왔다(2026-12-27 시험 서버).
 * @param {string} what 적을 것. 조사까지 붙인 글
 * @param {string} place 초안의 자리를 부르는 말. 조사까지
 */
export const checkSection = (what, place) => `## 확인할 것
check에는 ${what} 짧게 적으세요. 선생님이 카드에서 읽는 글이니 자리는 ${place} 부르고, 이 지시문에만 있는 칸·짜임·구역의 영어 이름은 쓰지 마세요. 요청을 어떻게 나눠 담았는지는 초안에 보이니 적지 않습니다. 없으면 []입니다.`;

const HANGUL = /\p{Script=Hangul}/u;
/** 답의 칸 이름과 바로 붙은 조사 */
const NAMED = /(?<![\w.@-])([a-z][A-Za-z]*)(?![\w@-])(\p{Script=Hangul}*)/gu;
const PARTICLES = ["은/는", "을/를", "이/가", "과/와", "으로/로"];

/**
 * 확인할 것에 남은 칸 이름을 화면에서 쓰는 말로 바꾼다. 지시문으로 막아도 「1쪽 sub에 채우세요」가 나왔다(2026-12-27 시험 서버).
 * 한국어 줄에서만 바꾼다. 영어로 쓴 줄의 list·end는 그냥 낱말이고, 요청과 자료에 있는 낱말은 그 글의 말이다.
 * @param {string[]} lines
 * @param {Record<string, string>} names 칸 이름 → 화면의 말
 * @param {string} known 요청과 자료
 */
export const plainChecks = (lines, names, known = "") => {
  const theirs = new Set(String(known).match(/[A-Za-z]+/g) ?? []);
  const plain = (whole, word, tail) => {
    if (!Object.hasOwn(names, word) || theirs.has(word)) return whole;
    const pair = PARTICLES.find((one) => one.split("/").includes(tail));
    return names[word] + (pair ? particle(names[word], pair) : tail);
  };
  return lines.map((line) => (HANGUL.test(line) ? line.replace(NAMED, plain) : line));
};
