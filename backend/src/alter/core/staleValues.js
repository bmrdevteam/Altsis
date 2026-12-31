/**
 * 한 답에 만든 문서 가운데 하나만 고쳤을 때 다른 문서에 남은 옛 값. No domain imports.
 * 「일주일 미뤄졌고 비용은 24,000원」에 동의서만 고치고 가정통신문은 18,000원인 채 말없이 끝났다(2026-12-31 비교 측정).
 */
const VALUE = /\d[\d,:.]*\p{L}*(?: \d[\d,:.]*\p{L}*)*/gu;
/** 「1.」「2학년」처럼 어디에나 있는 짧은 것은 값으로 보지 않는다. */
const MIN_CHARS = 4;
const valuesIn = (text) => new Set((String(text || "").match(VALUE) || []).map((one) => one.replace(/[.,:]+$/, "")).filter((one) => one.length >= MIN_CHARS));

/** 고친 글들({ before, after })에서 사라진 값 가운데 other에 아직 있는 것. 「26일에」처럼 조사가 붙어도 찾게 글자로 견준다. */
export const staleValues = (edits, other) =>
  [...new Set(edits.flatMap(({ before }) => [...valuesIn(before)]))].filter((one) => String(other).includes(one) && !edits.some(({ after }) => after.includes(one)));
