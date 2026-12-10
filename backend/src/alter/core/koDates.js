/**
 * 글 속 한국어 날짜의 요일을 코드가 맞춘다. 저가 모델은 요일 셈을 자주 틀린다(2026-12-11 실측).
 * - 이미 요일이 붙은 날짜는 틀렸으면 고친다: "12/15(월)" → "12/15(화)".
 * - insertMissing이면 요일 없는 "12월 15일"·"2026-12-15"에 요일을 붙인다. 문서 초안에만 쓴다.
 *   "1/2"는 분수일 수 있어 요일 없는 M/D에는 붙이지 않는다. "매년·매월" 뒤와 지금에서 1년 넘게 먼 날짜도 그대로 둔다.
 * 해가 없으면 지금(한국 시간)과 가장 가까운 해로 본다.
 */

const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const KST_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const NEAR_DAYS = 366;

const kstToday = (now) => {
  const d = new Date(now.getTime() + KST_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

const validDate = (year, month, day) => {
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;
  const t = Date.UTC(year, month - 1, day);
  const d = new Date(t);
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day ? t : null;
};

/** 해가 없으면 지금과 가장 가까운 해. 그 날짜가 없으면(2/29) null. */
const resolveDate = ({ year, month, day }, today) => {
  if (year) return validDate(year, month, day);
  const base = new Date(today).getUTCFullYear();
  let best = null;
  for (const y of [base - 1, base, base + 1]) {
    const t = validDate(y, month, day);
    if (t != null && (best == null || Math.abs(t - today) < Math.abs(best - today))) best = t;
  }
  return best;
};

export const koWeekday = (t) => DAYS[new Date(t).getUTCDay()];

const fullYear = (text) => (text ? Number(text.length === 2 ? `20${text}` : text) : 0);

// 요일이 붙은 날짜: 날짜 부분(그룹 1)과 요일 글자(그룹 마지막)를 나눠 본다.
const WITH_DAY = [
  // 2026-12-15(화), 2026.12.15.(화), 26.12.15 (화)
  {
    re: /((?:(\d{4}|\d{2})[-./]\s?)(\d{1,2})[-./]\s?(\d{1,2})\.?)(\s*\(\s*)([일월화수목금토])(요일)?(\s*\))/g,
    parts: (m) => ({ year: fullYear(m[2]), month: Number(m[3]), day: Number(m[4]) }),
  },
  // 12월 15일(화), 2026년 12월 15일 (화요일)
  {
    re: /((?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일)(\s*\(\s*)([일월화수목금토])(요일)?(\s*\))/g,
    parts: (m) => ({ year: fullYear(m[2]), month: Number(m[3]), day: Number(m[4]) }),
  },
  // 12월 15일 화요일
  {
    re: /((?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일)(\s+)([일월화수목금토])(요일)()/g,
    parts: (m) => ({ year: fullYear(m[2]), month: Number(m[3]), day: Number(m[4]) }),
  },
  // 12/15(화)
  {
    re: /((?<![\d/])()(\d{1,2})\/(\d{1,2}))(\s*\(\s*)([일월화수목금토])(요일)?(\s*\))/g,
    parts: (m) => ({ year: 0, month: Number(m[3]), day: Number(m[4]) }),
  },
];

/** 틀린 요일을 고친다. 고친 곳 수도 돌려준다. */
export const fixWrongWeekdays = (text, now = new Date()) => {
  let out = String(text || "");
  let fixed = 0;
  const today = kstToday(now);
  for (const { re, parts } of WITH_DAY) {
    out = out.replace(re, (...m) => {
      const t = resolveDate(parts(m), today);
      if (t == null) return m[0];
      const right = koWeekday(t);
      if (right === m[6]) return m[0];
      fixed += 1;
      return `${m[1]}${m[5]}${right}${m[7] || ""}${m[8] || ""}`;
    });
  }
  return { text: out, fixed };
};

// 요일 없는 날짜. 바로 뒤에 요일(괄호 포함)이 오면 건너뛴다.
const NO_DAY = [
  {
    re: /(?<![\d.])((?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일)(?!\s*\(?\s*[일월화수목금토](?:요일|\)))/g,
    parts: (m) => ({ year: fullYear(m[2]), month: Number(m[3]), day: Number(m[4]) }),
  },
  {
    re: /(?<![\d.\-/])((\d{4})-(\d{1,2})-(\d{1,2}))(?![\d:T])(?!\s*\(?\s*[일월화수목금토](?:요일|\)))/g,
    parts: (m) => ({ year: Number(m[2]), month: Number(m[3]), day: Number(m[4]) }),
  },
];

/** 요일 없는 날짜에 요일을 붙인다(문서 초안용). */
export const addMissingWeekdays = (text, now = new Date()) => {
  let out = String(text || "");
  let added = 0;
  const today = kstToday(now);
  for (const { re, parts } of NO_DAY) {
    out = out.replace(re, (...m) => {
      const offset = m[m.length - 2];
      const before = out.slice(Math.max(0, offset - 4), offset);
      if (/매(년|월|해)\s*$/.test(before)) return m[0];
      const t = resolveDate(parts(m), today);
      if (t == null || Math.abs(t - today) > NEAR_DAYS * DAY_MS) return m[0];
      added += 1;
      return `${m[1]}(${koWeekday(t)})`;
    });
  }
  return { text: out, added };
};

/**
 * @param {string} text
 * @param {{ now?: Date, insertMissing?: boolean }} [options]
 */
export const groundWeekdays = (text, { now = new Date(), insertMissing = false } = {}) => {
  const wrong = fixWrongWeekdays(text, now);
  if (!insertMissing) return { text: wrong.text, fixed: wrong.fixed, added: 0 };
  const missing = addMissingWeekdays(wrong.text, now);
  return { text: missing.text, fixed: wrong.fixed, added: missing.added };
};
