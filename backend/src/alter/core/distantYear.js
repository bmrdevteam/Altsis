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

const DAYS = "일월화수목금토";
/** 해를 모르니 요일을 붙이지 말라는 표시(plannedYear.js UNKNOWN과 같은 뜻). */
const UNKNOWN = 1;
/** 글에 적힌 해(「2027년」·「2027학년도」·「2027. 3.」). */
const yearsIn = (text) =>
  new Set([...String(text || "").matchAll(/(?<![\d,])(20\d{2})\s?(\p{L}|[.-]\s?\d)/gu)].filter(([, , next]) => next === YEAR || next === "학" || !/\p{L}/u.test(next)).map(([, year]) => Number(year)));

/**
 * 문서에 해 없이 적힌 달·날의 해: 문서 안에 해와 함께 적은 곳이 있으면 그 해, 없으면 사용자가 적은 해.
 * 지난해 일정(「2026년 3월 2일(월)」)을 2027년 표로 옮기는 일에서는 사용자가 적은 해가 답이 아니다. 모델이 맞게 적은 「3월 2일(화)」를
 * 「(월)」로 바꿔 옆 칸의 「화요일」과 어긋났다(2026-12-28 chain1 ch-12d). 적힌 요일이 글에 나온 다른 해와 맞으면 그 해이고,
 * 요일이 없는데 이미 지난 날이고 글이 다음 해를 말하면 모르는 것이다.
 */
export const yearInDoc = ({ text, said, month, day, weekday = "" }, today) => {
  const own = yearSaidFor([text], month, day);
  const year = own || yearSaidFor([text, said], month, day);
  if (!year) return 0;
  const dayIn = (one) => DAYS[new Date(Date.UTC(one, month - 1, day)).getUTCDay()];
  const others = [...new Set([...yearsIn(text), ...yearsIn(said)])].filter((one) => one > year && one - year <= NEAR_YEARS);
  if (weekday) return dayIn(year) === weekday ? year : others.find((one) => dayIn(one) === weekday) || year;
  return !own && others.length && Date.UTC(year, month - 1, day) < today ? UNKNOWN : year;
};
