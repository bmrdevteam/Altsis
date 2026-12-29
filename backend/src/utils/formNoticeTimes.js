/**
 * 활동 마감 알림·제출 요청 결과 알림이 울릴 시각과, 제출 요청 글에 넣을 마감. DB·큐 없이 셈만 한다.
 * 셈은 모두 학교 시간대의 날짜로 한다(utils/schoolTime.js).
 */
import { addDays, dayKey, wallToUtc, zonedParts } from "./schoolTime.js";

const MORNING = "09:00";
const AFTERNOON = "16:00";
const HOUR = 60 * 60 * 1000;
/** 제출 요청을 보내고 이만큼은 지나야 결과를 알린다. */
const FOLLOWUP_WAIT = 5 * HOUR;
/** 마감까지 이만큼은 남아야 결과를 알린다(다시 요청할 시간). */
const FOLLOWUP_LEFT = HOUR;
const FOLLOWUP_DAYS = [0, 1, 2];

const timeOf = (value) => (value ? new Date(value).getTime() : null);

/** 제출을 기다리는 활동인가: 필수·평가·퀴즈. 교사가 바로 적는 활동과 요일마다 여는 활동(마감이 회차마다 다름)은 뺀다. */
export const wantsDeadlineNotice = (form) => {
  const settings = form?.settings;
  if (!settings?.closeAt || form.isDraft || form.isActive === false) return false;
  if (settings.directInputMode || settings.weekdaySchedule?.enabled) return false;
  return Boolean(settings.requiredMode || settings.assessmentMode || settings.quizMode);
};

/**
 * 마감 알림을 울릴 시각: 마감 전날 9시, 그때가 지났거나 아직 열리기 전이면 마감 날 9시.
 * @param {{ openAt?: Date, closeAt: Date }} settings
 * @param {Date|number} now
 * @param {string} zone
 * @returns {Date|null} 둘 다 늦었으면 null
 */
export const deadlineNoticeAt = ({ openAt, closeAt } = {}, now, zone) => {
  const close = timeOf(closeAt);
  if (!close) return null;
  const from = Math.max(timeOf(now), timeOf(openAt) ?? 0);
  const day = dayKey(new Date(close), zone);
  return [addDays(day, -1), day].map((key) => wallToUtc(key, MORNING, zone)).find((at) => at.getTime() > from && at.getTime() < close) || null;
};

/** 제출 요청에 보내는 사람이 쓴 글(없으면 빈 글). 화면·Alter가 같은 길이까지 받는다. */
export const REMINDER_MESSAGE_CHARS = 200;
export const reminderMessageOf = (value) => (typeof value === "string" ? value.trim().slice(0, REMINDER_MESSAGE_CHARS) : "");

/** 아직 남은 마감의 달·날·시각(제출 요청 글에 넣는다). 마감이 없거나 지났으면 null. */
export const dueParts = (closeAt, now, zone) => {
  const close = timeOf(closeAt);
  if (!close || close <= timeOf(now)) return null;
  const { month, day, hour, minute } = zonedParts(new Date(close), zone);
  return { month, day, time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` };
};

/** 알림을 읽는 날이 마감 날인가(제목의 「오늘」·「내일」). */
export const closesToday = (closeAt, now, zone) => dayKey(new Date(closeAt), zone) === dayKey(new Date(now), zone);

/**
 * 제출 요청을 보낸 뒤 결과를 알릴 시각: 5시간이 지난 뒤 처음 오는 9시나 16시. 마감 한 시간 전보다 늦으면 알리지 않는다.
 * @returns {Date|null}
 */
export const followupAt = (sentAt, closeAt, zone) => {
  const earliest = timeOf(sentAt) + FOLLOWUP_WAIT;
  const today = dayKey(new Date(sentAt), zone);
  const at = FOLLOWUP_DAYS.flatMap((days) => [MORNING, AFTERNOON].map((time) => wallToUtc(addDays(today, days), time, zone))).find(
    (slot) => slot.getTime() >= earliest
  );
  if (!at || (closeAt && at.getTime() > timeOf(closeAt) - FOLLOWUP_LEFT)) return null;
  return at;
};
