/**
 * 올림 단위의 이름을 셈에 맞춘다: 「25,891.3원 → 25,900원(원 단위 올림)」은 십 원 단위 올림이다(2026-12-26 teacher 측정 3회 되풀이).
 * 바로 앞의 수와 그 앞의 수들 가운데 한쪽이 다른 쪽의 올림일 때만 고친다. No domain imports.
 */
const SAID = "원 단위 올림";
const UNITS = [
  [1, ""],
  [10, "십 "],
  [100, "백 "],
  [1000, "천 "],
];
/** 단위 말 앞에서 셈한 수를 찾을 거리. */
const REACH = 60;

export const rightRounding = (text) => {
  const parts = String(text || "").split(SAID);
  let out = parts[0];
  for (const part of parts.slice(1)) {
    const near = out.slice(-REACH);
    const numbers = [...near.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, "")));
    const last = numbers.pop();
    const named = UNITS.some(([, word]) => word && out.trimEnd().endsWith(word.trim()));
    const unit = named ? null : UNITS.find(([size]) => numbers.some((other) => other !== last && Math.ceil(Math.min(other, last) / size) * size === Math.max(other, last)));
    out += `${unit ? unit[1] : ""}${SAID}${part}`;
  }
  return out;
};
