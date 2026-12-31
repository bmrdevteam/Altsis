/**
 * 일정을 날짜별로 풀어 적는다. 날짜와 차례는 코드가 정하고 모델은 옮기기만 한다.
 *
 * 2026-12-11 하루 평가: 기말고사(12/16~18 종일)가 주간 표에서 수요일·금요일에만 적히고 목요일이 빠졌다.
 * 일정 목록에는 시작·끝만 있어, 저가 모델이 가운데 날을 스스로 채우지 못했다. 여러 날 일정은 날마다 다시 적는다.
 */

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const KIND_TAG = { class: "수업", school: "학교" };

const keyToUtc = (key) => {
  const m = String(key || "").match(KEY_RE);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

const utcToKey = (t) => new Date(t).toISOString().slice(0, 10);

/** "2026-12-16 09:00"이나 "2026-12-16" → "2026-12-16". 읽지 못하면 null. */
export const dayKey = (stamp) => {
  const m = String(stamp || "").match(KEY_RE);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

export const addDays = (key, n) => {
  const t = keyToUtc(key);
  return t == null ? null : utcToKey(t + n * DAY_MS);
};

/** 두 날짜 사이 날 수(같은 날이면 0). */
export const daysBetween = (from, to) => {
  const a = keyToUtc(from);
  const b = keyToUtc(to);
  return a == null || b == null ? null : Math.round((b - a) / DAY_MS);
};

/** "2026-12-16" → "12월 16일(수)". */
export const dayLabel = (key) => {
  const t = keyToUtc(key);
  if (t == null) return "";
  const d = new Date(t);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${WEEK[d.getUTCDay()]})`;
};

const timeOf = (stamp) => {
  const m = String(stamp || "").match(/\s(\d{2}:\d{2})$/);
  return m ? m[1] : "";
};

/**
 * 일정이 걸친 첫날과 마지막 날. 종일 일정은 끝 날짜를 포함한다(캘린더 화면이 그렇게 저장한다).
 * 시각 일정이 다음 날 0시에 끝나면 그 전날까지로 본다.
 */
export const eventSpan = (item) => {
  const from = dayKey(item?.start);
  if (!from) return null;
  let to = dayKey(item?.end) || from;
  if (!item?.allDay && timeOf(item?.end) === "00:00" && to > from) to = addDays(to, -1);
  if (to < from) to = from;
  return { from, to };
};

/** 그날 이 일정을 적는 한 마디: "11:25~12:10 2학년 과학(수업)", "종일 2학기 기말고사(학교, 3일 중 2일째)". */
const entryOn = (item, day, span) => {
  const total = daysBetween(span.from, span.to) + 1;
  const nth = daysBetween(span.from, day) + 1;
  let when = "종일";
  if (!item?.allDay) {
    const start = timeOf(item?.start);
    const end = timeOf(item?.end);
    if (total === 1) when = end && end !== start ? `${start}~${end}` : start;
    else if (nth === 1) when = `${start}부터`;
    else if (nth === total) when = end ? `${end}까지` : "종일";
  }
  const notes = [KIND_TAG[item?.kind], total > 1 ? `${total}일 중 ${nth}일째` : ""].filter(Boolean);
  return `${when} ${item?.title || "제목 없음"}${notes.length ? `(${notes.join(", ")})` : ""}`.trim();
};

const sortKey = (item, day, span) => {
  if (item?.allDay || (span.from < day && span.to > day)) return "00:00";
  if (span.from < day) return "00:01";
  return timeOf(item?.start) || "00:00";
};

/**
 * 기간의 날마다 그날 걸린 일정. 일정이 없는 날도 넣는다(빈 날을 모델이 지우거나 지어내지 않게).
 * @param {Array<{title?:string,start?:string,end?:string,allDay?:boolean,kind?:string}>} items get_my_calendar 투영 항목
 * @returns {Array<{ date: string, label: string, entries: string[] }>}
 */
export const agendaByDay = (items = [], from, to) => {
  const total = daysBetween(from, to);
  if (total == null || total < 0) return [];
  const spans = (items || []).map((item) => ({ item, span: eventSpan(item) })).filter((row) => row.span);
  const days = [];
  for (let i = 0; i <= total; i += 1) {
    const date = addDays(from, i);
    const entries = spans
      .filter(({ span }) => span.from <= date && span.to >= date)
      .map(({ item, span }) => ({ key: sortKey(item, date, span), text: entryOn(item, date, span) }))
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((row) => row.text);
    days.push({ date, label: dayLabel(date), entries });
  }
  return days;
};

/** 날짜별 줄: "12월 16일(수): 종일 2학기 기말고사(학교, 3일 중 1일째) · 11:25~12:10 2학년 과학(수업)". */
export const byDayLines = (days = []) =>
  days.map((day) => `${day.label}: ${day.entries.length ? day.entries.join(" · ") : "일정 없음"}`).join("\n");

const LESSONS_SHOWN = 30;
const meets = (lesson, span) => (event) => {
  const on = eventSpan(event);
  if (!on || on.from > span.from || on.to < span.from) return false;
  return Boolean(event.allDay) || on.to > on.from || (timeOf(event.start) < timeOf(lesson.end) && timeOf(lesson.start) < timeOf(event.end));
};
/**
 * 학교 일정과 같은 때에 놓인 수업을 가려 센다. 날짜별 줄에 기말고사를 나란히 적어 주어도 「실제로 하는 수업」에 시험 날 수업을 그대로 더했다
 * (2026-12-31 vs-v05, 두 판 모두). 어느 일정이 수업을 쉬게 하는지는 이름을 읽는 모델이 정하고, 세는 일은 코드가 한다.
 */
export const lessonsLine = (items = []) => {
  const events = items.filter((item) => item.kind === "school");
  const lessons = items.filter((item) => item.kind === "class").map((item) => ({ item, span: eventSpan(item) })).filter((row) => row.span);
  const rows = lessons.map(({ item, span }) => ({ item, span, over: events.filter(meets(item, span)).map((event) => event.title) }));
  const held = rows.filter((row) => row.over.length);
  if (!held.length) return "";
  const shown = held.slice(0, LESSONS_SHOWN).map(({ item, span, over }) => `${dayLabel(span.from)} ${timeOf(item.start)} ${item.title}(${over.join(", ")})`);
  return `수업 ${rows.length}건 가운데 학교 일정과 겹치지 않는 수업 ${rows.length - held.length}건, 겹치는 수업 ${held.length}건: ${shown.join(" · ")}`;
};

/** 여러 날에 걸친 일정이 있는가. */
export const hasMultiDay = (items = []) =>
  (items || []).some((item) => {
    const span = eventSpan(item);
    return !!span && span.to > span.from;
  });

/** "12월 16일(수)~18일(금)" 또는 "12월 16일(수) 09:00". 다가오는 일을 한 줄로 적을 때 쓴다. */
export const spanLabel = (item) => {
  const span = eventSpan(item);
  if (!span) return "";
  if (span.to > span.from) {
    const a = dayLabel(span.from);
    const b = dayLabel(span.to);
    const sameMonth = span.from.slice(0, 7) === span.to.slice(0, 7);
    return `${a}~${sameMonth ? b.replace(/^\d+월 /, "") : b}`;
  }
  const time = item?.allDay ? "" : timeOf(item?.start);
  return `${dayLabel(span.from)}${time ? ` ${time}` : ""}`;
};

/**
 * 한 주를 물었으면 답 첫 줄에 어느 기간으로 봤는지 적게 하는 지시(#901 재시험: 기간은 맞았지만
 * 첫 줄이 「이번 주 일정입니다.」뿐이라 어느 주인지 알 수 없었다). 일요일 바꿈(shifted)은 따로 알린다.
 */
const WEEK_WORD_RE = /이번\s?주|다음\s?주|금주|차주/g;

export const weekLeadNote = ({ message, days, shifted, period, turnFacts }) => {
  // 두 주를 물은 말은 어느 조회가 어느 주인지 말만으로 짝지을 수 없다. 뒤에 본 다음 주의 기간이 「이번 주」 뒤에 붙었다(102묶음 S5a).
  const words = (days >= 5 && String(message || "").match(WEEK_WORD_RE)) || [];
  const seen = turnFacts?.weekLead;
  const word = words.length === 1 && (!seen || seen.period === period) ? words[0] : "";
  if (word && turnFacts) turnFacts.weekLead = { word, period }; // 모델이 지시를 빼먹으면 후처리가 넣는다(agent/weekLead.js).
  if (!word || shifted) return "";
  return `답 첫 줄은 「${word.replace(/(이번|다음)\s?주/, "$1 주")}(${period}) 일정입니다」처럼 이 기간을 넣어 시작하세요. `;
};
