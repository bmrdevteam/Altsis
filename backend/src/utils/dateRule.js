/**
 * 날짜 칸의 제한(시작·끝·요일·고를 수 있는 시간) 검사. services/responseAnswers.js가 답을 낼 때 쓴다.
 */
import { sentence } from "../messages/sentences.js";
import { DEFAULT_TIME_ZONE, wallPartsToUtc } from "./schoolTime.js";

/** 날짜 칸의 값(「YYYY-MM-DD」)의 숫자. 꼴이 다르면 null. 그달에 없는 날은 예전처럼 다음 달로 넘겨 읽는다. */
const dayPartsOf = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof value === "string" ? value : "");
  if (!match || +match[2] < 1 || +match[2] > 12 || +match[3] < 1 || +match[3] > 31) return null;
  return { year: +match[1], month: +match[2], day: +match[3] };
};
const weekdayOfParts = (parts) => (parts ? new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay() : NaN);
/** 그 날짜에서 며칠 옮긴 날의 그 시각(학교 시간대). 꼴이 틀리면 Invalid Date. */
const wallAt = (parts, dayShift, hour, minute, zone) =>
  parts ? wallPartsToUtc({ ...parts, day: parts.day + dayShift, hour, minute: minute ?? NaN }, zone) : new Date(NaN);

/**
 * 날짜 칸 제한(시작·끝·요일·고를 수 있는 시간). 어긋나면 알릴 말(응답 본문 `{ message, code, params }`), 아니면 null.
 * 요일과 「고를 수 있는 시간」은 학교 시간대(`zone`)의 달력·벽시계로 본다.
 */
export const dateRuleError = (field, rawValue, now = new Date(), zone = DEFAULT_TIME_ZONE) => {
  if (!rawValue) return null;
  const v = field.validation;
  const dates = Array.isArray(rawValue) ? rawValue : [rawValue];
  for (const value of dates) {
    if (v?.minDate && value < v.minDate) return sentence("dateAfterMin", { label: field.label, date: v.minDate });
    if (v?.maxDate && value > v.maxDate) return sentence("dateBeforeMax", { label: field.label, date: v.maxDate });
    if (v?.allowedDays && v.allowedDays.length < 7 && !v.allowedDays.includes(weekdayOfParts(dayPartsOf(value)))) {
      return sentence("dateWeekdayNotAllowed", { label: field.label });
    }
    if (v?.availableFrom && v?.availableUntil) {
      const [fH, fM] = v.availableFrom.split(":").map(Number);
      const [uH, uM] = v.availableUntil.split(":").map(Number);
      const parts = dayPartsOf(value);
      const winStart = wallAt(parts, -(v.availableFromDays ?? 1), fH, fM, zone);
      const winEnd = wallAt(parts, v.availableUntilDays ?? 0, uH, uM, zone);
      if (now.getTime() < winStart.getTime() || now.getTime() > winEnd.getTime()) return sentence("dateNotAvailableNow", { label: field.label });
    }
  }
  return null;
};
