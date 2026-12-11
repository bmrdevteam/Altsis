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

/** 학기 시간표 양식에서 가장 늦게 끝나는 교시 칸: { title, end } | null. 방과 후·야간 칸은 뺀다. */
export const lastPeriodInForm = (formData = []) => {
  let last = null;
  const walk = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 12) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item, depth + 1);
      return;
    }
    const end = String(node.timeRangeEnd || "").trim();
    const label = String(node.timeRangeDisplayText || "").trim();
    if (/^\d{1,2}:\d{2}$/.test(end) && !AFTER_HOURS_COURSE.test(label)) {
      const padded = end.padStart(5, "0");
      if (!last || padded > last.end) last = { title: label.slice(0, 20), end: padded };
    }
    for (const value of Object.values(node)) if (value && typeof value === "object") walk(value, depth + 1);
  };
  walk(formData, 0);
  return last;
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
 * @returns {Promise<{ summary: string, redo: boolean } | null>} 돌려보낼 일이 아니면 null. redo는 시각을 넣어 다시 부를 수 있을 때만
 */
export const afterSchoolRedo = async (ctx = {}, { date = "", startTime = "" } = {}) => {
  if (startTime || !saysAfterSchool(ctx.userMessage)) return null;
  const weekday = weekdayOf(date);
  let last = null;
  let form = null;
  try {
    const load = ctx.deps?.loadSeasonCourses || loadSeasonCourses;
    last = lastClassOn(await load(ctx), weekday);
  } catch {
    last = null;
  }
  try {
    const loadForm = ctx.deps?.loadTimetableForm || loadTimetableForm;
    form = lastPeriodInForm(await loadForm(ctx));
  } catch {
    form = null;
  }
  if (form && (!last || form.end > last.end)) {
    const period = Number(String(form.title).match(/^(\d{1,2})\s*교시$/)?.[1]) || 0;
    last = { title: "", period, end: form.end };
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
