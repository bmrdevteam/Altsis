/**
 * 하루 모형에서 시간 계산(겹침, 빈 시간, 바쁜 날)을 코드가 한다.
 *
 * 2026-12-12 하루 정리 영역 점검: get_my_day는 일정을 날짜별 글줄로만 줘서, 저가 모델은 두 일정이 겹치는지,
 * 수업 사이에 몇 분이 비는지, 한 주에 어느 날이 무리한지 셈하지 못했다. "빈 시간에 채점 6건"처럼 바로 쓸 조언은
 * 이 셈이 있어야 나온다. 시각 셈은 모델에게 맡기지 않고 여기서 사실로 만든다.
 * 이 파일은 node 기본 기능만 쓴다(일정 항목은 get_my_day 투영 모양: { kind, title, start, end, allDay }).
 */

import { particle } from "../../core/particle.js";
import { addDays, dayLabel, daysBetween, eventSpan } from "./dayAgenda.js";

const HHMM = /\s(\d{2}):(\d{2})$/;
/** 정규 교시 행 이름(시간표 양식). afterSchool.js와 같은 기준. */
const REGULAR_PERIOD = /^\d{1,2}(?:\s*[\/·,~-]\s*\d{1,2})?\s*교시$/;
/** 교시 사이에 있어도 비는 시간으로 치지 않는 행(먹고, 모이고, 치우는 시간). */
const NOT_FREE_ROW = /점심|식사|조회|종례|청소|조례|급식/;
export const MIN_FREE_MINUTES = 30;

