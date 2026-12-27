/**
 * 주말 날짜 사실(계획 6단계). 예전에는 답을 다 쓴 뒤 후처리 단계(weekend-note)가 답 끝에 한 줄을 덧붙였다.
 * 이제 날짜를 정하는 곳(쓰기 카드 계획 tools/writeConfirm, 문서 초안 write_document)이 이 사실을 카드와 도구 결과에 싣는다.
 * 사용자는 카드에서 보고, 답을 쓰는 모델은 처음부터 안다(덧붙인 줄과 모델의 말이 겹치지 않는다).
 * 사용자가 주말을 직접 말했거나 요청이 가리킨 오늘(이나 지난날)이면 짚지 않는다(2026-12-11 5차 측정, #728).
 */
import { WITH_DAY, kstToday, koDateLabel, mentionedDates, resolveDate, weekendDates } from "./koDates.js";

const WEEKEND_WORDS = /주말|토요일|일요일|토욜|일욜/;

const LONG_SPAN = 7 * 24 * 60 * 60 * 1000;
/** 한 주가 넘는 기간(「1월 9일(토) ~ 2월 28일(일)」)의 처음과 끝. 방학이 토요일에 시작하는 것은 되물을 일이 아니다(2026-12-27 teacher19·22 tc-doc-merge). */
const spanEnds = (text, now, zone) =>
  String(text || "").split("\n").flatMap((line) => {
    const sides = line.split("~");
    return sides.slice(1).flatMap((side, i) => {
      // 물결표에 붙은 날짜만 본다(「16:00 ~ 16:30, 매주 월, 1월 31일까지」는 기간이 아니다).
      const [from, to] = [mentionedDates(sides[i].slice(-24), now, zone).at(-1), mentionedDates(side.slice(0, 20), now, zone)[0]];
      return from !== undefined && to - from >= LONG_SPAN ? [from, to] : [];
    });
  });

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
  if (!Array.isArray(days)) [message, ...texts].flatMap((text) => spanEnds(text, now, zone)).forEach((t) => seen.add(t));
  const labels = [];
  for (const { t, label } of found) {
    if (seen.has(t)) continue;
    seen.add(t);
    labels.push(label);
  }
  if (!labels.length) return "";
  return `주말에 잡힌 날짜가 있어요: ${labels.slice(0, 4).join(", ")}. 의도한 날짜인지 확인해 주세요.`;
};

const DUE_MARK = "까지";
const PAST_DUE_NEAR = 60 * 24 * 60 * 60 * 1000;

/**
 * 새로 쓴 글에 이미 지난 기한(「12월 26일(토)까지」)이 있으면 한 줄, 없으면 "".
 * 두 달 넘게 지난 것은 지난 일을 적은 글로 본다(2026-12-26 스킬 6차 sk-doc-notice: 어제까지 신청하라는 안내문을 말없이 냄).
 */
export const pastDueNote = ({ texts = [], now = new Date(), zone = undefined } = {}) => {
  const today = kstToday(now, zone);
  const labels = new Set();
  for (const text of texts.map((one) => String(one || ""))) {
    for (const { re, parts } of WITH_DAY) {
      for (const m of text.matchAll(re)) {
        const t = resolveDate(parts(m), today);
        const after = text.slice(m.index + m[0].length, m.index + m[0].length + 14).replace(/[*\s]|\d{1,2}:\d{2}/g, "");
        if (t != null && t < today && t >= today - PAST_DUE_NEAR && after.startsWith(DUE_MARK)) labels.add(koDateLabel(t));
      }
    }
  }
  return labels.size ? `이미 지난 기한이 있어요: ${[...labels].slice(0, 4).join(", ")}. 맞는 날짜인지 확인해 주세요.` : "";
};

const PLAN = "계획";
const PLAN_NEAR = 62 * 24 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const LEAD_UNITS = Object.freeze([["주 전", 7], ["일 전", 1]]);
/** 일정 줄의 때: 표의 첫 칸이나, 목록 줄에서 쌍점 앞. */
const whenOf = (line) => {
  const row = line.trim();
  if (row.startsWith("|")) return row.split("|")[1] || "";
  return row.match(/^(?:[-*]|\d+[.)])\s+([^:]{1,40}):/)?.[1] || "";
};
/** 거꾸로 센 날수. 「2~3주 전」은 늦은 쪽(2)으로 본다. 그날도 지났을 때만 할 수 없는 일이다. */
const leadDays = (when) => {
  const minus = when.match(/\bD\s?-\s?(\d{1,3})(?!\d)/i);
  if (minus) return Number(minus[1]);
  for (const [unit, days] of LEAD_UNITS) {
    const lead = when.includes(unit) && when.split(unit)[0].match(/(\d{1,2})(?:\s*[~\-]\s*(\d{1,2}))?\s*$/);
    if (lead) return Math.min(Number(lead[1]), Number(lead[2] ?? lead[1])) * days;
  }
  return 0;
};
/** 「N주 전」·「D-21」 가운데 오늘보다 앞서는 것. 행사 날짜는 글에 적힌 가장 먼 앞날로 본다: 그날부터 세어도 지났으면 할 수 없는 일이다. */
const pastLeads = (content, today, now, zone) => {
  const lines = content.split("\n");
  const event = Math.max(...lines.flatMap((line) => mentionedDates(line, now, zone)).filter((t) => t > today), 0);
  if (!event) return [];
  const found = lines.flatMap((line) => {
    const when = whenOf(line).replace(/[*_]/g, "").trim();
    const t = event - leadDays(when) * DAY;
    return t < today ? [`${when}(${koDateLabel(t)})`] : [];
  });
  return [...new Set(found)];
};

/**
 * 앞날을 준비하는 계획표에 이미 지난 날짜로 잡은 일(「12/5(토) 계획 수립」). 표의 첫 칸만 보고, 다가올 날짜가 함께 있을 때만 계획표로 본다.
 * 12월 27일에 1월 14일 행사의 준비를 12월 5일부터 잡아 놓고 「조정하세요」라고만 했다(2026-12-27 teacher 측정 tc-doc-keep-values).
 * 「약 4주 전」처럼 행사에서 거꾸로 센 때도 본다. 행사가 17일 남았는데 「4주 전 계획 수립」이 남았다(2026-12-27 teacher21, 앞 회차 여럿).
 */
export const pastPlanDays = ({ title = "", content = "", now = new Date(), zone = undefined } = {}) => {
  if (!String(title).includes(PLAN)) return [];
  const today = kstToday(now, zone);
  const days = String(content).split("\n").filter((line) => line.trim().startsWith("|")).flatMap((line) => {
    const cell = line.trim().split("|")[1] || "";
    return WITH_DAY.flatMap(({ re, parts }) => [...cell.matchAll(re)].slice(0, 1).map((m) => resolveDate(parts(m), today))).slice(0, 1);
  });
  const leads = pastLeads(String(content), today, now, zone);
  if (leads.length) return leads;
  return days.some((t) => t > today) ? [...new Set(days.filter((t) => t != null && t < today && t >= today - PLAN_NEAR))].map(koDateLabel) : [];
};

/** 새로 쓴 문서의 날짜에서 짚을 것(주말, 지난 기한). */
export const dateNotes = (input) => [weekendNote(input), pastDueNote(input)].filter(Boolean).join(" ");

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
