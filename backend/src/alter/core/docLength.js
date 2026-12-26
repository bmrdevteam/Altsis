/**
 * 답이 말한 문서 글자 수를 다 만든 문서의 글자 수로 맞춘다. 모델이 센 수나 다듬기 전 수가 카드와 달랐다(#2921: 카드 291자를 「309자」).
 * 요청에 적힌 수(「300자 이내」)와 앞 문서의 글자 수는 문서의 길이를 말한 것이 아니다. No domain imports.
 */
const CHARS = "자";
const COUNTED = /(?<![\d,.])(\d[\d,]*)(\s*)(\p{L})/gu;
/** 문서 길이를 말한 수로 볼 만큼 가까운가. 멀면 한 문단이나 다른 글의 글자 수다. */
const NEAR = 0.3;
const MIN = 100;

const plain = (value) => Number(String(value).replace(/,/g, ""));

export const statedLength = ({ text, content, request = "", prior = "" }) => {
  const real = String(content || "").length;
  if (real < MIN) return text;
  const others = new Set([...String(request).matchAll(COUNTED)].filter((m) => m[3] === CHARS).map((m) => plain(m[1])));
  if (prior) others.add(String(prior).length);
  return String(text || "").replace(COUNTED, (all, said, gap, unit) => {
    const n = plain(said);
    if (unit !== CHARS || n === real || others.has(n) || Math.abs(n - real) > real * NEAR) return all;
    return `${real.toLocaleString("ko-KR")}${gap}${unit}`;
  });
};