const minutesOf = (stamp) => {
  const m = String(stamp || "").match(HHMM);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const clock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const hhmmMinutes = (text) => {
  const m = String(text || "").match(/^(\d{1,2}):(\d{2})$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * 그날 시각으로 자리를 차지하는 일정: [{ item, from, to }](분). 종일 일정은 뺀다.
 * 여러 날에 걸친 시각 일정(수련회 09:00~다음 날 15:00)은 첫날 시작부터, 끝날 끝까지, 가운데 날은 하루 내내 차지한다.
 */
export const timedOn = (items = [], day) =>
  (items || [])
    .filter((item) => !item?.allDay)
    .map((item) => {
      const span = eventSpan(item);
      if (!span || span.from > day || span.to < day) return null;
      const from = span.from === day ? minutesOf(item.start) : 0;
      let to = span.to === day ? minutesOf(item.end) : 24 * 60;
      if (from == null) return null;
      if (to == null || to <= from) to = span.to === day && span.from === day ? from + 1 : 24 * 60;
      return { item, from, to };
    })
    .filter(Boolean)
    .sort((a, b) => a.from - b.from || a.to - b.to);

const slot = (row) => `${clock(row.from)}~${clock(row.to)} ${row.item.title || "제목 없음"}`;

/**
 * 기간 안에서 시간이 겹치는 일정 쌍. 같은 제목·같은 시작은 같은 일정이라 빼고(이미 dedupe됨), 날마다 앞에서부터 짝짓는다.
 * @returns {Array<{ date: string, at: string, line: string, titles: string[] }>}
 */
export const findClashes = (items = [], from, to) => {
  const out = [];
  const total = daysBetween(from, to);
  if (total == null || total < 0) return out;
  for (let i = 0; i <= total; i += 1) {
    const day = addDays(from, i);
    const rows = timedOn(items, day);
    for (let a = 0; a < rows.length; a += 1) {
      for (let b = a + 1; b < rows.length; b += 1) {
        if (rows[b].from >= rows[a].to) break;
        if (rows[a].item.title === rows[b].item.title && rows[a].from === rows[b].from) continue;
        const first = slot(rows[a]);
        out.push({
          date: day,
          at: `${day} ${clock(rows[a].from)}`, // 늦어도 이 시각 전에 정리(앞 일정 시작)
          line: `${dayLabel(day)} ${first}${particle(first, "과/와")} ${slot(rows[b])} 시간이 겹침`,
          titles: [rows[a].item.title, rows[b].item.title],
        });
      }
    }
  }
  return out;
};

/**
 * 시간표 양식 행([{ label, start, end }], afterSchool.formTimeRows)에서 정규 일과의 처음·끝과 쉬지 못하는 칸.
 * 정규 교시 행이 없으면 null(모르는 일과를 짐작하지 않는다).
 */
export const workdayFromRows = (rows = []) => {
  const periods = (rows || []).filter((row) => REGULAR_PERIOD.test(String(row?.label || "").trim()));
  const starts = periods.map((row) => hhmmMinutes(row.start)).filter((v) => v != null);
  const ends = periods.map((row) => hhmmMinutes(row.end)).filter((v) => v != null);
  if (!starts.length || !ends.length) return null;
  const start = Math.min(...starts);
  const end = Math.max(...ends);
  const blocked = (rows || [])
    .filter((row) => NOT_FREE_ROW.test(String(row?.label || "")))
    .map((row) => ({ from: hhmmMinutes(row.start), to: hhmmMinutes(row.end), label: row.label }))
    .filter((row) => row.from != null && row.to != null && row.to > row.from && row.to > start && row.from < end);
  return { start, end, blocked, source: "시간표 양식" };
};

/**
 * 그날 비는 시간(분 단위 블록). 일과(workday)를 알면 그 안에서, 모르면 그날 첫 일정과 마지막 일정 사이에서만 찾는다.
 * 오늘이면 지금 이후만 센다. 종일 학교 일정(시험 등)이 있는 날도 내 일정 사이의 빈 시간은 내되, 배열에 schoolDay(그 행사 이름)를
 * 달아 「시험 감독처럼 일정에 없는 일은 빼지 못했다」고 밝히게 한다. 예전엔 그날 빈 시간을 아예 내지 않아, 빈 시간을 물으면
 * 모델이 「오전 시험 감독」 같은 일을 지어 권했다(2026-12-17 하루 정리 측정 db-free-time, 기말고사 마지막 날).
 * @returns {Array<{ from: string, to: string, minutes: number }> & { schoolDay?: string }}
 */
export const freeBlocks = (items = [], day, { workday = null, nowMinutes = null, min = MIN_FREE_MINUTES } = {}) => {
  const allDaySchool = (items || []).find((item) => {
    if (!item?.allDay || item?.kind !== "school") return false;
    const span = eventSpan(item);
    return span && span.from <= day && span.to >= day;
  });
  const out = [];
  if (allDaySchool) out.schoolDay = String(allDaySchool.title || "학교 행사");
  const rows = timedOn(items, day);
  let start;
  let end;
  if (workday) {
    start = workday.start;
    end = workday.end;
  } else {
    if (rows.length < 2) return out;
    start = rows[0].from;
    end = Math.max(...rows.map((row) => row.to));
  }
  if (nowMinutes != null) start = Math.max(start, nowMinutes);
  const busy = [...rows.map(({ from, to }) => ({ from, to })), ...((workday && workday.blocked) || [])].sort(
    (a, b) => a.from - b.from
  );
  let cursor = start;
  for (const row of busy) {
    if (row.to <= cursor) continue;
    if (row.from >= end) break;
    if (row.from - cursor >= min) out.push({ from: clock(cursor), to: clock(row.from), minutes: row.from - cursor });
    cursor = Math.max(cursor, row.to);
  }
  if (end - cursor >= min) out.push({ from: clock(cursor), to: clock(end), minutes: end - cursor });
  return out;
};

/** "11:25~12:10(45분)" 꼴. */
export const freeLine = (blocks = []) => blocks.map((b) => `${b.from}~${b.to}(${b.minutes}분)`).join(", ");
/**
 * 빈 칸에 넣은 일 한 줄. 빈 시간을 앞에 두는 이 꼴 하나만 쓴다(하루 정리 dayLinks·조언 dayPlan).
 * 마감 줄 뒤에 「→ 빈 시간 …에」를 붙이던 꼴은 문장이 「에」에서 끊겼다(#1906).
 */
export const inFreeBlock = (block, line) => `빈 시간 ${freeLine([block])}에 ${line}`;

/**
 * 시각이 정해지지 않은 일을 늦어도 할 때(due) 차례로, due 전에 시작하는 빈 칸에 하나씩 넣는다.
 * 하루 정리(dayLinks)와 조언(dayPlan)이 같은 배치를 쓴다. 따로 셈하면 정리는 마감 확인을 첫 빈 칸에,
 * 조언은 겹침 조정을 첫 빈 칸에 넣어 같은 날 같은 일을 다른 시각에 권했다(daybrief r12 db-block-time).
 * @param {Array<{ due: string, fixed?: boolean }>} items due는 "YYYY-MM-DD HH:MM"
 * @param {Array<{ from: string }>} blocks 빈 칸(이른 것부터)
 * @param {string} [day] 빈 칸의 날. 없으면 due의 날로 본다.
 * @returns {Array<object|null>} items와 같은 차례의 빈 칸(못 넣었으면 null)
 */
export const placeInFree = (items = [], blocks = [], day = "") => {
  const free = [...(blocks || [])];
  const out = items.map(() => null);
  const order = items.map((item, i) => ({ item, i })).sort((a, b) => (a.item.due < b.item.due ? -1 : a.item.due > b.item.due ? 1 : a.i - b.i));
  for (const { item, i } of order) {
    if (item.fixed) continue;
    const at = free.findIndex((b) => `${day || String(item.due).slice(0, 10)} ${b.from}` < item.due);
    if (at >= 0) [out[i]] = free.splice(at, 1);
  }
  return out;
};

/**
 * 날마다 수업 수와 그 밖의 일정 수. 한 주를 볼 때 가장 바쁜 날을 고른다(두 날이 같으면 앞날).
 * @param {Array<{ date: string, label: string, entries: string[] }>} days agendaByDay 결과
 * @param {object[]} items 투영 일정
 */
export const dayLoads = (days = [], items = []) =>
  (days || []).map((day) => {
    const on = (items || []).filter((item) => {
      const span = eventSpan(item);
      return span && span.from <= day.date && span.to >= day.date;
    });
    const classes = on.filter((item) => item.kind === "class").length;
    return { date: day.date, label: day.label, classes, others: on.length - classes, total: on.length };
  });

export const busiestDay = (loads = []) => {
  const ranked = (loads || []).filter((l) => l.total > 0).sort((a, b) => b.total - a.total || (a.date < b.date ? -1 : 1));
  const top = ranked[0];
  // 일정 있는 날이 하루뿐이어도 그날이 가장 바쁜 날이다. 같은 수로 겨루면 고르지 않는다.
  if (!top || (ranked[1] && top.total === ranked[1].total)) return null;
  return { ...top, line: `가장 바쁜 날은 ${top.label}: 수업 ${top.classes}개, 다른 일정 ${top.others}건` };
};
