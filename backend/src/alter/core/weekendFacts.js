/**
 * 주말 날짜 사실(계획 6단계). 예전에는 답을 다 쓴 뒤 후처리 단계(weekend-note)가 답 끝에 한 줄을 덧붙였다.
 * 이제 날짜를 정하는 곳(쓰기 카드 계획 tools/writeConfirm, 문서 초안 write_document)이 이 사실을 카드와 도구 결과에 싣는다.
 * 사용자는 카드에서 보고, 답을 쓰는 모델은 처음부터 안다(덧붙인 줄과 모델의 말이 겹치지 않는다).
 * 사용자가 주말을 직접 말했거나 요청이 가리킨 오늘(이나 지난날)이면 짚지 않는다(2026-12-11 5차 측정, #728).
 */
import { kstToday, mentionedDates, weekendDates } from "./koDates.js";

const WEEKEND_WORDS = /주말|토요일|일요일|토욜|일욜/;

/**
 * 글이나 저장할 회차에 주말 날짜가 있으면 한 줄, 없으면 "".
 * days는 쓰기 도구가 저장할 값으로 센 주말 회차다. 주면 글을 훑지 않는다
 * (2026-12-12 측정: "매주 월요일, 1월 31일(일)까지" 카드의 반복 끝 날짜를 주말 일정으로 짚었다).
 * @param {{ message?: string, texts?: string[], days?: Array<{ t: number, label: string }>, now?: Date }} input
 */
export const weekendNote = ({ message = "", texts = [], days, now = new Date(), zone = undefined } = {}) => {
  if ([message, ...texts].some((text) => WEEKEND_WORDS.test(String(text || "")))) return "";
  const seen = new Set([kstToday(now, zone), ...mentionedDates(message, now, zone).filter((t) => t <= kstToday(now, zone))]);
  const found = Array.isArray(days) ? days : texts.flatMap((text) => weekendDates(text, now, zone));
  const labels = [];
  for (const { t, label } of found) {
    if (seen.has(t)) continue;
    seen.add(t);
    labels.push(label);
  }
  if (!labels.length) return "";
  return `주말에 잡힌 날짜가 있어요: ${labels.slice(0, 4).join(", ")}. 의도한 날짜인지 확인해 주세요.`;
};

/** 쓰기 카드 계획(propose 결과)에 주말 사실을 싣는다. 카드 요약과 표 아래 문단에 같이 적는다. */
export const withWeekendFact = (plan, { message = "", now, zone } = {}) => {
  if (!plan || plan.error || plan.read || plan.redo || typeof plan.summary !== "string") return plan;
  const note = weekendNote({
    message,
    texts: [plan.summary],
    ...(Array.isArray(plan.weekendDays) ? { days: plan.weekendDays } : {}),
    ...(now ? { now: new Date(now) } : {}),
    zone,
  });
  if (!note) return plan;
  const card = plan.card ? { card: { ...plan.card, note: `${plan.card.note || ""} ${note}`.trim() } } : {};
  return { ...plan, summary: `${plan.summary} ${note}`, ...card };
};
