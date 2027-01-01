/** 받은 응답을 지우는 날. 내는 사람이 동의할 때 본 날이라, 낼 때 정해 응답에 적고 나중에 늘리지 않는다. */
import { addDays, dayKey, startOfDayUtc } from "../../utils/schoolTime.js";

const two = (value) => String(value).padStart(2, "0");

/** 달을 더한다. 그 달에 없는 날이면 그 달의 마지막 날(1월 31일 + 1달 = 2월 28일) */
export const addMonths = (key, months) => {
  const [year, month, day] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  const [nextYear, nextMonth] = [Math.floor(index / 12), (index % 12) + 1];
  const last = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate();
  return `${nextYear}-${two(nextMonth)}-${two(Math.min(day, last))}`;
};

/**
 * 마감한 날부터 keepMonths달 뒤의 날까지 두고 지운다. 마감이 없으면 낸 날부터 센다.
 * @param {{ ends: Array<Date|null|undefined>, keepMonths: number, now: Date, zone: string }} input ends는 링크 기한과 활동 마감
 * @returns {{ day: string, at: Date }} day는 남아 있는 마지막 날, at은 지우는 시각
 */
export const eraseDay = ({ ends, keepMonths, now, zone }) => {
  const closing = ends.filter(Boolean).map((end) => new Date(new Date(end).getTime() - 1));
  const from = closing.length ? new Date(Math.min(...closing)) : now;
  const day = addMonths(dayKey(from < now ? now : from, zone), keepMonths);
  return { day, at: startOfDayUtc(addDays(day, 1), zone) };
};
