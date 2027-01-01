/**
 * 글 속 한국어 날짜의 요일을 코드가 맞춘다. 저가 모델은 요일 셈을 자주 틀린다(2026-12-11 실측).
 * - 이미 요일이 붙은 날짜는 틀렸으면 고친다: "12/15(월)" → "12/15(화)".
 * - insertMissing이면 요일 없는 "12월 15일"·"2026-12-15"에 요일을 붙인다.
 *   "1/2"는 분수일 수 있어 요일 없는 M/D에는 지금에서 45일 안이고, 분수꼴(1/2, 3/4)이 아니고, 뒤에 수량 말이 없을 때만 붙인다.
 *   "매년·매월" 뒤와 지금에서 1년 넘게 먼 날짜도 그대로 둔다.
 * - anchorRelativeDates는 "다음 주 금요일"·"내일"처럼 읽는 날에 따라 뜻이 바뀌는 말 뒤에 실제 날짜를 붙인다.
 *   저가 모델은 이 셈을 자주 틀리거나 아예 풀지 않는다(2026-12-11 실측: 문자 안내에 "다음 주 금요일"만 남음).
 * - calendarLines는 모델이 셈하지 않고 찾아 쓰도록 이번 주·다음 주 날짜를 늘어놓는다.
 * 해가 없으면 지금(한국 시간)과 가장 가까운 해로 본다. 「오늘」은 학교 시간대의 날짜다: 부르는 쪽이 zone(없으면 서울)을 넘긴다.
 */
import { dueAhead } from "./dueWeekday.js"; import { columnYear } from "./columnYear.js"; import { pastRecordYear } from "./pastRecord.js"; import { DEFAULT_TIME_ZONE, zonedParts } from "./time.js"; import { distantYearBefore, yearInDoc, rangeEndYear } from "./distantYear.js";
import { inFractionMath } from "./fractionMath.js";
import { afterEvent, onDatedLine } from "./datedLine.js"; import { inDateColumn } from "./dateColumn.js";
import { nearDates, yearByWeekday } from "./dateYear.js"; import { plannedYear, yearSaidBefore } from "./plannedYear.js";
const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
const DAY_MS = 24 * 60 * 60 * 1000;
const NEAR_DAYS = 366, FAR_MS = 21 * DAY_MS; // 잘못 센 날짜는 한두 주 어긋난다. 더 멀면 오늘이 아니라 다른 일을 기준으로 센 것이다(ch-38a)

export const kstToday = (now, zone = DEFAULT_TIME_ZONE) => { // 그 순간의 학교 날짜(UTC 0시 ms). zone이 없으면 서울(이름은 서울 고정이던 때의 것)
  const { year, month, day } = Number.isNaN(now.getTime()) ? {} : zonedParts(now, zone || DEFAULT_TIME_ZONE);
  return Date.UTC(year, month - 1, day);
};

export const koWeekday = (t) => DAYS[new Date(t).getUTCDay()];

/**
 * 해가 없으면 지금과 가장 가까운 해. 그 날짜가 없으면(2/29) null.
 * weekday는 사용자가 적은 요일일 때만 준다(초안의 요일은 틀릴 수 있다). 가까운 날이 이미 지났고 그 요일이 다가올 해와 맞으면 그 해다.
 * 다가올 날의 요일이 틀렸으면 요일을 잘못 적은 것이라 지난해로 보지 않는다(12월 24일에 말한 「12월 26일(금)」).
 */
export const resolveDate = ({ weekday, ...date }, today) => {
  const near = nearDates(date, today);
  const coming = weekday && near[0] < today && koWeekday(near[0]) !== weekday && near.find((t) => t > today && koWeekday(t) === weekday);
  return coming || (near[0] ?? null);
};

const fullYear = (text) => (text ? Number(text.length === 2 ? `20${text}` : text) : 0);

/** 날짜 바로 앞에 해가 이미 적혀 있는가(「2027년 1/30」처럼 정규식이 해를 못 잡은 띄어쓰기 꼴 포함). */
export const yearBefore = (whole, offset) => /\d{4}\s*(?:년|[./-])\s*$/.test(String(whole).slice(Math.max(0, offset - 8), offset));
// 요일이 붙은 날짜: 날짜 부분(그룹 1)과 요일 글자(그룹 마지막)를 나눠 본다.
export const WITH_DAY = [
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
  // 12/15(화), 1. 6.(수): 「2027. 1. 6.(수)」의 가운데와 차례 번호 뒤는 보지 않는다
  {
    re: /((?<![\d/])()(\d{1,2})(?:\/|(?<!\d\.\s?\d{1,2})\.\s?)(\d{1,2})\.?)(\s*\(\s*)([일월화수목금토])(요일)?(\s*\))/g,
    parts: (m) => ({ year: 0, month: Number(m[3]), day: Number(m[4]) }),
  },
];

