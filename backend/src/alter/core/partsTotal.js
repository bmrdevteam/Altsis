/**
 * 답의 「전교생 148명(1학년 47명, 2학년 52명, 3학년 51명)」을 문서의 합계로 맞춘다. No domain imports.
 * 사용자가 학년별 인원이 맞다고 했고 문서도 150명인데, 고칠 것이 없다는 답이 처음 메모의 148명을 다시 적었다(2026-12-29 ch-05c, 서른넷 가운데 열하나).
 * 나눈 수의 합이 문서에 있고 틀린 합계는 문서에 없을 때만 고친다. 이번 말에 그 수가 있으면 사용자 말을 옮긴 것일 수 있어 둔다.
 */
const TOTAL_WITH_PARTS = /(?<![\d,.])(\d[\d,]*)(\p{L})(\s?)\(([^()\n]*)\)/gu;
const PART = /(\d[\d,]*)(\p{L})/gu;
const LEAST_PARTS = 2;
const number = (text) => Number(String(text).replace(/,/g, ""));
/** 글에 그 수가 그 단위로 있는가(1,150명 속의 150명은 아니다). */
const has = (text, count, unit) => [...String(text).matchAll(PART)].some((found) => found[2] === unit && number(found[1]) === count);

export const matchTotals = (answer, doc, request = "") =>
  !doc
    ? answer
    : String(answer || "").replace(TOTAL_WITH_PARTS, (whole, said, unit, gap, inside) => {
        const parts = [...inside.matchAll(PART)].filter((found) => found[2] === unit).map((found) => number(found[1]));
        const sum = parts.reduce((a, b) => a + b, 0);
        if (parts.length < LEAST_PARTS || sum === number(said) || !has(doc, sum, unit) || has(doc, number(said), unit) || has(request, number(said), unit)) return whole;
        return `${said.includes(",") ? sum.toLocaleString("en-US") : sum}${unit}${gap}(${inside})`;
      });
