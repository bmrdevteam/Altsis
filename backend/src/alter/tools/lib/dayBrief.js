/**
 * 하루·며칠 정리 답의 본문(머리와 「- 」 줄)을 코드가 짓는다.
 *
 * 전에는 일정(schedule)·챙길 것(checklist)·다가오는 일(ahead)을 칸으로만 주고, 어떤 차례로 어떻게 늘어놓을지는
 * 도구 요약의 글 지시에 맡겼다. 저가 모델은 머리를 번호 목록 항목에 섞었고(「1. 일정 2. 09:50… 3. 챙길 것
 * 4. 선생님이 할 일 없음」, 2026-12-17 daybrief2 r6), 리마인더·다음 수업 있는 날·바쁜 날 자리도 글 지시가 하나씩 늘었다.
 * 이제 본문 꼴은 여기 한 곳에서 정하고, 모델은 본문을 옮기며 앞뒤 한 줄만 쓴다.
 */

const ITEM_SEP = " · ";

/** "12월 24일(목): A · B" 꼴 날 줄 → 날 이름과 항목. */
const splitDay = (line) => {
  const at = line.indexOf(": ");
  if (at < 0) return { label: "", items: [line] };
  const rest = line.slice(at + 2);
  return { label: line.slice(0, at), items: rest === "일정 없음" ? [rest] : rest.split(ITEM_SEP) };
};

const section = (title, lines) => (lines.length ? [`**${title}**`, ...lines.map((line) => `- ${line}`)].join("\n") : "");

/** 이미 챙길 것 줄에 든 내용(리마인더 제목 등)은 다시 적지 않는다. */
const fresh = (lines, seen) => lines.filter((line) => line && !seen.some((have) => have.includes(line) || line.includes(have)));

/**
 * @param {{
 *   schedule?: string, days?: number, checklist?: string[], reminders?: string[], inbox?: string[],
 *   ahead?: string[], classPrep?: string[], prepFirst?: boolean, nextSchoolDay?: string, busiest?: string,
 * }} parts
 * @returns {string} 머리(**…**)와 「- 」 줄로 된 본문. 빈 부분은 머리째 뺀다.
 */
export const dayBrief = ({
  schedule = "",
  days = 1,
  checklist = [],
  reminders = [],
  inbox = [],
  ahead = [],
  classPrep = [],
  prepFirst = false,
  nextSchoolDay = "",
  busiest = "",
} = {}) => {
  const dayLines = String(schedule || "").split("\n").filter(Boolean);
  const one = days === 1 && dayLines.length === 1 ? splitDay(dayLines[0]) : null;
  const scheduleLines = [
    ...(one ? one.items : dayLines),
    ...(nextSchoolDay ? [`다음 수업 있는 날 ${nextSchoolDay}`] : []),
    ...(busiest ? [busiest] : []),
  ];
  const care = [...checklist];
  care.push(...fresh(reminders, care).map((line) => `리마인더: ${line}`), ...fresh(inbox, care));
  return [
    prepFirst ? section("다가오는 수업", classPrep) : "",
    section(one?.label ? `${one.label} 일정` : "일정", scheduleLines),
    section("챙길 것", care),
    section("다가오는 일", ahead),
  ]
    .filter(Boolean)
    .join("\n\n");
};

/**
 * 이번 턴에 지은 본문과 끝 줄(먼저 할 한 가지, dayPlan firstLine)을 남긴다.
 * 모델이 옮기다 칸을 빼거나 끝 줄을 다르게 쓰면 후처리가 맞춘다(agent/dayBriefFill.js).
 */
export const keepBrief = (turnFacts, brief, plan = null, later = null) => {
  if (turnFacts && brief) turnFacts.dayBrief = brief;
  if (turnFacts && brief && plan?.firstLine) turnFacts.dayClosing = plan.firstLine.text;
  // 챙길 것도 기간 안 할 일도 없으면 「없다」는 줄과 기간 뒤 일 이름(later)을 남긴다. 끝 문장이 그 일을 먼저 권하면 후처리가 뺀다(#1943).
  else if (turnFacts && brief && plan?.noneLine && later) Object.assign(turnFacts, { dayClosing: plan.noneLine, dayLater: later.filter(Boolean) });
  return brief;
};
