/**
 * 문서 이름에 든 수를 고친 본문에 맞춘다. No domain imports.
 * 「7차시로 줄여 줘」에 본문은 7차시인데 문서 이름은 앞 턴의 「… 수업안 (8차시)」로 남았다(2026-12-28 chain ch-15a, 이름에 차시가 든 세 번 모두).
 */
const COUNTED = /(?<!\d)(\d{1,3})\s*(\p{L}{2,4})/gu;

/** 글에서 그 단위 앞에 적힌 수들. */
const countsOf = (text, unit) => new Set([...String(text || "").matchAll(COUNTED)].filter(([, , word]) => word.startsWith(unit)).map(([, count]) => Number(count)));

/** 이름의 「8차시」를, 사용자가 새 수(「7차시로」)를 하나만 말했고 본문에 그 수만 있으면 새 수로 바꾼 이름. 아니면 받은 이름 그대로. */
export const recountedTitle = (title, { request, content }) =>
  String(title || "").replace(COUNTED, (whole, count, unit) => {
    const asked = [...countsOf(request, unit)].filter((one) => one !== Number(count));
    const written = countsOf(content, unit);
    return asked.length === 1 && written.has(asked[0]) && !written.has(Number(count)) ? whole.replace(count, asked[0]) : whole;
  });
