/**
 * 영어 문구가 한국어 문구보다 얼마나 넓은지 어림한다(#2725). 노드 기본 모듈만 쓴다.
 * 표 머리글·단추·이름표처럼 한국어 길이에 맞춘 자리에서, 영어로 넘칠 위험이 큰 문구를 찾는 데 쓴다.
 * 실제 너비는 글꼴·굵기에 따라 다르다 — 어림값이다.
 */

/** 글자 크기를 1로 본 너비. 한글·한자·전각은 1, 라틴 글자는 글자마다 다르다(Pretendard 기준 어림). */
export const textWidthEm = (text) => {
  let width = 0;
  for (const ch of String(text).replace(/\{\{[^}]*\}\}/g, "00")) {
    if (/[\u1100-\u11FF\u3000-\u9FFF\uAC00-\uD7A3\uFF00-\uFFEF]/.test(ch)) width += 1;
    else if (ch === " ") width += 0.28;
    else if (/[iljtfr.,:;'!|()[\]/]/.test(ch)) width += 0.32;
    else if (/[mwMW]/.test(ch)) width += 0.85;
    else if (/[A-Z]/.test(ch)) width += 0.66;
    else width += 0.55;
  }
  return Math.round(width * 100) / 100;
};

/**
 * 짧은 한국어 문구(이름표·단추·머리글로 쓰일 만한 길이) 가운데 영어가 한참 더 넓은 것.
 * @param {Record<string,string>} ko flattenKeys로 편 한국어 사전
 * @param {Record<string,string>} en 같은 모양의 영어 사전
 * @param {{ maxKo?: number, ratio?: number, extra?: number }} [limits] 한국어 최대 너비(em), 배율, 더 넓은 정도(em)
 * @returns {{ key: string, ko: string, en: string, koEm: number, enEm: number, word: number }[]} 더 넓은 순.
 *   word는 영어의 가장 긴 낱말 너비 — 줄을 바꿔도 이만큼은 필요하다.
 */
export const widerInEnglish = (ko, en, { maxKo = 7, ratio = 1.6, extra = 2 } = {}) =>
  Object.keys(ko)
    .filter((key) => typeof ko[key] === "string" && typeof en[key] === "string" && !ko[key].includes("\n"))
    .map((key) => ({
      key,
      ko: ko[key],
      en: en[key],
      koEm: textWidthEm(ko[key]),
      enEm: textWidthEm(en[key]),
      word: Math.max(...String(en[key]).split(/\s+/).map(textWidthEm)),
    }))
    .filter((row) => row.koEm > 0 && row.koEm <= maxKo && row.enEm >= row.koEm * ratio && row.enEm >= row.koEm + extra)
    .sort((a, b) => b.enEm - b.koEm - (a.enEm - a.koEm));
