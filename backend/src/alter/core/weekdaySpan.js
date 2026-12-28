/**
 * 「3월 8일부터 4월 16일까지 매주 월·수·금」의 날짜를 코드로 편다. No domain imports.
 * 진도표의 날짜는 맞았지만 까닭을 「모두 22일인데 이틀을 빼면 16일」로 적었다(18일, 2026-12-28 teacher 23차 tx-pacing).
 */
import { koDateLabel, koWeekday, mentionedDates } from "./koDates.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const FROM = "부터";
const TO = "까지";
const WEEKLY = "매주";
const DAY_TAIL = "요일";
const MAX_DAYS = 60;

/** 「매주」 뒤에 이어 적은 요일 글자들. */
const weekdaysAfter = (text) => {
  const said = text.slice(text.indexOf(WEEKLY) + WEEKLY.length).trim().split(DAY_TAIL).join("").split(/\s/)[0] || "";
  const marks = said.split(/[·,/~]/);
  return marks.every((one) => one.length === 1) ? new Set(marks) : new Set();
};

export const weekdaySpanNote = (message, now = new Date(), zone = undefined) => {
  const text = String(message || "");
  const [from, to] = [text.indexOf(FROM), text.indexOf(TO)];
  if (from < 0 || to < from || !text.includes(WEEKLY)) return "";
  const start = mentionedDates(text.slice(0, from), now, zone).at(-1);
  const end = mentionedDates(text.slice(from, to), now, zone).at(-1);
  const days = weekdaysAfter(text);
  if (!start || !end || end < start || !days.size) return "";
  const all = [];
  for (let t = start; t <= end && all.length <= MAX_DAYS; t += DAY_MS) if (days.has(koWeekday(t))) all.push(t);
  if (all.length < 2 || all.length > MAX_DAYS) return "";
  const other = mentionedDates(text.slice(to), now, zone).filter((t) => all.includes(t));
  const left = other.length ? ` 이번 말에 따로 적힌 날은 ${other.map(koDateLabel).join(", ")}입니다. 이 날들이 못 하는 날이면 ${all.length - other.length}번 남습니다.` : "";
  return `말한 기간의 해당 요일은 모두 ${all.length}번입니다(코드로 셈): ${all.map(koDateLabel).join(", ")}.${left} 횟수와 날짜는 이 값으로 쓰세요.`;
};