/**
 * 글 속에서 앞으로 반년 안의 토·일요일 날짜. 적힌 차례대로, 같은 날은 한 번.
 * 요일을 맞춘 뒤의 글에 쓴다(groundWeekdays). 학교 일은 주말에 잡히면 실수인 때가 많아
 * 답이 짚게 한다(2026-12-11 5차 측정: 토요일 마감·토요일 상담·일요일 아침 알림을 짚지 않음).
 * @returns {Array<{ t: number, label: string }>}
 */
export const weekendDates = (text, now = new Date(), zone = undefined) => {
  const today = kstToday(now, zone);
  const found = [];
  const seen = new Set();
  const source = String(text || "");
  for (const { re, parts } of WITH_DAY) {
    for (const m of source.matchAll(new RegExp(re.source, re.flags))) {
      const t = resolveDate(parts(m), today);
      if (t == null || t < today || t > today + SHORT_DATED_NEAR_DAYS * DAY_MS) continue;
      const day = new Date(t).getUTCDay();
      if ((day !== 0 && day !== 6) || seen.has(t)) continue;
      seen.add(t);
      found.push({ t, at: m.index, label: `${new Date(t).getUTCMonth() + 1}월 ${new Date(t).getUTCDate()}일(${koWeekday(t)})` });
    }
  }
  return found.sort((a, b) => a.at - b.at).map(({ t, label }) => ({ t, label }));
};

/**
 * 해가 적히지 않았는데 올해가 아닌 날짜에 해를 붙인다. 나중에 읽히는 문서용(회의록·가정통신문).
 * 12월에 쓴 회의록의 "1/30(토)"은 다음 해 1월인데, 문서만 보면 어느 해인지 알 수 없다
 * (2026-12-11 6차 측정: 모델이 어떤 때는 "2027년 1월 30일", 어떤 때는 "1/30"으로 써서 흔들림).
 * 요일이 붙은 날짜만 본다(요일을 맞추고 붙인 뒤에 쓴다). "1/30(토)" → "2027. 1. 30.(토)",
 * "1월 30일(토)" → "2027년 1월 30일(토)". 올해 날짜는 그대로 둔다.
 * @returns {{ text: string, added: number }}
 */
export const yearOnOtherYearDates = (text, now = new Date(), zone = undefined, said = "") => {
  const today = kstToday(now, zone);
  const thisYear = new Date(today).getUTCFullYear();
  let out = String(text || "");
  let added = 0;
  // WITH_DAY[1]: 12월 15일(화) / WITH_DAY[2]: 12월 15일 화요일 / WITH_DAY[3]: 12/15(화)
  for (const [index, form] of [[1, "ko"], [2, "ko"], [3, "dot"]]) {
    const { re, parts } = WITH_DAY[index];
    out = out.replace(re, (...m) => {
      const p = parts(m);
      if (p.year) return m[0];
      const whole = m[m.length - 1];
      const offset = m[m.length - 2];
      if (yearBefore(whole, offset)) return m[0];
      const t = resolveDate({ ...p, year: yearByWeekday(said, p, today, { forms: WITH_DAY, resolve: resolveDate }) || pastRecordYear(said, p, today) }, today);
      if (t == null) return m[0];
      const year = new Date(t).getUTCFullYear();
      if (year === thisYear || year === yearSaidBefore(whole, offset)) return m[0];
      added += 1;
      const rest = m[0].slice(m[1].length);
      return form === "ko" ? `${year}년 ${m[1].trim()}${rest}` : `${year}. ${p.month}. ${p.day}.${rest}`;
    });
  }
  return { text: out, added };
};

/**
 * 기록으로 남는 문서(회의록)의 요일 붙은 날짜를 한 꼴로 적는다: "2026년 12월 9일(수)".
 * 올해 날짜에도 해를 적는다. 기록은 해가 지나서 읽히고, 한 문서에 "12/9(수)"·"12월 16일 수요일"·"2026-12-09"가
 * 섞이면 읽기 어렵다(2026-12-11 8차 측정: 회의록 날짜의 해가 다시 빠지고 꼴 세 가지가 섞임).
 * 요일을 맞춘 뒤의 글에 쓴다(groundWeekdays). 해를 모르는 날짜는 지금과 가장 가까운 해로 본다.
 */
