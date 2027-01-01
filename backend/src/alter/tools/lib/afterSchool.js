/**
 * "방과 후"처럼 때만 말하고 시각은 없는 일정. 종일로 넣지 않고 그날 학교 수업이 모두 끝난 뒤로 시각을 정하게 한다.
 * 2026-12-12 재측정: "다음 주 수요일 방과 후에 보충수업 넣어 줘"를 종일 일정 + 메모 "방과 후"로 만들었다.
 * 학교마다 끝나는 시각이 달라 모델이 짐작하지 않게, 코드가 이번 학기 개설 수업 전체에서 그 요일 가장 늦게 끝나는 수업을 찾는다.
 * 방과 후는 학생들 일과가 끝난 뒤라서 내 마지막 수업이 아니라 학교 전체의 마지막 수업이 기준이다
 * (2026-12-12 재측정: 내 수요일 마지막 수업 2교시 뒤인 10:50을 '방과 후'로 잡았다).
 * 개설 수업만 보면 시간표가 덜 채워진 학교에서 일과가 일찍 끝나는 것처럼 보이므로(햇살중 개설 7개 → 11:30),
 * 학기 시간표 양식의 교시 시각 칸도 함께 보고 더 늦은 쪽을 일과 끝으로 삼는다.
 */
import { Season, Syllabus } from "../../../models/index.js";
import { blockDay, blockPeriod } from "./timeBlock.js";
import { particle } from "../../core/particle.js";
import { say } from "../../core/say.js";

const AFTER_SCHOOL = /방과\s*후|수업\s*(?:다\s*)?끝나고|수업\s*끝난\s*(?:뒤|후)/;

/** 이번 말이 시각 없이 "방과 후"를 말했는가. 시각(3시, 15:30)이 같이 있으면 아니다. */
export const saysAfterSchool = (message = "") => {
  const text = String(message || "");
  return AFTER_SCHOOL.test(text) && !/\d{1,2}\s*시|\d{1,2}:\d{2}/.test(text);
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
export const weekdayOf = (date = "") => {
  const [y, m, d] = String(date).split("-").map(Number);
  return y && m && d ? WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] : "";
};

/** 그 자체가 방과 후·야간 활동인 수업. 학교 일과가 끝나는 시각을 잴 때 빼야 한다. */
const AFTER_HOURS_COURSE = /방과\s*후|야간|자율\s*학습|돌봄/;

/** 이번 학기 학교의 개설 수업 전체(시간 칸만). */
const loadSeasonCourses = async (ctx) => {
  const seasonId = ctx.seasonId || ctx.season?._id;
  if (!ctx.academyId || !seasonId) return [];
  const rows = await Syllabus(ctx.academyId).find({ season: seasonId }).select("classTitle time").limit(500).lean();
  return rows || [];
};

const REGULAR_PERIOD = /^\d{1,2}(?:\s*[\/·,~-]\s*\d{1,2})?\s*교시$/;
const AFTER_SCHOOL_ROW = /방과\s*후/;
const cellText = (cell) => String(cell?.data?.text ?? cell?.text ?? cell?.timeRangeDisplayText ?? "").replace(/\s+/g, " ").trim();
/** 시각 칸에 함께 적은 이름: 「7교시 15:20~16:05」의 「7교시」. 제품의 기본 시간표 양식은 옆 칸이 아니라 여기에 교시를 적는다. */
const ownLabel = (cell) => (cellText(cell) || String(cell?.timeRangeDisplayText || "")).replace(/\s*\d{1,2}:\d{2}.*$/s, "").trim();
const hhmm = (value) => {
  const text = String(value || "").trim();
  return /^\d{1,2}:\d{2}$/.test(text) ? text.padStart(5, "0") : "";
};

/**
 * 여러 줄을 합친 교시 이름(「1/2교시」가 두 줄)을 줄마다의 교시로 나눈다. 이름에 든 수가 합친 줄 수와 같을 때만 나누고, 아니면 이름 그대로다.
 * 나누지 않으면 그 교시들이 교시표에서 통째로 빠졌다(174묶음: 빈 교시를 물으니 5교시부터만 답함).
 */
