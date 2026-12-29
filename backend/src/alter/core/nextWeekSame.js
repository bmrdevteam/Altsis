/**
 * 「비 오면 그다음 주 같은 요일로 미룬다」의 날짜. 문서에 「그다음 주 같은 요일(금요일)」이라고만 적어 읽는 사람이 날짜를 세어야 했다
 * (2026-12-29 ch-09c 네 판 중 둘). 날짜가 하나뿐인 문서에서만 셈한다. No domain imports.
 */
import { koWeekday } from "./koDates.js";

const SAME_DAY = "다음주같은요일";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FULL_DATE = /(\d{4})\s?[^\d\s]\s?(\d{1,2})\s?[^\d\s]\s?(\d{1,2})(?!\d)/g;
const dayOf = (m) => Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
const label = (t) => {
  const day = new Date(t);
  return `${day.getUTCFullYear()}년 ${day.getUTCMonth() + 1}월 ${day.getUTCDate()}일(${koWeekday(t)})`;
};

export const nextWeekSameNote = (message, prior) => {
  if (!String(message || "").replace(/\s+/g, "").includes(SAME_DAY)) return "";
  const days = [...new Set([...`${prior || ""}\n${message}`.matchAll(FULL_DATE)].map(dayOf))].filter(Number.isFinite);
  if (days.length !== 1) return "";
  return `셈한 날짜: 행사일 ${label(days[0])}, 그다음 주 같은 요일 ${label(days[0] + WEEK_MS)}. 문서와 답에 이 날짜를 적으세요. 「그다음 주 같은 요일」이라고만 적으면 읽는 사람이 날짜를 세어야 합니다. 앞 문서에 미룰지 따로 정한다는 문장이 있으면 이 규칙과 겹치니 하나로 합치세요.`;
};
