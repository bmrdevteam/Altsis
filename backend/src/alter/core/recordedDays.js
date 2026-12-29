/**
 * 「4월 12일 알을 봄 · 4월 30일 번데기가 됨」처럼 날마다 있었던 일을 짧은 명사형으로 적은 기록의 날짜. No domain imports.
 * 12월에 이 기록으로 읽기 자료를 부탁하자 가까운 해인 다음 해(2027년 4월)로 적고 요일도 그해 것을 붙였다(2026-12-28 chain1 ch-16d).
 * 있었던 일이므로 지난 해다.
 */
import { opened } from "./noteActions.js";

const DAY_NOTE = /(?<!\d\p{L}? ?|\d[./] ?)(\d{1,2})(\p{L}\s?|[/.]\s?)(\d{1,2})(\p{L}|\.)?(?:\s?\([^)\n]{1,4}\))?(?=[\s:：-])\s*[:：-]?\s*([^\d\n·,;:|.][^\n·,;|.]*)/gu;
const MONTH = "월";
const DAY = "일";
/** 「4월 12일」이나 「4/12」 꼴인가(「3번 12명」은 아니다). */
const isDate = (unit, tail) => (/\p{L}/u.test(unit) ? unit.trim() === MONTH && tail === DAY : !/\p{L}/u.test(tail || ""));
const ENOUGH = 2;
const COMING = "예정";
const SPENT = "지출";
const PLAN = "계획";
const BUDGET = "예산";
/** 쓴 돈을 날짜마다 적은 장부인가(「지출: 3월 5일 지도 인쇄 18,000원, …」). 12월에 이 장부로 쓴 안내에 아직 오지 않은 2027년 3월을 적었다(2026-12-29 ch-24d, 저장된 여덟 판 모두). */
const isLedger = (text) => text.includes(SPENT) && ![COMING, PLAN, BUDGET].some((word) => text.includes(word));

/** @returns {Set<string>} 「달-날」. 그런 줄이 둘보다 적으면 빈 묶음 */
export const recordedDays = (message) => {
  const days = new Set();
  const ledger = isLedger(String(message || ""));
  for (const [, month, unit, day, tail, said] of String(message || "").matchAll(DAY_NOTE)) {
    const words = said.trim().replace(/[.!)]+$/, "").split(/\s+/);
    if (isDate(unit, tail) && words.length > 1 && !said.includes(COMING) && (opened(words.at(-1)) || (ledger && /^\d+$/.test(words.at(-1))))) days.add(`${Number(month)}-${Number(day)}`);
  }
  return days.size >= ENOUGH ? days : new Set();
};

/** 그 달·날이 오늘까지 가장 가까이 있었던 해. */
export const lastYearOf = ({ month, day }, today) => {
  const year = new Date(today).getUTCFullYear();
  return Date.UTC(year, month - 1, day) <= today ? year : year - 1;
};
