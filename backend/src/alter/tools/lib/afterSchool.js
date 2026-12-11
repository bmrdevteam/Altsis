/**
 * "방과 후"처럼 때만 말하고 시각은 없는 일정. 종일로 넣지 않고 그날 내 마지막 수업이 끝난 뒤로 시각을 정하게 한다.
 * 2026-12-12 재측정: "다음 주 수요일 방과 후에 보충수업 넣어 줘"를 종일 일정 + 메모 "방과 후"로 만들었다.
 * 학교마다 끝나는 시각이 달라 모델이 짐작하지 않게, 코드가 내 시간표에서 그 요일 마지막 수업 끝 시각을 찾는다.
 */
import { Syllabus } from "../../../models/index.js";
import { teachesCourse } from "./courseRole.js";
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

const loadMyCourses = async (ctx) => {
  const userId = ctx.user?._id;
  const seasonId = ctx.seasonId || ctx.season?._id;
  if (!ctx.academyId || !userId || !seasonId) return [];
  const rows = await Syllabus(ctx.academyId)
    .find({ season: seasonId, $or: [{ user: userId }, { "teachers._id": userId }] })
    .select("classTitle user teachers time")
    .limit(40)
    .lean();
  return (rows || []).filter((row) => teachesCourse(row, userId));
};

/** 그 요일 내 수업 중 가장 늦게 끝나는 칸: { title, period, end } | null. */
export const lastClassOn = (courses = [], weekday = "") => {
  let last = null;
  for (const course of courses || []) {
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
  try {
    const load = ctx.deps?.loadMyCourses || loadMyCourses;
    last = lastClassOn(await load(ctx), weekday);
  } catch {
    last = null;
  }
  if (!last) {
    return {
      summary: `‘방과 후’라고 했지만 ${date}(${weekday})에 내 수업이 없어 끝나는 시각을 모릅니다. 종일 일정 카드를 만들지 말고 사용자에게 시작 시각을 물으세요.`,
      redo: false,
    };
  }
  const slot = `${last.title}${last.period ? ` ${last.period}교시` : ""}`;
  return {
    summary: `‘방과 후’라고 했으니 종일로 넣지 마세요. ${date}(${weekday}) 내 마지막 수업은 ${slot}, ${last.end}에 끝납니다. startTime을 그 뒤(예: ${plus(last.end, 10)})로, 사용자가 길이를 말했으면 endTime도 넣어 다시 부르세요.`,
    redo: true,
  };
};