const spanLabels = (label, span) => {
  const numbers = REGULAR_PERIOD.test(label) ? label.match(/\d+/g) : [];
  return Array.from({ length: span }, (_, at) => (span > 1 && numbers.length === span ? `${numbers[at]}교시` : label));
};

/**
 * 학기 시간표 양식에서 하루의 모양을 읽는다. 양식은 행마다 시각 칸과 그 옆 '구분' 칸(예: "8교시", "방과후 1교시", "저녁식사")으로 되어 있다.
 * 2026-12-12 재측정: 기숙형 양식은 종례·청소(21:20)까지 적혀 있어 가장 늦은 시각을 일과 끝으로 보면 21:30을 권했다.
 * 그래서 숫자 교시 행만 정규 수업으로 치고, '방과후' 행이 있으면 그 시작을 학교가 정한 방과 후 시작으로 쓴다.
 * @returns {{ afterStart: string, afterLabel: string, regularEnd: string, regularLabel: string } | null}
 */
export const formTimeRows = (formData = []) => {
  const rows = [];
  const tables = [];
  const collect = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 8) return;
    if (Array.isArray(node)) return node.forEach((item) => collect(item, depth + 1));
    if (Array.isArray(node.data?.table)) tables.push(node.data.table);
    else if (Array.isArray(node.table)) tables.push(node.table);
    else for (const value of Object.values(node)) if (value && typeof value === "object") collect(value, depth + 1);
  };
  collect(formData, 0);
  for (const table of tables) {
    let carry = [];
    for (const row of table) {
      if (!Array.isArray(row)) continue;
      const at = row.findIndex((cell) => hhmm(cell?.timeRangeEnd));
      if (at < 0) continue;
      const start = hhmm(row[at].timeRangeStart);
      const end = hhmm(row[at].timeRangeEnd);
      let label = "";
      if (carry.length) {
        label = carry.shift();
      } else {
        const cell = row.slice(at + 1).find((c) => cellText(c));
        [label, ...carry] = spanLabels(cellText(cell) || ownLabel(row[at]), Number(cell?.rowSpan) || 1);
      }
      rows.push({ label: label.slice(0, 20), start, end });
    }
  }
  return rows;
};

export const dayShapeFromForm = (formData = []) => {
  const out = { afterStart: "", afterLabel: "", regularEnd: "", regularLabel: "" };
  for (const { label, start, end } of formTimeRows(formData)) {
    if (AFTER_SCHOOL_ROW.test(label)) {
      if (start && (!out.afterStart || start < out.afterStart)) Object.assign(out, { afterStart: start, afterLabel: label });
    } else if (REGULAR_PERIOD.test(label) && end > out.regularEnd) {
      Object.assign(out, { regularEnd: end, regularLabel: label });
    }
  }
  return out.afterStart || out.regularEnd ? out : null;
};

const loadTimetableForm = async (ctx) => {
  const seasonId = ctx.seasonId || ctx.season?._id;
  if (!ctx.academyId || !seasonId) return [];
  const season = await Season(ctx.academyId).findById(seasonId).select("formTimetable").lean();
  return season?.formTimetable?.data || [];
};

/** 그 요일 수업 중 가장 늦게 끝나는 칸: { title, period, end } | null. 방과 후·야간 수업은 뺀다. */
export const lastClassOn = (courses = [], weekday = "") => {
  let last = null;
  for (const course of courses || []) {
    if (AFTER_HOURS_COURSE.test(String(course?.classTitle || ""))) continue;
    for (const block of course?.time || []) {
      if (blockDay(block) !== weekday) continue;
      const end = String(block?.end || "").trim();
      if (!/^\d{1,2}:\d{2}$/.test(end)) continue;
      const padded = end.padStart(5, "0");
      if (!last || padded > last.end) last = { title: String(course.classTitle || "").slice(0, 40), period: blockPeriod(block), end: padded };
    }
  }
  return last;
};

