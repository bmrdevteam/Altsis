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

const LESSON = "차시";
const SPARE = 3; // 쉬는 날을 빼고 뒤로 밀 자리
/** 「월·금」처럼 요일만 둘 넘게 이어 적은 낱말. */
const weekdayPair = (text) => {
  const week = new Set(Array.from({ length: 7 }, (_, at) => koWeekday(at * DAY_MS)));
  const found = text.split(/\s+/).map((word) => word.split(DAY_TAIL).join("").split("·")).find((marks) => marks.length > 1 && marks.every((one) => week.has(one)));
  return new Set(found || []);
};
/** 끝날 없이 「3월 29일부터 월·금, 7차시」라고 말한 수업의 날짜. 열여섯 판 가운데 하나가 4월 9일(금)을 건너뛰고 4월 26일에 끝냈다(2026-12-29 ch-15a). */
const lessonDaysNote = (text, now, zone) => {
  const count = Number(/(?<!\d)\d{1,2}$/.exec(text.split(LESSON)[0])?.[0]);
  const start = mentionedDates(text.slice(0, text.indexOf(FROM)), now, zone).at(-1);
  const days = weekdayPair(text);
  if (!text.includes(LESSON) || !count || count > MAX_DAYS / 2 || !start || !days.size) return "";
  const all = [];
  for (let t = start; all.length < count + SPARE; t += DAY_MS) if (days.has(koWeekday(t))) all.push(t);
  return `${koDateLabel(start)}부터 ${[...days].join("·")} 날짜는 차례로 ${all.map(koDateLabel).join(", ")}입니다(코드로 셈). 쉬는 날만 빼고 앞에서부터 하나도 건너뛰지 말고 ${count}번을 쓰세요.`;
};

export const weekdaySpanNote = (message, now = new Date(), zone = undefined) => {
  const text = String(message || "");
  const [from, to] = [text.indexOf(FROM), text.indexOf(TO)];
  if (from >= 0 && to < 0) return lessonDaysNote(text, now, zone);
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
