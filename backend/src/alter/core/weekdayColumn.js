/**
 * 요일 칸과 날짜 칸이 따로 있는 표에서 달력과 다른 요일. No domain imports.
 *
 * 「1/4(일)」처럼 붙은 요일은 코드가 고치는데(koDates), 「| 일 | 1/4 |」는 아무도 보지 않아 한 주가 하루씩 밀린
 * 계획표가 그대로 나갔다(2026-12-27 office 30차 of-week-plan-real: 내년 1월을 올해 달력으로 셌다).
 */
import { koWeekday, kstToday, resolveDate } from "./koDates.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK = "일월화수목금토";
const CELL = /^(?:(\d{4})\D{1,3})?(\d{1,2})(?:\/|\.\s?|\D\s)(\d{1,2})\D?(?:\s*\([^)\d]*\))?$/;
const dayOf = (cell) => (cell && WEEK.includes(cell[0]) && (cell.length === 1 || cell.slice(1) === "요일") ? cell[0] : "");

/** 한 줄에서 요일 칸 하나와 날짜 칸 하나를 찾는다. 둘 중 하나라도 없거나 여럿이면 null. */
const pairOf = (line, today) => {
  const cells = line.split("|").map((cell) => cell.replace(/\*/g, "").trim());
  const days = cells.map(dayOf).filter(Boolean);
  const dates = cells.map((cell) => CELL.exec(cell)).filter(Boolean);
  if (days.length !== 1 || dates.length !== 1) return null;
  const [text, year, month, day] = dates[0];
  const t = resolveDate({ year: Number(year) || 0, month: Number(month), day: Number(day) }, today);
  return t == null ? null : { text, t, day: days[0] };
};

/** 달력과 다른 줄마다 한 마디. 날짜가 하루에서 이레씩 이어지는 표만 본다(「3/4」 같은 몇 가운데 몇이 아니다). */
export const wrongWeekdayColumn = (content, now = new Date(), zone = undefined) => {
  const today = kstToday(now, zone);
  const wrong = [];
  let rows = [];
  const close = () => {
    const steps = rows.slice(1).map((row, i) => (row.t - rows[i].t) / DAY_MS);
    if (steps.length && steps.every((step) => step >= 1 && step <= 7)) {
      wrong.push(...rows.filter((row) => koWeekday(row.t) !== row.day).map((row) => `표의 ${row.text}: ${row.day}요일로 적혔는데 ${new Date(row.t).getUTCFullYear()}년 달력으로 ${koWeekday(row.t)}요일`));
    }
    rows = [];
  };
  for (const line of String(content || "").split("\n")) {
    const row = line.trim().startsWith("|") ? pairOf(line, today) : null;
    if (row) rows.push(row);
    else if (!line.trim().startsWith("|")) close();
  }
  close();
  return wrong;
};
