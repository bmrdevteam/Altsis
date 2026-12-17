/**
 * 조언 질문(무엇부터·빈 시간·밀렸어·○○ 전에 끝낼 것)의 답 꼴: 코드가 고른 2~3개 차례.
 *
 * 2026-12-17 daybrief r2 가린 채점: 조언 질문에도 일정·챙길 것·다가오는 일을 20~30줄 늘어놓았고(db-overwhelmed 불통과),
 * 먼저 할 것은 늘 겹침 조정이었다(08:20 리마인더·09:05 첫 수업보다 앞에). 빈 시간도 한 칸에만 일을 넣었다.
 * 고르는 일과 차례를 모델에게 맡기지 않는다:
 *  1. 할 일마다 "늦어도 언제까지"(due)를 정한다. 리마인더는 그 시각, 겹침은 앞 일정 시작, 마감은 마감 시각,
 *     시험 기간 수업 확인은 그 수업 시작, 할 일 목록은 기간 끝. 시각이 지난 리마인더는 지금.
 *  2. due가 가장 이른 것부터 PLAN_LIMIT개를 고른다(지난 due는 뺀다. 지난 리마인더만 남김).
 *  3. 하루를 볼 때는 시각이 정해지지 않은 일(겹침 조정·마감 전 확인·할 일)을 due 전에 시작하는 빈 시간에 하나씩 넣는다.
 *  4. 고른 것을 하는 시각 차례로 늘어놓는다.
 *  「빈 시간에 뭘」(freeOnly)은 빈 칸에 넣을 일을 묻는다. 시각이 정해진 일(리마인더·수업 전 확인)은 빈 시간의 일이 아니라
 *  고르지 않고 alsoDue로 돌린다(r8 db-free-time: 첫 줄이 빈 시간 전의 08:20 리마인더였다).
 */

import { dayLabel, eventSpan } from "./dayAgenda.js";
import { inFreeBlock, placeInFree } from "./dayModel.js";
import { closingLines, whenLabel } from "./daySources.js";
import { isExamEvent } from "./dayLinks.js";
import { clip } from "./compact.js";

export const PLAN_LIMIT = 3;
const REST_LIMIT = 3;

const dayOf = (stamp = "") => String(stamp || "").slice(0, 10);

/**
 * 시험 기간(여러 날 학교 일정)에 잡힌 내 수업 가운데 아직 안 한 첫 수업. 시험이 여럿이면 다가오는 것마다 하나.
 * dayLinks.examClasses는 첫 시험만 봐서, 시험 주간이 둘이면 뒤의 것을 놓쳤다(r2 db-overwhelmed).
 */
const examChecks = (events = [], nowStamp = "") =>
  events
    .filter(isExamEvent)
    .map((exam) => {
      const span = eventSpan(exam);
      if (!span) return null;
      const first = events
        .filter((item) => item?.kind === "class" && !item.allDay && String(item.start || "") >= nowStamp)
        .find((item) => {
          const at = eventSpan(item);
          return at && at.from >= span.from && at.from <= span.to;
        });
      if (!first) return null;
      return {
        due: first.start,
        fixed: true,
        name: `「${first.title}」 시험 시간표 확인`,
        short: `${whenLabel(first.start, dayOf(nowStamp))} 「${first.title}」 시험 시간표 확인`,
        line: `${whenLabel(first.start, dayOf(nowStamp))} 「${first.title}」 전에: 「${exam.title}」 기간이라 시험 시간표대로 수업하는지 확인`,
      };
    })
    .filter(Boolean);

/**
 * @param {{
 *   nowStamp: string, today: string, to: string,
 *   events?: object[], clashes?: Array<{ at?: string, line: string }>,
 *   reminders?: Array<{ title: string, at: string, overdue: boolean }>,
 *   closing?: object[], todos?: string[],
 *   blocks?: Array<{ from: string, to: string, minutes: number }>,
 * }} input
 * @returns {{ steps: string[], more: number, rest: string[], ahead: string }} rest: 고르지 못한 것 가운데 due가 이른 3개, ahead: 아직 시작하지 않은 첫 시험 기간(「시험 전에」 질문의 기준)
 */
