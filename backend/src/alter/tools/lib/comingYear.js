/**
 * 사용자가 「내년 6월」이라고 한 일정에 모델이 이미 지난 올해 날짜를 적었으면 다음 해로 옮긴다.
 * 여섯 일정을 한 카드에 넣으며 넷을 2026년으로 적고, 답에서 「연도가 섞여 있으니 확인하라」고만 했다. 고쳐 달라고 한 뒤에도 한 줄은 끝까지 남았다
 * (2026-12-29 rg-calendar-six).
 */
import { dayKey, zoneOf } from "../../core/time.js";

const NEXT_YEAR = "내년";

const inYear = (date, year) => {
  const moved = `${year}${date.slice(4)}`;
  const at = new Date(`${moved}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(moved) ? moved : "";
};

/** 해를 바로잡은 입력. 바꿀 것이 없으면 받은 그대로(같은 객체). */
export const inComingYear = (data, ctx = {}, now = new Date()) => {
  const today = dayKey(now, zoneOf(ctx));
  if (!data?.date || data.date >= today) return data;
  const year = Number(today.slice(0, 4));
  const said = `${ctx.userHeard || ""}\n${ctx.userMessage ?? ctx.message ?? ""}`;
  const coming = said.includes(NEXT_YEAR) || said.includes(String(year + 1));
  // 올해를 숫자로도 말했으면 어느 해인지 모른다.
  if (!coming || said.includes(String(year))) return data;
  if (Number(data.date.slice(0, 4)) !== year) return data;
  const date = inYear(data.date, year + 1);
  if (!date) return data;
  const shift = (one) => (one && Number(one.slice(0, 4)) === year ? inYear(one, year + 1) || one : one);
  return {
    ...data,
    date,
    ...(data.endDate ? { endDate: shift(data.endDate) } : {}),
    ...(data.repeat?.until ? { repeat: { ...data.repeat, until: shift(data.repeat.until) } } : {}),
  };
};

/** 옮겼다는 사실. 지난 일을 적으려던 것일 수 있어 답에서 알린다. */
export const comingYearNote = (before, after) =>
  before === after ? "" : `「내년」 일정이라 카드에 넣은 날짜는 ${after.date}입니다(지난 날짜 ${before.date} 대신). 카드의 해는 이미 맞으니 틀렸다고 하지 마세요.`;
