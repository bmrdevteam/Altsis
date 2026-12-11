/**
 * 한국어 조사를 앞말의 받침에 맞춘다. No domain imports.
 * 「」·괄호·문장부호 같은 끝 기호는 건너뛰고 마지막 글자를 본다.
 * 숫자는 한자어 읽기(영·일·이…), 영문은 글자 이름(엘·엠·엔·알)으로 받침을 정한다.
 */

const TAIL_MARKS = /[\s"'」』)\]】>.,!?…~]+$/u;
const DIGIT_FINAL = [21, 8, 0, 16, 0, 0, 1, 8, 8, 0];
const LETTER_FINAL = { l: 8, m: 16, n: 4, r: 8 };
const RIEUL = 8;

/** 마지막 글자의 받침 번호. 0은 받침 없음. */
export const finalConsonant = (word) => {
  const ch = String(word ?? "").replace(TAIL_MARKS, "").slice(-1);
  if (!ch) return 0;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28;
  if (ch >= "0" && ch <= "9") return DIGIT_FINAL[Number(ch)];
  return LETTER_FINAL[ch.toLowerCase()] || 0;
};

/**
 * 앞말에 맞는 조사만 돌려준다.
 * @param {string} word 앞말
 * @param {"을/를"|"이/가"|"은/는"|"과/와"|"으로/로"} pair 받침 있을 때/없을 때
 */
export const particle = (word, pair) => {
  const [withFinal, without] = String(pair).split("/");
  const final = finalConsonant(word);
  if (withFinal === "으로") return final && final !== RIEUL ? "으로" : "로";
  return final ? withFinal : without;
};

/**
 * 「앞말」에 맞는 조사까지 붙인다. 제목처럼 값이 바뀌는 말 뒤에 조사를 손으로 적지 말고 이것을 쓴다
 * (「광합성 퀴즈」를, 「2학년 과학」을). 소스 검사 테스트가 손으로 적은 조사를 막는다.
 */
export const quoteWith = (word, pair) => `「${word}」${particle(word, pair)}`;