export const dayPlan = ({ nowStamp, today, from = today, to, events = [], clashes = [], reminders = [], closing = [], todos = [], blocks = [], freeOnly = false }) => {
  const end = `${to} 23:59`;
  const candidates = [
    ...reminders.map((r) => ({
      due: r.overdue ? nowStamp : r.at,
      fixed: !r.overdue,
      overdue: r.overdue,
      name: r.title,
      line: r.overdue ? `리마인더(시각 지남): ${r.title}` : `${whenLabel(r.at, today)} 리마인더: ${r.title}`,
    })),
    ...clashes.map((c) => {
      const by = `겹친 일정 정리(늦어도 ${c.at ? whenLabel(c.at, today) : dayLabel(to)} 전)`;
      return { due: c.at || end, name: "겹친 일정 정리", short: by, line: `${by}: ${c.line}` };
    }),
    ...closing.map((row) => {
      const due = `${row.closeDay} ${row.closeTime}`;
      return { due, name: `「${row.title}」 마감 전 확인`, short: `「${row.title}」 ${whenLabel(due, today)} 마감 전 확인`, line: `마감 전 확인: ${closingLines([row], today)[0]}` };
    }),
    ...examChecks(events, nowStamp),
    ...todos.map((line) => ({ due: end, name: clip(String(line).replace(/^\d+\.\s*/, ""), 40), line: String(line).replace(/^\d+\.\s*/, "") })),
  ].filter((c) => c.due && (c.due >= nowStamp || c.overdue));
  const sorted = [...candidates].sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0));
  const loose = sorted.filter((c) => !c.fixed && !c.overdue);
  const chosen = (freeOnly && blocks.length && loose.length ? loose : sorted).slice(0, PLAN_LIMIT);
  // 빈 시간에 넣기(하루만, get_my_day days 1): 시각이 정해지지 않은 일을 due 전에 시작하는 빈 칸에 하나씩(dayModel.placeInFree).
  const slots = placeInFree(chosen, blocks || [], to);
  const placed = chosen.map((c, i) => (slots[i] ? { ...c, at: `${to} ${slots[i].from}`, slot: slots[i], line: inFreeBlock(slots[i], c.line) } : { ...c, at: c.due }));
  placed.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  // 「기말고사 전에」는 지금 치르는 시험이 아니라 다가오는 시험 앞이다(r3 db-exam-before: 진행 중인 12/16~18을 기준으로 답해 12/21 시험 주간을 놓침).
  const next = events.filter(isExamEvent).map((exam) => ({ exam, span: eventSpan(exam) })).find(({ span }) => span && span.from > today);
  const ahead = next ? `${dayLabel(next.span.from)}${next.span.to > next.span.from ? `~${dayLabel(next.span.to)}` : ""} ${next.exam.title}` : "";
  // 고르지 못한 것은 수만 주면 모델이 그 자리를 다른 줄(다가오는 시험)로 채웠다(r4 db-first-step: 「2가지 더」라 하고 17:00 마감을 빼고 시험 주간만 적음).
  // 다음 것들의 이름을 due 차례로 준다.
  // 줄 전체를 90자로 자르면 「…, 마감…」처럼 말 중간에서 끊긴 채 답에 옮겨졌다(daybrief r16 db-overwhelmed). 이름·시각만 짧게 준다.
  const rest = sorted.filter((c) => !chosen.includes(c)).slice(0, REST_LIMIT).map((c) => c.short || clip(c.line, 90));
  // 먼저 할 한 가지는 물은 기간 안의 일이다. 기간 안에 할 일이 없으면 기간 뒤의 일을 「먼저」로 권하지 않는다
  // (daybrief2 r11 db2-thursday: 12월 24일 하루를 물었는데 「12월 28일(월) 09:50에 시각이 걸린 일이라 가장 먼저 다가옵니다」).
  // 그 줄이 없으면 정리 답 끝에 모델이 기간 밖 일을 「먼저」로 스스로 권했다(#1943). 없다는 것도 코드가 한 줄로 말한다.
  const lead = placed[0] && (placed[0].overdue || placed[0].at <= end) ? placed[0] : null;
  const period = from === to ? dayLabel(to) : `${dayLabel(from)}~${dayLabel(to)}`;
  const first = lead ? { firstLine: firstLine(lead, today) } : { noneLine: `${period}에는 먼저 챙길 일이 따로 없습니다.` };
  return { steps: placed.map((c, i) => `${i + 1}. ${c.line}`), ...first, more: Math.max(0, candidates.length - chosen.length), rest, ahead };
};

