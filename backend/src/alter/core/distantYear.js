/**
 * 역사 글처럼 먼 해를 말하는 글의 해 없는 날짜(「1884년 12월 … 양력 12월 4일」)는 올해 날짜가 아니다.
 * 2026-12-26 teacher 측정: 갑신정변 읽기 자료의 12월 4일에 요일 맞추기(koDates.js)가 올해 요일(금)을 붙였다(그해는 목요일).
 * No domain imports.
 */
const YEAR = "년";
/** 지난 학년도·작년 문서는 학교 일이라 지금과 이만큼 안의 해는 먼 해로 보지 않는다. */
const NEAR_YEARS = 2;

/** offset 앞에서 가장 가까이 말한 해가 먼 해면 그 해, 아니면 0. */
export const distantYearBefore = (whole, offset, today) => {
  const last = [...String(whole || "").slice(0, offset).matchAll(/(?<!\d)(\d{4})\s?(\S)/g)].filter((m) => m[2] === YEAR).pop();
  const year = Number(last?.[1] || 0);
  return year && Math.abs(year - new Date(today).getUTCFullYear()) > NEAR_YEARS ? year : 0;
};

/**
 * 같은 달·날을 해와 함께 적은 곳이 있으면 그 해. 「2027. 7. 14.(수)부터 …, 7월 14일이 시작일인지」의 뒤 날짜에 올해 요일(화)이
 * 붙었다(2026-12-26 forms tf-recalc). 해가 여럿이거나 없으면 0.
 */
export const yearSaidFor = (texts, month, day) => {
  const years = new Set([...texts.join("\n").matchAll(/(?<!\d)(\d{4})\s?[^\d\s]\s?(\d{1,2})\s?[^\d\s]\s?(\d{1,2})(?!\d)/g)]
    .filter((m) => Number(m[2]) === month && Number(m[3]) === day).map((m) => Number(m[1])));
  return years.size === 1 ? [...years][0] : 0;
};
