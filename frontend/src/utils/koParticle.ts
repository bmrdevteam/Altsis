/**
 * 한국어 조사를 앞말의 받침에 맞춘다(백엔드 alter/core/particle.js와 같은 규칙).
 * 화면 문구에 이름·라벨을 끼워 넣을 때 "새 글으로", "새 활동로" 같은 틀린 조사를 막는다.
 * 「」·괄호·문장부호 같은 끝 기호는 건너뛰고 마지막 글자를 본다.
 * 숫자는 한자어 읽기(영·일·이…), 영문은 글자 이름(엘·엠·엔·알)으로 받침을 정한다.
 */

export type TParticlePair = "을/를" | "이/가" | "은/는" | "과/와" | "으로/로";

const TAIL_MARKS = /[\s"'」』)\]】>.,!?…~]+$/u;
const DIGIT_FINAL = [21, 8, 0, 16, 0, 0, 1, 8, 8, 0];
const LETTER_FINAL: Record<string, number> = { l: 8, m: 16, n: 4, r: 8 };
const RIEUL = 8;

/** 마지막 글자의 받침 번호. 0은 받침 없음. */
export const finalConsonant = (word: unknown): number => {
  const ch = String(word ?? "").replace(TAIL_MARKS, "").slice(-1);
  if (!ch) return 0;
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28;
  if (ch >= "0" && ch <= "9") return DIGIT_FINAL[Number(ch)];
  return LETTER_FINAL[ch.toLowerCase()] || 0;
};

/** 앞말에 맞는 조사만 돌려준다. */
export const particle = (word: unknown, pair: TParticlePair): string => {
  const [withFinal, without] = pair.split("/");
  const final = finalConsonant(word);
  if (withFinal === "으로") return final && final !== RIEUL ? "으로" : "로";
  return final ? withFinal : without;
};

/** 앞말에 조사를 붙여 돌려준다. */
export const withParticle = (word: unknown, pair: TParticlePair): string =>
  `${String(word ?? "")}${particle(word, pair)}`;