/**
 * 먼저 할 한 가지와 그 까닭. 고른 까닭(due·정해진 시각·빈 칸)을 코드가 정하니 그 문장도 코드가 짓는다.
 * 모델에게 「먼저 하라고 권하는 한 줄(왜인지 한 마디)」을 맡기면 「…부터 확인해 보세요」처럼 까닭이 빠지거나
 * 그 줄을 아예 빼먹었다(daybrief r10·r12 db-first-step). 붙이는 것은 agent/dayBriefFill.js DAY_ANSWER_STEP.
 */
const firstLine = (step, today) => {
  const allDay = String(step.due).endsWith("23:59");
  const by = allDay ? `${dayLabel(dayOf(step.due))} 안에` : `늦어도 ${whenLabel(step.due, today)}까지`;
  const why = step.overdue
    ? "리마인더 시각이 이미 지났습니다"
    : step.fixed
      ? `${whenLabel(step.due, today)}에 시각이 걸린 일이라 가장 먼저 다가옵니다`
      : step.slot
        ? `${by} 끝내야 해서 그 전 첫 빈 시간(${step.slot.from}~${step.slot.to})에 하면 됩니다`
        : `${by} 끝낼 일 가운데 가장 앞입니다`;
  return { text: `먼저 ${step.name}부터 하세요. ${why}.`, name: step.name };
};

/** 조언 답의 먼저 할 한 가지를 이번 턴 사실로 남긴다(답에 없으면 DAY_ANSWER_STEP이 붙임). */
export const keepAdvice = (turnFacts, plan, answer) => {
  if (turnFacts && plan?.firstLine) turnFacts.dayAdvice = { firstLine: plan.firstLine.text, name: plan.firstLine.name };
  return answer;
};

/**
 * 조언 질문의 도구 결과. 일정·다가오는 일·할 일 목록은 싣지 않는다(실으면 저가 모델이 그대로 옮겼다, r2 db-overwhelmed).
 * 머리 줄(수·첫 수업)과 꼭 말할 사실(시험 날짜), 빈 시간, 읽지 못한 원천은 남긴다.
 */
export const adviceAnswer = ({ lead = "", head, plan, freeTime = "", busiest = "", passed = "", notRead = [], mustSay = {} }) => ({
  summary: `${lead}${head}. 무엇부터·어떻게 할지 묻는 말이라 plan의 차례대로 ${plan.steps.length}가지를 시각·빈 시간 그대로 권하세요(plan 줄의 「」 이름과 시각을 바꾸지 말 것).${
    plan.firstLine ? " plan 바로 앞 한 줄은 firstLine을 그대로 쓰고, 먼저 할 것을 다른 말로 다시 권하지 마세요." : ""
  } 일정 전체·다가오는 일을 늘어놓지 마세요.${
    plan.more ? ` 그 밖에 챙길 것 ${plan.more}가지는 alsoDue의 이름·시각만 한 줄로(다른 줄로 채우지 말 것).` : ""
  }${plan.ahead ? ` 시험 전에 할 일을 물으면 다가오는 시험(nextExam) 앞을 기준으로 말하세요.` : ""} 할 일·결재·리마인더·마감은 이 결과에 이미 들어 있으니 다시 읽지 마세요. 선생님이 힘들다·밀렸다고 했으면 첫 줄에 짧게 공감하고, 끝에 같은 말을 되풀이하지 마세요.`,
  display: head,
  plan: plan.steps,
  firstStep: plan.steps[0].replace(/^\d+\.\s*/, ""),
  ...(plan.firstLine ? { firstLine: plan.firstLine.text } : {}),
  ...(plan.more ? { moreCount: plan.more } : {}),
  ...(plan.rest?.length ? { alsoDue: plan.rest } : {}),
  ...(plan.ahead ? { nextExam: plan.ahead } : {}),
  ...(freeTime ? { freeTime } : {}),
  ...(busiest ? { busiest } : {}),
  ...(passed ? { passed } : {}),
  ...(notRead.length ? { notRead } : {}),
  ...mustSay,
});
