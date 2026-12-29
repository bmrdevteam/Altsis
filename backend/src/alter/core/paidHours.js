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

const AMOUNT = /(?<![\d,])(\d{1,3}(?:,\d{3})+)(?![\d,])/g;
const amountsIn = (text) => [...text.matchAll(AMOUNT)].map((m) => Number(m[1].replace(/,/g, "")));
const MAX_HOURS = 12;
/** 시간당 값에 곱한 시간들(정한 시각의 시간과 다른 것만). 한 줄에 적은 곱셈과, 표에 단가·시간·합계를 줄마다 나눠 적은 것(2026-12-29 full9 ch-03c)을 본다. */
const otherHours = (text, hours) => {
  const paid = text.split("\n").filter((line) => line.includes(PER_HOUR));
  const inline = paid.flatMap((line) => [...line.matchAll(TIMES)].filter((m) => m[2] === HOURS).map((m) => Number(m[1])));
  const all = new Set(amountsIn(text));
  const spread = paid.flatMap(amountsIn).flatMap((rate) => Array.from({ length: MAX_HOURS - 1 }, (_, at) => at + 2).filter((n) => all.has(rate * n) && new RegExp(`(?<!\\d)${n}\\s*${HOURS}`).test(text)));
  return [...inline, ...spread].filter((n) => n !== hours);
};
const roundSpan = (text) => {
  const span = longest(text);
  return span && span.minutes > 0 && span.minutes % 60 === 0 ? { ...span, hours: span.minutes / 60 } : null;
};

/** 이번 말에 적힌 시각과 곱한 시간이 다르면 알릴 말. 다섯 번 가운데 두 번은 「맞게 계산했습니다」라고 하고 지나갔다(full8·full9). */
export const paidHoursNote = (message) => {
  const text = String(message || "");
  const span = roundSpan(text);
  const [wrong] = span ? otherHours(text, span.hours) : [];
  return wrong ? `이번 말에 적힌 시각(${span.label})은 ${span.hours}시간인데 시간당 값에는 ${wrong}시간을 곱했습니다. 되묻지 말고 금액은 적힌 대로 쓰되, 이 어긋남과 ${span.hours}시간으로 셈한 금액을 답에 알려 확인을 부탁하세요.` : "";
};

/** @returns {string[]} */
export const wrongPaidHours = ({ request, after }) => {
  const text = String(after || "");
  const span = roundSpan(text);
  if (!span) return [];
  const said = new Set([...String(request || "").matchAll(NUMBER)].map((m) => Number(m[1])));
  if (!said.has(span.from) || !(said.has(span.to) || said.has(span.to - 12))) return [];
  const [wrong] = otherHours(text, span.hours);
  return wrong ? [`사용자가 맞다고 한 시각(${span.label})으로는 ${span.hours}시간인데 시간당 값에는 ${wrong}시간을 곱함(금액·합계·확인 필요 줄도 함께)`] : [];
};
