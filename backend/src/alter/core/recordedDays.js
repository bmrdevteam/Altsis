/**
 * 「4월 12일 알을 봄 · 4월 30일 번데기가 됨」처럼 날마다 있었던 일을 짧은 명사형으로 적은 기록의 날짜. No domain imports.
 * 12월에 이 기록으로 읽기 자료를 부탁하자 가까운 해인 다음 해(2027년 4월)로 적고 요일도 그해 것을 붙였다(2026-12-28 chain1 ch-16d).
 * 있었던 일이므로 지난 해다.
 */
import { opened } from "./noteActions.js";

const DAY_NOTE = /(?<!\d[./]? ?|년 ?)(\d{1,2})(?:월\s?|[/.]\s?)(\d{1,2})(?:일|\.)?(?:\s?\([^)\n]{1,4}\))?(?=[\s:：-])\s*[:：-]?\s*([^\d\n·,;:|.][^\n·,;|.]*)/g;
const ENOUGH = 2;
const COMING = "예정";

/** @returns {Set<string>} 「달-날」. 그런 줄이 둘보다 적으면 빈 묶음 */
export const recordedDays = (message) => {
  const days = new Set();
  for (const [, month, day, said] of String(message || "").matchAll(DAY_NOTE)) {
    const words = said.trim().replace(/[.!)]+$/, "").split(/\s+/);
    if (words.length > 1 && !said.includes(COMING) && opened(words.at(-1))) days.add(`${Number(month)}-${Number(day)}`);
  }
  return days.size >= ENOUGH ? days : new Set();
};

/** 그 달·날이 오늘까지 가장 가까이 있었던 해. */
export const lastYearOf = ({ month, day }, today) => {
  const year = new Date(today).getUTCFullYear();
  return Date.UTC(year, month - 1, day) <= today ? year : year - 1;
};