// anchorRelativeDates가 붙인 "다음 주 수요일(12월 16일)"·"내일(12월 12일 토요일)". 기록에서는 상대 말을 날짜로 바꾼다.
// 모델이 직접 쓴 "오늘(2026년 12월 12일(토))"·"다음 주 수요일인 **12월 16일(수)**"도 같은 자리다: 기록에는 날짜만 남긴다
// (2026-12-12 실측: 상대 말과 날짜가 겹쳐 "12월 16일(수)인 **2026년 12월 16일(수)**"로 날짜가 두 번 나옴).
const RELATIVE_WORD = "(?:(?:이번|다음|다다음|지난)\\s*주\\s*[일월화수목금토]요일|오늘|내일|모레|글피|어제|그제)";
const ANCHORED_RELATIVE = new RegExp(
  `(?<![가-힣])${RELATIVE_WORD}\\s*\\((?:\\d{4}\\s*년\\s*)?(\\d{1,2})월\\s*(\\d{1,2})일(?:\\s*[일월화수목금토]요일|\\s*\\(\\s*[일월화수목금토]\\s*\\))?\\s*\\)`,
  "g"
);
const RELATIVE_THEN_DATE = new RegExp(
  `(?<![가-힣])${RELATIVE_WORD}\\s*(?:인|,)\\s*(?=(?:\\*\\*\\s*)?(?:\\d{4}\\s*년\\s*)?\\d{1,2}월\\s*\\d{1,2}일)`,
  "g"
);

export const recordDates = (text, now = new Date(), zone = undefined) => {
  const today = kstToday(now, zone);
  let changed = 0;
  let out = String(text || "")
    .replace(RELATIVE_THEN_DATE, () => {
      changed += 1;
      return "";
    })
    .replace(ANCHORED_RELATIVE, (whole, month, day) => {
      const t = resolveDate({ year: 0, month: Number(month), day: Number(day) }, today);
      if (t == null) return whole;
      changed += 1;
      return `${month}월 ${day}일(${koWeekday(t)})`;
    });
  for (const { re, parts } of WITH_DAY) {
    out = out.replace(re, (...m) => {
      const whole = m[m.length - 1];
      const offset = m[m.length - 2];
      if (!parts(m).year && yearBefore(whole, offset)) return m[0];
      const t = resolveDate(parts(m), today);
      if (t == null) return m[0];
      const d = new Date(t);
      const next = `${d.getUTCFullYear()}년 ${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${koWeekday(t)})`;
      if (next !== m[0]) changed += 1;
      return next;
    });
  }
  return { text: out, changed };
};