const plus = (hhmm, minutes) => {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.min(23 * 60 + 50, Math.ceil((h * 60 + m + minutes) / 10) * 10);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

/**
 * 시각 없이 "방과 후"를 말한 일정에 돌려줄 말. 모델이 시각을 넣어 다시 부르거나 사용자에게 묻게 한다.
 * 학교 시간표 양식에서 시각을 읽으면 { startTime, card, summary }로 채울 값을 주고, 개설 수업으로만 짐작할 수 있으면 모델을 되돌린다.
 * @returns {Promise<{ startTime: string, card: string, summary: string } | { summary: string, redo: boolean } | null>} 방과 후 일정이 아니면 null
 */
export const afterSchoolRedo = async (ctx = {}, { date = "", startTime = "" } = {}, { said = false } = {}) => {
  if (startTime || !(said || saysAfterSchool(ctx.userMessage))) return null;
  const weekday = weekdayOf(date);
  let shape = null;
  try {
    const loadForm = ctx.deps?.loadTimetableForm || loadTimetableForm;
    shape = dayShapeFromForm(await loadForm(ctx));
  } catch {
    shape = null;
  }
  // 학교가 정한 시간표 양식에서 읽은 시각은 코드가 바로 채운다. 모델을 되돌리면 다시 부르지 않고 엉뚱한 질문을 하기도 했다(2026-12-12).
  if (shape?.afterStart) {
    return {
      startTime: shape.afterStart,
      card: ` ${say("say.note.startAfterSchool", { label: shape.afterLabel }).text}`,
      summary: `‘방과 후’ 시작 시각을 학교 시간표 양식의 ${shape.afterLabel} 시작인 ${shape.afterStart}에 맞췄습니다. 답에서 이 시각을 말하고, 다르면 시각을 알려 달라고 하세요.`,
    };
  }
  if (shape?.regularEnd) {
    const startTime = plus(shape.regularEnd, 10);
    return {
      startTime,
      card: ` ${say("say.note.startAfterRegular", { label: shape.regularLabel, end: shape.regularEnd }).text}`,
      summary: `‘방과 후’는 학교 시간표 양식의 마지막 정규 교시 ${shape.regularLabel}${particle(shape.regularLabel, "이/가")} ${shape.regularEnd}에 끝나므로 시작 시각을 ${startTime}에 맞췄습니다. 답에서 이 시각을 말하고, 다르면 시각을 알려 달라고 하세요.`,
    };
  }
  let last = null;
  try {
    const load = ctx.deps?.loadSeasonCourses || loadSeasonCourses;
    last = lastClassOn(await load(ctx), weekday);
  } catch {
    last = null;
  }
  if (!last) {
    return {
      summary: `‘방과 후’라고 했지만 ${date}(${weekday})에 학교 시간표에서 수업 끝 시각을 찾지 못해 끝나는 시각을 모릅니다. 종일 일정 카드를 만들지 말고 사용자에게 시작 시각을 물으세요.`,
      redo: false,
    };
  }
  const period = last.period ? `${last.period}교시, ` : "";
  return {
    summary: `‘방과 후’라고 했으니 종일로 넣지 마세요. ${date}(${weekday}) 학교 시간표의 수업은 ${period}${last.end}에 모두 끝납니다. startTime을 그 뒤(예: ${plus(last.end, 10)})로, 사용자가 길이를 말했으면 endTime도 넣어 다시 부르세요. 시험·행사 날은 끝나는 시각이 다를 수 있으니 답에서 시각이 맞는지 확인을 청하세요.`,
    redo: true,
  };
};

/* ---------- 학교 시간 말("점심시간", "5교시", "조회", "종례", "방과 후") ---------- */

// 2026-12-12 재측정: "목요일 점심시간에 협의회 넣어 줘"를 종일 일정 + 메모 "점심시간"으로 만들었다.
// 방과 후만 고쳤던 것을 학교 시간 말 전체로 넓힌다. 시각은 학교가 정한 학기 시간표 양식의 행에서 읽는다.
const TIME_WORDS = [
  { kind: "afterSchool", re: AFTER_SCHOOL },
  { kind: "period", re: /(\d{1,2})\s*교시/, row: (m) => new RegExp(`^${Number(m[1])}\\s*교시$`) },
  { kind: "lunch", re: /점심|중식/, row: () => /점심|중식/ },
  { kind: "morning", re: /아침\s*조회|조회\s*시간|조례/, row: () => /조회|조례/ },
  { kind: "closing", re: /종례/, row: () => /종례/ },
];

/** 말 하나를 학교 시간 말로 읽는다. 없으면 null. */
export const classifyTimeWord = (text = "") => {
  const raw = String(text || "");
  for (const word of TIME_WORDS) {
    const m = word.re.exec(raw);
    if (m) return { ...word, match: m, text: m[0].replace(/\s+/g, " ").trim() };
  }
  return null;
};

const EXPLICIT_TIME = /\d{1,2}\s*시(?!간)|\d{1,2}:\d{2}/;

/**
 * 이 일정에 쓸 학교 시간 말. 모델이 넘긴 timeWord, 메모에 넣은 시간 말(짧을 때), 시각이 없는 사용자 말 순서로 본다.
 * 여러 일정을 한 말에 담은 요청("월요일 4시…, 목요일 점심시간…")은 사용자 말 전체로는 어느 일정 것인지 모르므로 앞의 둘만 본다.
 */
export const pickTimeWord = ({ timeWord = "", memo = "" } = {}, message = "") => {
  const given = classifyTimeWord(timeWord);
  if (given) return { ...given, from: "timeWord" };
  const note = String(memo || "").trim();
  if (note && note.length <= 12) {
    const inMemo = classifyTimeWord(note);
    if (inMemo) return { ...inMemo, from: "memo" };
  }
  const text = String(message || "");
  if (!text || EXPLICIT_TIME.test(text)) return null;
  const found = classifyTimeWord(text);
  return found ? { ...found, from: "message" } : null;
};

/**
 * 시각 없이 학교 시간 말로 말한 일정의 시각을 학교 시간표 양식에서 채운다.
 * @returns {Promise<null | { startTime: string, endTime?: string, dropMemo?: boolean, card: string, summary: string } | { summary: string, redo: boolean }>}
 */
export const schoolTimeFill = async (ctx = {}, data = {}) => {
  if (data.startTime) return null;
  const word = pickTimeWord(data, ctx.userMessage);
  if (!word) return null;
  const dropMemo = word.from === "memo";
  if (word.kind === "afterSchool") {
    const after = await afterSchoolRedo(ctx, data, { said: true });
    return after && after.startTime ? { ...after, dropMemo } : after;
  }
  let rows = [];
  try {
    const loadForm = ctx.deps?.loadTimetableForm || loadTimetableForm;
    rows = formTimeRows(await loadForm(ctx));
  } catch {
    rows = [];
  }
  const want = word.row(word.match);
  const row = rows.find((r) => r.start && r.end && want.test(r.label));
  if (!row) {
    return {
      summary: `‘${word.text}’이라고 했지만 학교 시간표 양식에서 그 시각을 찾지 못했습니다. 종일 일정 카드를 만들지 말고 사용자에게 시작 시각을 물으세요.`,
      redo: false,
    };
  }
  return {
    startTime: row.start,
    ...(data.endTime ? {} : { endTime: row.end }),
    dropMemo,
    card: ` ${say("say.note.timeFromTimetable", { label: row.label, start: row.start, end: row.end }).text}`,
    summary: `‘${word.text}’ 시각을 학교 시간표 양식의 ${row.label} ${row.start}~${row.end}에 맞췄습니다. 답에서 이 시각을 말하고, 다르면 알려 달라고 하세요.`,
  };
};
