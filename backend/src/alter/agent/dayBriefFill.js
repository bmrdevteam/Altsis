/**
 * 하루 정리 답이 본문(get_my_day brief)을 옮기다 칸을 통째로 빼면 그 칸을 제자리에 넣는다.
 *
 * 본문은 코드가 짓지만(tools/lib/dayBrief.js) 옮기는 것은 모델이다. 2026-12-17 daybrief2 r9 db2-thursday에서
 * 모델이 「일정」·「다가오는 일」은 옮기고 가운데 「챙길 것」을 빼더니, 끝 줄에서만 그 칸의 일을 권했다.
 * 글 지시를 더 붙이는 대신, 답이 본문을 옮긴 경우(본문 첫 칸 머리가 답에 있을 때)에만 빠진 칸을 코드가 채운다.
 * 묻는 말에 맞춰 몇 줄만 고른 답(빈 시간·마감만 물은 경우)은 첫 칸 머리가 없으니 건드리지 않는다.
 */
import { withWeekLead } from "./weekLead.js";

/** "**챙길 것**\n- A\n- B" → { title, block, items } */
const parseSections = (brief) =>
  String(brief || "")
    .split("\n\n")
    .map((block) => {
      const [head = "", ...rest] = block.split("\n");
      return { title: head.replace(/^\*\*|\*\*$/g, ""), block, items: rest.map((line) => line.replace(/^- /, "")) };
    })
    .filter((s) => s.title && s.items.length);

