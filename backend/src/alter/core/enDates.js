/**
 * 영어 문서의 상대 날짜 말("this Friday", "Monday next week", "tomorrow")에 실제 날짜를 붙인다. No domain imports.
 *
 * 한국어는 anchorRelativeDates(koDates)가 "다음 주 수요일(12월 16일)"처럼 붙이지만, 영어 문서에는 같은 장치가 없어
 * 학부모 공지가 "this Friday"만 적고 날짜 없이 나갔다(2026-12-11 8·9차 측정: 영어 조기 하교 공지).
 * 나중에 읽히는 문서라 읽는 날에 따라 뜻이 바뀐다. 뜻이 흔들리는 "next Friday"(이번 주냐 다음 주냐)는 건드리지 않는다.
 * 한 주는 월요일에 시작하고, 날짜는 한국 시간으로 센다.
 */

const KST_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const kstToday = (now) => {
  const d = new Date(now.getTime() + KST_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};
const mondayOf = (today) => today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;
const enDay = (t) => `${MONTHS[new Date(t).getUTCMonth()]} ${new Date(t).getUTCDate()}`;

// 이미 날짜가 붙어 있으면 건너뛴다: "this Friday (Dec 18)", "this Friday, December 18", "this Friday 12/18".
const MONTH_WORD = `(?:${MONTHS.map((m) => m.slice(0, 3)).join("|")})[a-z]*\\.?`;
const DATE_FOLLOWS = new RegExp(`^\\s*(?:\\(|,?\\s*(?:the\\s+)?(?:${MONTH_WORD}\\s*\\d|\\d{1,2}(?:st|nd|rd|th)?\\b|\\d{1,2}\\s*/))`, "i");

const DAY_GROUP = `(${DAYS.join("|")})`;

/**
 * @param {string} text
 * @param {{ now?: Date, dayWords?: boolean }} [options] dayWords면 "today·tomorrow"도 붙인다.
 * @returns {{ text: string, added: number }}
 */
export const anchorEnglishRelativeDates = (text, { now = new Date(), dayWords = false } = {}) => {
  let out = String(text || "");
  if (!/[A-Za-z]/.test(out)) return { text: out, added: 0 };
  const today = kstToday(now);
  const monday = mondayOf(today);
  const seen = new Set();
  let added = 0;
  const dayOf = (name, weeks) => monday + (weeks * 7 + DAYS.findIndex((d) => d.toLowerCase() === name.toLowerCase())) * DAY_MS;
  const attach = (match, key, t, offset, whole) => {
    if (seen.has(key)) return match;
    // 날짜가 이미 붙은 말이 먼저 나왔으면 뒤의 같은 말도 그 날짜로 읽힌다.
    seen.add(key);
    if (DATE_FOLLOWS.test(whole.slice(offset + match.length))) return match;
    added += 1;
    return `${match} (${enDay(t)})`;
  };

  // "Monday next week", "Friday this week"
  out = out.replace(new RegExp(`\\b${DAY_GROUP}\\s+(next|this)\\s+week\\b`, "gi"), (match, day, which, offset, whole) => {
    const t = dayOf(day, which.toLowerCase() === "next" ? 1 : 0);
    if (which.toLowerCase() === "this" && t < today) return match;
    return attach(match, match.toLowerCase().replace(/\s+/g, " "), t, offset, whole);
  });
  // "this Friday", "this coming Friday": 이번 주의 그 요일. 이미 지났으면 뜻이 흔들리므로 두지 않는다.
  out = out.replace(new RegExp(`\\bthis\\s+(?:coming\\s+)?${DAY_GROUP}\\b`, "gi"), (match, day, offset, whole) => {
    if (/^\s+(?:next|this)\s+week\b/i.test(whole.slice(offset + match.length))) return match;
    const t = dayOf(day, 0);
    if (t < today) return match;
    return attach(match, `this ${day.toLowerCase()}`, t, offset, whole);
  });
  if (dayWords) {
    out = out.replace(/\b(today|tomorrow)\b/gi, (match, word, offset, whole) => {
      const t = today + (word.toLowerCase() === "tomorrow" ? DAY_MS : 0);
      const name = DAYS[(new Date(t).getUTCDay() + 6) % 7];
      if (seen.has(word.toLowerCase()) || DATE_FOLLOWS.test(whole.slice(offset + match.length))) return match;
      seen.add(word.toLowerCase());
      added += 1;
      return `${match} (${name}, ${enDay(t)})`;
    });
  }
  return { text: out, added };
};