const SAME_MONTH_NEXT = /(?<!\d)(\d{1,2})([^\d\n(]{0,2}\()(\p{L})((?:\p{L}{2})?\)[^\d\n(]{1,4})(\d{1,2})([^\d\n(]{0,2}\()(\p{L})(?=(?:\p{L}{2})?\))/gu;
/** 틀린 요일을 고친다. 고친 곳 수도 돌려준다. */
export const fixWrongWeekdays = (text, now = new Date(), zone = undefined, said = "", told = said) => {
  let out = String(text || "");
  let fixed = 0;
  const today = kstToday(now, zone);
  for (const { re, parts } of WITH_DAY) {
    out = out.replace(re, (...m) => {
      const p = parts(m), t = resolveDate({ ...p, year: p.year || rangeEndYear(m[m.length - 1], m[m.length - 2], p, today, resolveDate) || columnYear(m[m.length - 1], m[m.length - 2]) || yearInDoc({ text, said, ...p, weekday: m[6] }, today) || yearByWeekday(said, p, today, { forms: WITH_DAY, resolve: resolveDate, text }) || pastRecordYear(told, p, today) || plannedYear({ text, said, ...p, weekday: m[6] }, today) || distantYearBefore(m[m.length - 1], m[m.length - 2], today) }, today); // 먼 해를 말하는 글이면 그 해의 요일로 본다
      if (t == null) return m[0];
      const right = koWeekday(t);
      if (right === m[6]) return m[0];
      fixed += 1;
      return `${m[1]}${m[5]}${right}${m[7] || ""}${m[8] || ""}`;
    });
  }
  // 달을 줄여 쓴 뒤 날짜(「1월 11일(월)부터 22일(토)」·「1/11(월)~15(목)」)는 맞춘 앞 요일에서 날 수만큼 센다. 달을 넘기면 모른다.
  out = out.replace(SAME_MONTH_NEXT, (whole, from, open, first, mid, to, open2, day) => {
    const right = DAYS[(DAYS.indexOf(first) + Number(to) - Number(from)) % 7];
    if (!DAYS.includes(first) || !DAYS.includes(day) || Number(to) <= Number(from) || right === day) return whole;
    return (fixed += 1) && `${from}${open}${first}${mid}${to}${open2}${right}`;
  });
  return { text: out, fixed };
};

// 요일 없는 날짜. 바로 뒤에 요일(괄호 포함)이 오면 건너뛴다.
const SHORT_NEAR_DAYS = 45;
// 날짜 글로 보이는 M/D는 반년 안쪽까지 본다(해가 바뀌는 학기 일정).
const SHORT_DATED_NEAR_DAYS = 183;
const DATED_TEXT = /(?<![\d./])\d{1,2}\/\d{1,2}\s*\(\s*[일월화수목금토]\s*\)/;
const DATE_NEXT = /^\s*(?:까지|부터|에(?=$|[\s,.])|~|–|\d{1,2}:\d{2}|\d{1,2}\s*시)/;
export const NO_DAY = [
  {
    re: /(?<![\d.])((?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일)(?!\s*\(?\s*[일월화수목금토](?:요일|\)))/g,
    parts: (m) => ({ year: fullYear(m[2]), month: Number(m[3]), day: Number(m[4]) }),
  },
  {
    re: /(?<![\d.\-/])((\d{4})-(\d{1,2})-(\d{1,2}))(?![\d:T])(?!\s*\(?\s*[일월화수목금토](?:요일|\)))/g,
    parts: (m) => ({ year: Number(m[2]), month: Number(m[3]), day: Number(m[4]) }),
  },
];

// 12/15처럼 해 없는 M/D. 분수·점수("3/4 출석", "1/2학기")와 구분하려고 가까운 날짜만 본다.
export const SHORT_NO_DAY = {
  re: /(?<![\d./\-:])((\d{1,2})\/(\d{1,2}))(?![\d/%.])(?!\s*\(?\s*[일월화수목금토](?:요일|\)))(?!\s*(?:학기|점|명|개|쪽|페이지|문항|차시|교시|회|건|부|장|권|줄|칸|answered|submitted|responded|graded|done|completed?|students?|people|responses?|answers?|pages?|items?)(?![a-z]))/gi,
  parts: (m) => ({ year: 0, month: Number(m[2]), day: Number(m[3]) }),
  near: SHORT_NEAR_DAYS, counts: true, // counts: 앞말이 세는 말이면 몇 가운데 몇이다(addMissingWeekdays의 앞말 보기)
  // "1/2 남음", "2/2"처럼 분자가 분모보다 크지 않고 분모가 10 이하면 분수다(날짜 1/5도 빠지지만 틀리게 붙이는 것보다 낫다. 같은 수 #2754).
  skip: (m) => Number(m[2]) <= Number(m[3]) && Number(m[3]) <= 10,
  // 날짜 글이면 그렇지 않다. 같은 글에 요일 붙은 M/D가 이미 있거나("12/9(수)") 바로 뒤에 날짜 토씨·시각이 오면("1/10까지", "1/30 10:00")
  // 그 M/D는 날짜다. 이것을 분수·먼 날짜로 두면 한 문서 안에서 어떤 날짜에만 요일이 빠졌다(2026-12-11 4차 측정: 회의록 1/30·1/10).
  // 분수로 볼지는 바로 뒤 말로만 정한다(요일 붙은 날짜가 있는 글에도 "출석 3/4"는 있을 수 있다).
  dated: (m, whole) => DATE_NEXT.test(whole.slice(m[m.length - 2] + m[0].length)) || inDateColumn(whole, m[m.length - 2]),
  datedText: (whole) => DATED_TEXT.test(whole),
  datedNear: SHORT_DATED_NEAR_DAYS,
};

// 괄호 없이 쓴 요일도 요일이다: "12/7 월~12/13 일", "12/12, 토", "월요일 12/7". 이런 곳에 (월)을 또 붙이면
// "12/7(월) 월~"처럼 요일이 두 번 나온다(2026-12-11 4차 측정). 날짜 앞뒤에 요일이 있으면 붙이지 않는다.
// 뒤: 요일 글자 다음에 한글이 오면 다른 낱말이다("12/15 수업", "12월 9일 월말"). 표의 옆 칸이 요일이어도 요일이다(「| 3/2 | 화 |」, 2026-12-29 ch-35a).
const DAY_AFTER = /^\s*[,·|]?\s*\(?\s*[일월화수목금토](?:요일|\)|(?![가-힣]))/;
const DAY_BEFORE = /(?:[일월화수목금토]요일|[(|]\s*[일월화수목금토]\s*[)|])\s*,?\s*$/;

/** 날짜(start~end) 바로 앞이나 뒤에 요일이 이미 쓰여 있는가. */
export const weekdayBeside = (whole, start, end) =>
  DAY_AFTER.test(whole.slice(end)) || DAY_BEFORE.test(whole.slice(Math.max(0, start - 12), start));

/** 요일 없는 날짜에 요일을 붙인다. */
export const addMissingWeekdays = (text, now = new Date(), zone = undefined, said = "", told = said) => {
  let out = String(text || "");
  let added = 0;
  const today = kstToday(now, zone);
  for (const { re, parts, near = NEAR_DAYS, skip, dated, datedText, datedNear, counts } of [...NO_DAY, SHORT_NO_DAY]) {
    out = out.replace(re, (...m) => {
      const offset = m[m.length - 2];
      const whole = m[m.length - 1];
      // 앞말 보기. [1] 되풀이 말(매년·매월)이나 음력 날짜면 붙이지 않는다. 그 밖의 맞음은 세는 말이다: 해 없는 M/D(counts)가 그 뒤에 오면 날짜가 아니라 몇 가운데 몇이다(「답 2/2」「제출 12/15」「answered 3/3」 #2754). 뒤에 날짜 말이 오면 날짜다(「제출 12/20까지」).
      const lead = /(매(?:년|월|해)|음력)\s*$|(?:답|제출|응답|출석|채점|완료|참여|진행|\b(?:answers?|answered|submitted|responses?|responded|graded|done|completed?))\s*[:：]?\s*$/i.exec(whole.slice(Math.max(0, offset - 14), offset));
      const isDated = !!dated?.(m, whole);
      if (lead?.[1] || (!parts(m).year && (distantYearBefore(whole, offset, today) || pastRecordYear(told, parts(m), today))) || (!isDated && (skip?.(m) || (lead && counts)))) return m[0];
      if (weekdayBeside(whole, offset, offset + m[0].length) || (counts && inFractionMath(whole, offset, offset + m[0].length))) return m[0];
      const p = parts(m), t = resolveDate({ ...p, year: p.year || rangeEndYear(whole, offset, p, today, resolveDate) || yearInDoc({ text, said, ...p }, today) || yearByWeekday(said, p, today, { forms: WITH_DAY, resolve: resolveDate, text }) || plannedYear({ text, said, ...p }, today) }, today);
      const far = isDated || datedText?.(whole) ? datedNear : near;
      if (t == null || Math.abs(t - today) > far * DAY_MS) return m[0];
      added += 1;
      return `${m[1]}(${koWeekday(t)})`;
    });
  }
  return { text: out, added };
};

/**
 * @param {string} text
 * @param {{ now?: Date, insertMissing?: boolean, said?: string, told?: string }} [options] told: 사용자가 한 말만(겪은 일의 기록인지 본다)
 */
export const groundWeekdays = (text, { now = new Date(), zone = undefined, insertMissing = false, said = "", told = said } = {}) => {
  const wrong = fixWrongWeekdays(text, now, zone, said, told);
  if (!insertMissing) return { text: wrong.text, fixed: wrong.fixed, added: 0 };
  const missing = addMissingWeekdays(wrong.text, now, zone, said, told);
  return { text: missing.text, fixed: wrong.fixed, added: missing.added };
};

const WEEK_WORDS = [
  [/다다음\s?주/, 2],
  [/다음\s?주|차주/, 1],
  [/이번\s?주|금주/, 0],
  [/지난\s?주|저번\s?주/, -1],
];
export const DAY_WORDS = { 그저께: -2, 그제: -2, 어제: -1, 오늘: 0, 내일: 1, 모레: 2, 글피: 3 };
const WEEKDAY_INDEX = { 월: 0, 화: 1, 수: 2, 목: 3, 금: 4, 토: 5, 일: 6 };

const mondayOf = (today) => today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;
const isSunday = (today) => new Date(today).getUTCDay() === 0;
const koDay = (t) => `${new Date(t).getUTCMonth() + 1}월 ${new Date(t).getUTCDate()}일`;
const shortDay = (t) => `${new Date(t).getUTCMonth() + 1}/${new Date(t).getUTCDate()}(${koWeekday(t)})`;

// 이미 날짜가 붙어 있으면 건너뛴다: "다음 주 금요일(12/18)", "내일 12월 12일", "내일(토)".
// "다음 주 수요일인 **12월 16일(수)**"처럼 '인'·굵게 표시 뒤에 날짜를 적은 것도 붙은 것으로 본다(날짜가 두 번 나오지 않게).
const DATE_FOLLOWS = /^\s*(?:(?:인|,)\s*)?(?:\*\*\s*)?(?:\(|\d{1,4}\s*[월/.\-년])/;

/**
 * 읽는 날에 따라 뜻이 바뀌는 날짜 말 뒤에 실제 날짜를 붙인다. 같은 말은 처음 한 번만 붙인다.
 * 한 주는 월요일에 시작한다. dayWords면 "오늘·내일·모레"도 붙인다(나중에 읽힐 문서용).
 * @param {string} text
 * @param {{ now?: Date, dayWords?: boolean }} [options]
 */
export const anchorRelativeDates = (text, { now = new Date(), zone = undefined, dayWords = false } = {}) => {
  let out = String(text || ""), added = 0;
  const today = kstToday(now, zone);
  const monday = mondayOf(today);
  const seen = new Set();
  const week = new RegExp(
    `(?<![가-힣])(${WEEK_WORDS.map(([re]) => re.source).join("|")})\\s*([월화수목금토일])요일`,
    "g"
  );
  out = out.replace(week, (match, word, day, offset, whole) => {
    const key = match.replace(/\s/g, "");
    if (seen.has(key) || DATE_FOLLOWS.test(whole.slice(offset + match.length)) || onDatedLine(whole, offset) || afterEvent(whole, offset, offset + match.length)) return match;
    const weeks = WEEK_WORDS.find(([re]) => new RegExp(`^(?:${re.source})$`).test(word))[1];
    seen.add(key);
    added += 1;
    return `${match}(${koDay(monday + (weeks * 7 + WEEKDAY_INDEX[day]) * DAY_MS)})`;
  });
  if (dayWords) {
    const days = new RegExp(`(?<![가-힣])(${Object.keys(DAY_WORDS).join("|")})(?!날|밤새)`, "g");
    out = out.replace(days, (match, word, offset, whole) => {
      // "내일은"처럼 조사는 뒤에 두고, 다른 낱말의 일부("오늘날", "어제오늘")는 건너뛴다.
      const rest = whole.slice(offset + match.length);
      if (/^(?:오늘|내일|어제)/.test(rest)) return match;
      if (seen.has(word) || DATE_FOLLOWS.test(rest) || onDatedLine(whole, offset)) return match;
      seen.add(word);
      added += 1;
      const t = today + DAY_WORDS[word] * DAY_MS;
      return `${match}(${koDay(t)} ${koWeekday(t)}요일)`;
    });
  }
  return { text: out, added };
};

/**
 * 모델에게 줄 달력. 상대 날짜를 셈하지 않고 찾아 쓰게 한다.
 * "이번 주 12/7(월) … 12/13(일)", "다음 주 …", 그다음 월요일들.
 */
export const calendarLines = (now = new Date(), { laterMondays = 4, zone = undefined } = {}) => {
  const today = kstToday(now, zone);
  const monday = mondayOf(today);
  const week = (start) => Array.from({ length: 7 }, (_v, i) => shortDay(start + i * DAY_MS)).join(" ");
  // 해가 바뀌면 밝힌다: 해 없는 「1/3(일)」을 올해 1월로 적었다(2026-12-27 of-week-plan-real 네 번 가운데 세 번).
  const nextYear = new Date(monday + (laterMondays + 1) * 7 * DAY_MS).getUTCFullYear(), turns = nextYear > new Date(today).getUTCFullYear() ? `1월은 ${nextYear}년` : "";
  const later = Array.from({ length: turns ? Math.min(2, laterMondays) : laterMondays }, (_v, i) => shortDay(monday + (i + 2) * 7 * DAY_MS).split("(")[0]); // 지시문 크기 한도 안에서 새해 줄을 넣으려고 먼 월요일을 뺀다
  // 일요일에는 캘린더 화면(일~토)이 오늘부터 토요일을 이번 주로 보여 준다. 「이번 주 일정」은 그 주로 본다(#901).
  // 「다음 주 월요일」 같은 요일 말은 그대로 월요일 시작 주로 읽는다(일요일의 「다음 주 월요일」은 내일).
  if (isSunday(today)) {
    return [
      `어제 ${shortDay(today - DAY_MS)}, 내일 ${shortDay(today + DAY_MS)}, 모레 ${shortDay(today + 2 * DAY_MS)}`,
      `이번 주(캘린더 일~토): ${week(today)}`,
      `다음 주 요일(월~일): ${week(monday + 7 * DAY_MS)}`,
      later.length ? `그다음 월요일: ${later.join(", ")}` : "", turns,
    ]
      .filter(Boolean)
      .join("\n");
  }
  return [
    `어제 ${shortDay(today - DAY_MS)}, 내일 ${shortDay(today + DAY_MS)}, 모레 ${shortDay(today + 2 * DAY_MS)}`,
    `이번 주(일~토): ${week(monday - DAY_MS)}`, // 캘린더 주간 보기와 같은 일요일 시작(#901 12/15 재검증)
    `다음 주(일~토): ${week(monday + 6 * DAY_MS)}`,
    later.length ? `그다음 월요일: ${later.join(", ")}` : "", turns,
  ]
    .filter(Boolean)
    .join("\n");
};

export const MENTION_RES = [
  { re: /(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일/g, parts: (m) => ({ year: fullYear(m[1]), month: Number(m[2]), day: Number(m[3]) }) },
  { re: /(?<![\d./-])(\d{4})-(\d{1,2})-(\d{1,2})(?![\d])/g, parts: (m) => ({ year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }) },
  { re: /(?<![\d/])(\d{1,2})\/(\d{1,2})\s*\(\s*[일월화수목금토]/g, parts: (m) => ({ year: 0, month: Number(m[1]), day: Number(m[2]) }) },
];
const MENTION_NEAR_DAYS = 183;

/**
 * 요청에 나온 날짜(한국 시간 그날 0시, UTC 기준 ms). "12월 17일", "2026-12-17", "12/17(목)"과
 * "내일"·"다음 주 목요일"처럼 날짜로 풀 수 있는 말. 지금에서 반년 안만, 적힌 차례로 같은 날은 한 번, 넷까지.
 * 날짜를 물은 요청에 그날의 학교 일정을 미리 붙이는 데 쓴다(2026-12-11 하루 평가 5번: 체험학습 날이 기말고사인데 일정을 안 봄).
 */
/**
 * 같은 줄에서 "다음 주 화요일 5교시랑 목요일 3교시"처럼 앞에 주를 말하고 뒤 요일은 맨 요일로 쓴 꼴을
 * "… 다음 주 목요일 3교시"로 채운다. 읽는 사람은 같은 주로 읽는데 코드는 맨 요일을 날짜로 못 읽어,
 * 그 목요일이 기말고사 날인 것을 놓쳤다(2026-12-12 하루 평가 8번). 날짜가 바로 붙은 요일("12월 17일 목요일"),
 * "매주 목요일" 같은 되풀이 말은 건드리지 않는다. 요청을 읽을 때만 쓴다(모델 답은 바꾸지 않음).
 */
export const inheritWeekWords = (text) => {
  const weekSrc = WEEK_WORDS.map(([re]) => re.source).join("|");
  const token = new RegExp(`(?<![가-힣])(${weekSrc})\\s*([월화수목금토일]요일)|(^|[^가-힣])([월화수목금토일]요일)`, "g");
  // 같은 줄 안에서 가장 최근에 말한 주를 맨 요일에 이어 붙인다(문장이 끊겨도 같은 글이면 같은 주로 읽힌다).
  return String(text || "")
    .split("\n")
    .map((line) => {
      let word = "";
      return line.replace(token, (match, w, wDay, before, day, offset, whole) => {
        if (w) {
          word = w;
          return match;
        }
        const head = whole.slice(0, offset + before.length);
        if (!word || /(?:매|다다음|다음|이번|지난|저번|차|금)\s?주\s*$|\d\s*일\s*[(]?\s*$/.test(head)) return match;
        return `${before}${word} ${day}`;
      });
    })
    .join("\n");
};

export const mentionedDates = (text, now = new Date(), zone = undefined) => {
  const today = kstToday(now, zone);
  const anchored = anchorRelativeDates(inheritWeekWords(text), { now, zone, dayWords: true }).text;
  const found = [];
  for (const { re, parts } of MENTION_RES) {
    for (const m of anchored.matchAll(re)) {
      const t = resolveDate(parts(m), today);
      if (t == null || Math.abs(t - today) > MENTION_NEAR_DAYS * DAY_MS) continue;
      found.push({ t, at: m.index });
    }
  }
  const seen = new Set();
  return found
    .sort((a, b) => a.at - b.at)
    .map(({ t }) => t)
    .filter((t) => (seen.has(t) ? false : (seen.add(t), true)))
    .slice(0, 4);
};

/** "12월 17일(목)" */
export const koDateLabel = (t) => `${new Date(t).getUTCMonth() + 1}월 ${new Date(t).getUTCDate()}일(${koWeekday(t)})`;

const WEEK_PHRASE = `(?:${WEEK_WORDS.map(([re]) => re.source).join("|")})\\s*[월화수목금토일]요일`;
const DAY_PHRASE = Object.keys(DAY_WORDS).join("|");
const PHRASE_DATE = new RegExp(`(?<![가-힣])(${WEEK_PHRASE}|${DAY_PHRASE})\\((\\d{1,2})월 (\\d{1,2})일[^)]*\\)`, "g");

/**
 * 요청 속 상대 날짜 말과 그 날짜: [{ phrase: "다음 주 월요일", t }]. 모델이 셈하지 않고 쓰도록 턴 앞에 준다.
 * 2026-12-12 하루 평가 7번: 토요일에 "다음 주 월요일"을 받고 모델이 12월 21일로 셈했다(달력 줄의 '그다음 월요일'을 읽음).
 */
export const relativeDatePhrases = (text, now = new Date(), zone = undefined) => {
  const today = kstToday(now, zone);
  const anchored = anchorRelativeDates(inheritWeekWords(text), { now, zone, dayWords: true }).text;
  const out = [];
  const seen = new Set();
  for (const m of anchored.matchAll(PHRASE_DATE)) {
    const phrase = m[1].replace(/\s+/g, " ");
    // 오늘·내일·모레는 달력 줄에 이미 있다. 주+요일 말만 준다.
    if (!/요일$/.test(phrase) || seen.has(phrase)) continue;
    const t = resolveDate({ year: 0, month: Number(m[2]), day: Number(m[3]) }, today);
    if (t == null) continue;
    seen.add(phrase);
    out.push(dueAhead(text, { phrase, t }, today));
  }
  return out.slice(0, 4);
};

/** 턴 앞 한 줄. 상대 날짜 말이 없으면 "". */
export const relativeDatesNote = (text, now = new Date(), zone = undefined) => {
  const found = relativeDatePhrases(text, now, zone);
  if (!found.length) return "";
  return `요청 속 날짜 말은 이미 계산했습니다(오늘 기준): ${found
    .map(({ phrase, t }) => `"${phrase}" = ${koDateLabel(t)}`)
    .join(", ")}. 답과 초안에서 이 날짜를 그대로 쓰고 다시 셈하지 마세요.`;
};

const MISMATCH = new RegExp(
  `(?<![가-힣])(${WEEK_PHRASE})(\\s*\\(\\s*\\d{1,2}월\\s*\\d{1,2}일[^)]*\\))?(\\s*(?:인|이면|은)\\s*|\\s+)(\\d{1,2})월\\s*(\\d{1,2})일(\\s*\\(\\s*[일월화수목금토]\\s*\\))?`,
  "g"
);

/**
 * "다음 주 월요일인 12월 21일(월)"처럼 상대 날짜 말 바로 뒤에 붙여 쓴 날짜가 그 말과 다르면 그 날짜를 고친다.
 * 같은 날짜를 괄호와 뒤 날짜로 겹쳐 적은 꼴은 괄호를 빼 한 번만 남긴다.
 * 같은 날을 두 말로 적은 자리라 어느 쪽이 맞는지 코드가 안다(읽는 날 기준의 상대 말). 다른 날을 따로 적은 문장
 * ("다음 주 월요일까지, 12월 21일에는")은 붙여 쓴 꼴이 아니라 건드리지 않는다.
 * @returns {{ text: string, fixed: number }}
 */
export const fixRelativeDateMismatch = (text, now = new Date(), zone = undefined) => {
  const today = kstToday(now, zone);
  const monday = mondayOf(today);
  let fixed = 0;
  const out = String(text || "").replace(MISMATCH, (match, phrase, paren = "", joint, month, day, dayParen = "") => {
    const word = WEEK_WORDS.find(([re]) => new RegExp(`^(?:${re.source})`).test(phrase.trim()));
    const weekday = phrase.trim().slice(-3, -2);
    if (!word || WEEKDAY_INDEX[weekday] == null) return match;
    const t = monday + (word[1] * 7 + WEEKDAY_INDEX[weekday]) * DAY_MS;
    const want = new Date(t);
    const same = want.getUTCMonth() + 1 === Number(month) && want.getUTCDate() === Number(day);
    // 같은 날을 괄호와 뒤 날짜로 두 번 적었으면("월요일(12월 14일)인 12월 14일(월)") 괄호만 뺀다.
    if ((same && !paren) || Math.abs(resolveDate({ year: 0, month: Number(month), day: Number(day) }, today) - t) > FAR_MS) return match;
    fixed += 1;
    // 괄호로 붙은 날짜는 뒤에 고친 날짜가 오므로 뺀다.
    return `${phrase}${joint}${koDay(t)}${dayParen ? `(${koWeekday(t)})` : ""}`;
  });
  return { text: out, fixed };
};

/**
 * 오늘 쓰는 안내문의 발행일: 쓰는 날(오늘) 그대로.
 * 2026-12-12(토)에는 주말이면 다음 월요일로 정했으나, 시험(#728)에서 문서마다 만든 날과 다른 날(12월 14일(월))이
 * 찍혀 오류로 읽혔다. 언제 내보낼지는 선생님이 정하고, 주말 날짜 점검은 오늘을 짚지 않는다(outputCheck weekendNote).
 * 모델이 날짜를 셈하지 않도록 코드가 정해 넘긴다.
 * @returns {string} "2026년 12월 12일(토)"
 */
// 요청이 회의 날을 '오늘·어제'로 말한 경우("오늘 2학년 협의회 메모야"). 다른 상대 말은 회의 날이 아니라 안건의 날일 때가 많다.
const MEETING_DAY = /(?<![가-힣])(오늘|어제|그저께|그제)(?:\s*(?:있었던|한|열린|진행한|가진))?\s*(?:[^\s/,.]{1,12}\s*){0,2}?(?:회의|협의회?|모임|간담회|메모|회의록)/;
const MEETING_OFFSET = { 오늘: 0, 어제: -1, 그저께: -2, 그제: -2 };
/** 요청이 말한 회의 날("2026년 12월 12일(토)"). 말하지 않았으면 "". */
export const meetingDateLabel = (request, now = new Date(), zone = undefined) => {
  const m = String(request || "").match(MEETING_DAY);
  if (!m) return "";
  const t = kstToday(now, zone) + MEETING_OFFSET[m[1]] * DAY_MS;
  return `${new Date(t).getUTCFullYear()}년 ${koDateLabel(t)}`;
};

export const issueDateLabel = (now = new Date(), zone = undefined) => {
  const t = kstToday(now, zone);
  return `${new Date(t).getUTCFullYear()}년 ${koDateLabel(t)}`;
};