const squash = (text) => String(text || "").replace(/[\s*#:]/g, "");

/** 답에서 이 칸 머리가 있는 줄의 위치(줄 머리만 보고, 꾸밈·콜론은 무시). 없으면 -1. */
const headAt = (lines, title) => lines.findIndex((line) => squash(line) === squash(title));

/** 이 칸 머리 다음, 「- 」 줄이 끝나는 자리(빈 줄 제외). */
const blockEnd = (lines, at) => {
  let end = at + 1;
  while (end < lines.length && (/^\s*([-•]|\d+\.)\s/.test(lines[end]) || !lines[end].trim())) end += 1;
  while (end > at + 1 && !lines[end - 1].trim()) end -= 1;
  return end;
};

/**
 * @param {string} text 모델 답
 * @param {string} brief 이번 턴의 본문
 * @returns {string} 빠진 칸을 넣은 답(고칠 것이 없으면 그대로)
 */
export const fillDayBrief = (text, brief) => {
  const sections = parseSections(brief);
  const answer = String(text || "");
  if (sections.length < 2) return answer;
  let lines = answer.split("\n");
  if (headAt(lines, sections[0].title) < 0) return answer;
  sections.forEach((section, i) => {
    if (headAt(lines, section.title) >= 0) return;
    // 머리 없이 다른 칸 아래로 옮겼으면(줄이 이미 답에 있으면) 넣지 않는다.
    if (section.items.some((item) => answer.includes(item))) return;
    const prev = sections
      .slice(0, i)
      .map((s) => headAt(lines, s.title))
      .filter((at) => at >= 0)
      .pop();
    if (prev === undefined) return;
    const end = blockEnd(lines, prev);
    lines = [...lines.slice(0, end), "", ...section.block.split("\n"), ...lines.slice(end)];
  });
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
};

const squashAll = (text) => String(text || "").replace(/\s/g, "");

/**
 * 조언 답에 먼저 할 한 가지(get_my_day firstLine)가 없으면 차례 목록 바로 앞에 넣는다(목록이 없으면 끝에).
 * 그 줄은 코드가 짓고 모델은 옮기기만 한다(tools/lib/dayPlan.js firstLine). 이미 옮겼으면 그대로 둔다.
 * 옮기고도 끝에 같은 일을 또 권하면(daybrief r14 db-first-step·db-overwhelmed: 「…부터 챙겨 보세요」) 그 끝 줄을 뺀다.
 * 같은 일인지는 낱말이 아니라 코드가 지은 그 일의 이름(name)이 끝 줄에 들었는지로 본다.
 */
export const withFirstLine = (text, line, name = "") => {
  const answer = String(text || "");
  if (!line) return answer;
  let lines = answer.split("\n");
  const isItem = (row) => /^\s*(\d+\.|[-•])\s/.test(row);
  let at = lines.findIndex((row) => squashAll(row) && squashAll(line).includes(squashAll(row)));
  if (!squashAll(answer).includes(squashAll(line))) {
    const list = lines.findIndex(isItem);
    if (list < 0) return `${answer.trimEnd()}\n\n${line}`;
    const before = lines.slice(0, list);
    while (before.length && !before[before.length - 1].trim()) before.pop();
    lines = [...before, ...(before.length ? [""] : []), line, ...lines.slice(list)];
    at = before.length + (before.length ? 1 : 0);
  }
  // 차례 목록 뒤에서 첫 줄과 같은 말머리(「먼저」)로 그 일을 다시 권한 줄은 자리와 상관없이 뺀다(db44 db2-priority: 끝과 가운데에 되풀이).
  // 말머리와 이름 사이에 시각을 끼워도 같은 줄이다(db45: 「먼저 **08:20 과학실 시약 점검**부터 하세요.」).
  const lead = name && line.includes(name) ? squashAll(line.slice(0, line.indexOf(name))) : "";
  const list = lead && at >= 0 ? lines.findIndex((row, i) => i > at && isItem(row)) : -1;
  if (list >= 0) {
    const plain = (row) => squashAll(row).replace(/\*/g, "");
    lines = lines.filter((row, i) => i <= list || isItem(row) || !(plain(row).startsWith(lead) && plain(row).includes(squashAll(name))));
    lines = lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd().split("\n");
  }
  let last = lines.length - 1;
  while (last > 0 && !lines[last].trim()) last -= 1;
  const tail = lines[last] || "";
  if (name && at >= 0 && last > at && !isItem(tail) && tail.includes(name) && !squashAll(line).includes(squashAll(tail))) {
    lines = lines.slice(0, last);
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  }
  return lines.join("\n");
};

/**
 * 본문을 옮긴 정리 답의 끝 줄(먼저 할 한 가지)을 코드가 지은 줄(dayPlan firstLine)로 맞춘다.
 * 정리 답은 머리(**…**)와 「- 」 줄 뒤에 모델이 권하는 한 줄을 붙이는데, 그 줄이 조언 답과 다른 일을 먼저 권하고
 * (정리는 겹침, 조언은 08:20 리마인더, daybrief2 r10) 「오후 1:10」처럼 본문과 다른 시각 표기를 썼다.
 * 본문을 옮기지 않은 짧은 답(첫 칸 머리 없음)은 건드리지 않는다. 끝 줄이 머리·항목이 아니면 바꾸고, 없으면 붙인다.
 */
export const withBriefClosing = (text, brief, line, later = null) => {
  const answer = String(text || "");
  const sections = parseSections(brief);
  if (!line || !sections.length || squashAll(answer).includes(squashAll(line))) return answer;
  const lines = answer.split("\n");
  if (headAt(lines, sections[0].title) < 0) return answer;
  let last = lines.length - 1;
  while (last > 0 && !lines[last].trim()) last -= 1;
  const tail = lines[last] || "";
  // 먼저 할 일이 없는 기간(later = 기간 뒤 일 이름): 끝 줄에서 그 일을 말한 문장만 빼고 그 자리에 「없다」는 줄을 넣는다.
  // 같은 줄의 다른 문장(빈 시간 등)은 남긴다(#1943: 「빈 시간은 …입니다. 먼저 12월 26일(토)에 마감되는 「…」를 챙기세요.」).
  if (Array.isArray(later)) {
    const sentences = tail.split(/(?<=[.!?])\s+/);
    const kept = sentences.filter((sentence) => !later.some((name) => sentence.includes(name)));
    // 뺀 문장이 없으면 그대로 둔다. 붙이면 모델이 이미 한 「챙길 일이 없다」를 되풀이하거나, 기간 안 학교 일정을 권한 말과 어긋난다(db42·day42).
    if (kept.length === sentences.length) return answer;
    const head = [...lines.slice(0, last), ...(kept.length ? [kept.join(" ")] : [])];
    return `${head.join("\n").replace(/\s+$/, "")}\n\n${line}`;
  }
  // 머리·항목이거나 되묻는 줄(?)이면 남기고 뒤에 붙인다. 그 밖의 끝 줄은 모델이 쓴 권하는 줄이라 바꾼다.
  const keep = /^\s*(\d+\.|[-•])\s/.test(tail) || /^\s*\*\*.*\*\*\s*$/.test(tail) || tail.includes("?");
  if (keep) return `${lines.slice(0, last + 1).join("\n")}\n\n${line}`;
  return [...lines.slice(0, last), line].join("\n");
};

/**
 * get_my_day 답의 꼴을 코드가 마지막으로 맞추는 단계 하나: 한 주 정리 첫 줄의 기간(#901, agent/weekLead.js)과
 * 하루 정리 본문의 빠진 칸과 끝 줄, 조언 답의 먼저 할 한 가지. 모두 도구가 turnFacts에 남긴 것으로만 고치고 모델을 다시 부르지 않는다.
 */
export const DAY_ANSWER_STEP = {
  name: "day-answer",
  needsModel: false,
  applies: (state, env) =>
    Boolean(env.mode === "chat" && (env.turnFacts?.weekLead || env.turnFacts?.dayBrief || env.turnFacts?.dayAdvice) && state.result.text),
  run: (state, env) => {
    const { weekLead, dayBrief, dayAdvice, dayClosing, dayLater } = env.turnFacts;
    const { result } = state;
    if (weekLead) result.text = withWeekLead(result.text, weekLead);
    // 카드가 붙은 답은 본문 정리·조언이 아니다.
    if (result.draft || result.ask || result.confirmation) return state;
    if (dayBrief) result.text = withBriefClosing(fillDayBrief(result.text, dayBrief), dayBrief, dayClosing, dayLater);
    if (dayAdvice) result.text = withFirstLine(result.text, dayAdvice.firstLine, dayAdvice.name);
    return state;
  },
};
