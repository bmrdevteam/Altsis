/**
 * 시작이 마감보다 늦은 기간을 말한 부탁. 저장할 수 없는 값이라 되물어야 하는데, 짧은 호출은 망설이다 에이전트로 넘기고
 * 에이전트는 두 날짜를 스스로 맞바꿔 카드를 냈다(#4107 재시험, 35.6 Alt). 그래서 코드가 알아보고 되묻는다.
 */
import { mentionedDates } from "../../core/koDates.js";
import { withoutQuoted } from "../../core/quotedName.js";
import { dateOnlyKey, dayKey, zoneOf } from "../../core/time.js";

const dayLabel = (key) => `${Number(key.slice(5, 7))}월 ${Number(key.slice(8))}일`;

/** 「시작 1월 10일, 마감 1월 5일」처럼 말한 두 날. 차례가 맞거나 날짜가 둘이 아니면 null. */
export const saidReversed = (message, ctx = {}) => {
  const text = withoutQuoted(message);
  const [from, to] = [text.indexOf("시작"), text.indexOf("마감")];
  if (from < 0 || to < 0) return null;
  const days = mentionedDates(text, ctx.now ? new Date(ctx.now) : new Date(), zoneOf(ctx));
  if (days.length !== 2) return null;
  const [start, end] = (from < to ? days : [...days].reverse()).map((day) => dateOnlyKey(new Date(day)));
  if (start <= end) return null;
  return { start, end, line: `마감(${dayLabel(end)})이 시작(${dayLabel(start)})보다 앞이라 그대로 바꿀 수 없습니다.` };
};

/** 이 값이 거꾸로 말한 두 날을 모델이 맞바꿔 적은 것이면 되물으라는 글, 아니면 "". */
export const swappedPeriod = (setting, value, ctx) => {
  const edges = { "activity.period": value, "activity.openAt": { openAt: value }, "activity.closeAt": { closeAt: value } }[setting.id];
  const said = edges && !ctx.turnFacts?.periodAsked ? saidReversed(ctx.userMessage ?? ctx.message, ctx) : null;
  const on = (date, day) => Boolean(date) && dayKey(new Date(date), zoneOf(ctx)) === day;
  return said && (on(edges.openAt, said.end) || on(edges.closeAt, said.start)) ? `${said.line} 날짜를 짐작해 맞바꾸지 말고 어느 날짜가 맞는지 물으세요.` : "";
};
