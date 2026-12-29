/**
 * 고친 턴의 답이 사실인지 앞뒤 판을 견주어 본다(2026-12-28 #2847 28~30묶음). No domain imports.
 * - 산출 표는 40인승으로 바꾸고 본문에는 「45인승 버스 2대」가 남았다(leftoverValues).
 * - 카드가 한 글자도 안 바뀌었는데 「본문 설명을 줄이고 다시 채웠습니다」(sameCardNote).
 * - 글이 671자에서 709자로 늘었는데 「표 중심으로 줄였습니다」(notShorterLine).
 * - 「'개학 후 첫 이용일'로 바꿨는데」라고 했지만 문서에 그 말이 없었다(absentQuotes).
 */
import { bareLength } from "./docLength.js";
import { quotedNames } from "./quotedName.js";

const VALUE = /(?<![\d,.])(\d[\d,]*)\s*(\p{L})/gu;
/** 여러 곳에 저마다 쓰이는 값의 단위. 하나를 바꿔도 나머지는 그대로인 것이 맞다(도입 10분, 정리 10분). */
const SHARED_UNITS = new Set([..."분시초월일년차점번교쪽장절항조"]);
const valuesOf = (text) => {
  const found = new Map();
  for (const [, number, unit] of String(text || "").matchAll(VALUE)) {
    if (SHARED_UNITS.has(unit) || number.replace(/,/g, "").length < 2) continue;
    const key = `${number.replace(/,/g, "")} ${unit}`;
    found.set(key, { said: `${number}${unit}`, unit, count: (found.get(key)?.count || 0) + 1 });
  }
  return found;
};

/** 시각(10:30)은 글자가 뒤따르지 않아 위 셈에 들지 않는다. 도착을 11:00으로 고치고 「등산 (08:30~10:30)」이 남았다(2026-12-29 ch-09a·ch-09c). */
const CLOCK = /(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/g;
const clocksOf = (text) => {
  const found = new Map();
  for (const [said, hour, minute] of String(text || "").matchAll(CLOCK)) {
    const key = `${Number(hour)}:${minute}`;
    found.set(key, { said, unit: ":", count: (found.get(key)?.count || 0) + 1 });
  }
  return found;
};
/** 한 자리 수(「6모둠」)는 흔해서, 이번 말이 같은 단위의 새 값을 준 것만 센다(2026-12-29 ch-19a). */
const SMALL = /(?<![\d,.:])(\d)\s*(\p{L})/gu;
const smallOf = (text) => {
  const found = new Map();
  for (const [, number, unit] of String(text || "").matchAll(SMALL)) {
    if (SHARED_UNITS.has(unit)) continue;
    const key = `${number} ${unit}`;
    found.set(key, { said: `${number}${unit}`, unit, count: (found.get(key)?.count || 0) + 1 });
  }
  return found;
};

const BIG = 1000;
const isBig = (one) => Number(one.said.replace(/\D/g, "")) >= BIG;
/** 새 값으로 일부만 바꾸고 남겨 둔 앞 값. 앞 값의 수가 줄었고, 이번 말에 나온 같은 단위의 새 값이 새로 들어갔을 때만 센다. */
const leftBy = (read, { prior, next, request }, unasked) => {
  const [before, after, said] = [prior, next, request].map(read);
  // 큰 금액은 사용자가 말하지 않은 셈한 값이어도 본다: 잔액 표는 32,000원인데 아래 문장은 「잔액 43,000원」이었다(2026-12-28 chain1 ch-07a).
  const fresh = [...after].filter(([key, one]) => !before.has(key) && (said.has(key) || unasked(one)));
  return [...before]
    .filter(([key, one]) => !said.has(key) && after.has(key) && after.get(key).count < one.count)
    .flatMap(([, one]) => fresh.filter(([, now]) => now.unit === one.unit).slice(0, 1).map(([, now]) => ({ left: one.said, now: now.said })));
};
export const leftoverValues = (texts) => [...leftBy(valuesOf, texts, isBig), ...leftBy(clocksOf, texts, () => true), ...leftBy(smallOf, texts, () => false)];
export const leftoverLine = (rows) =>
  rows.length ? `바꾼 값이 한곳에만 들어가고 앞 값이 남아 있습니다: ${rows.map((row) => `「${row.left}」(새 값 「${row.now}」)`).join(", ")}. 같은 것을 말하는 자리면 모두 새 값으로 고치세요.` : "";

/** 고쳐 달라는데 카드가 앞 카드와 같을 때 모델에게 주는 사실. */
export const SAME_CARD = "새 카드는 앞 카드와 글자까지 같습니다. 고치거나 줄였다고 말하지 마세요. 부탁한 변화가 있으면 그 자리를 고쳐 같은 도구를 한 번 더 부르고, 더 고칠 것이 없으면 바꾸지 않았다고 까닭과 함께 말하세요.";

/** 이만큼도 줄지 않았으면 줄인 것이 아니다. */
const SHORTER = 0.95;
/** 절반으로 줄여 달라는데 이만큼 넘게 남았으면 절반이 아니다. */
const HALF = 0.5;
const HALF_LEFT = 0.65;
/** 줄여 달라는 턴에 글이 줄지 않았으면 답 끝에 붙일 사실. */
export const notShorterLine = ({ prior, content, goal = 1 }) => {
  const [before, after] = [bareLength(prior), bareLength(content)];
  if (goal <= HALF && after > before * HALF_LEFT && after <= before * SHORTER) return `다만 절반까지는 줄지 않았습니다(표 선과 빈칸을 빼고 ${before.toLocaleString("ko-KR")}자에서 ${after.toLocaleString("ko-KR")}자, ${Math.round((1 - after / before) * 100)}% 줄임). 더 줄이려면 뺄 항목을 알려 주세요.`;
  return before && after > before * SHORTER ? `다만 글의 양은 거의 줄지 않았습니다(표 선과 빈칸을 빼고 ${before.toLocaleString("ko-KR")}자에서 ${after.toLocaleString("ko-KR")}자). 더 줄이려면 뺄 항목을 알려 주세요.` : "";
};

const squash = (text) => String(text || "").replace(/[\s*_|#「」"'“”‘’]/g, "");
/** 따옴표로 옮긴 빈칸 표시(「'(추후 안내)'」). */
export const QUOTED_MARK = /['‘"“「](\([^)'’"”」\n]{2,20}\))['’"”」]/g;
/** 답이 따옴표로 적은 말 가운데 문서에도 사용자 말에도 없는 것. 문서에 적었다고 한 말이면 틀린 말이다. */
export const absentQuotes = ({ text, content, known }) => {
  // 「(추후 확정)」 같은 빈칸 표시는 따옴표 안에서만 나오면 없는 것이다: 문서도 답도 「'(추후 확정)'으로 두었습니다」라고 했지만 그런 칸이 없었다(2026-12-29 ch-12d).
  const seen = squash([content, known].join("\n").replace(QUOTED_MARK, " "));
  return [...new Set(quotedNames(text))].filter((name) => squash(name).length > 3 && !seen.includes(squash(name))).slice(0, 5);
};
