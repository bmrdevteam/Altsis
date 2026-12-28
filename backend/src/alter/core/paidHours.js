/**
 * 시간당 값에 곱한 시간이 정한 시각과 맞는가. No domain imports.
 * 「시간도 10시~12시가 맞아. 고쳐 줘」에 시각만 두고 「시간당 80,000원 × 3시간 = 240,000원」을 끝까지 남겼다
 * (2026-12-28 ch-03c, 네 번 가운데 두 번). 곱셈 자체는 맞아 셈 확인에는 걸리지 않는다.
 * 사용자가 이번 말에서 그 시각을 다시 말했을 때만 본다: 처음 받은 메모의 어긋남은 사용자에게 물을 일이다.
 */
const PER_HOUR = "시간당";
const HOURS = "시간";
const SPAN = /(?<!\d)(\d{1,2}):(\d{2})\s*[~–-]\s*(\d{1,2}):(\d{2})(?!\d)/g;
const TIMES = /[×x*]\s*(\d{1,2})\s*(\p{L}{2})/gu;
const NUMBER = /(?<!\d)(\d{1,2})(?!\d)/g;

const longest = (text) =>
  [...text.matchAll(SPAN)]
    .map(([, h1, m1, h2, m2]) => ({ from: Number(h1), to: Number(h2), label: `${h1}:${m1}~${h2}:${m2}`, minutes: Number(h2) * 60 + Number(m2) - Number(h1) * 60 - Number(m1) }))
    .sort((a, b) => b.minutes - a.minutes)[0];

/** @returns {string[]} */
export const wrongPaidHours = ({ request, after }) => {
  const text = String(after || "");
  const span = longest(text);
  if (!span || span.minutes <= 0 || span.minutes % 60) return [];
  const said = new Set([...String(request || "").matchAll(NUMBER)].map((m) => Number(m[1])));
  if (!said.has(span.from) || !(said.has(span.to) || said.has(span.to - 12))) return [];
  const hours = span.minutes / 60;
  const wrong = text
    .split("\n")
    .filter((line) => line.includes(PER_HOUR))
    .flatMap((line) => [...line.matchAll(TIMES)].filter((m) => m[2] === HOURS && Number(m[1]) !== hours).map((m) => Number(m[1])));
  return wrong.length ? [`사용자가 맞다고 한 시각(${span.label})으로는 ${hours}시간인데 시간당 값에는 ${wrong[0]}시간을 곱함(금액·합계·확인 필요 줄도 함께)`] : [];
};
