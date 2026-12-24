// 반복 일정 회차 계산(리마인더 24시간 창). controllers/reminders.js에서 책임을 나눠 옮김(#1224).
// 회차는 캘린더 화면·Alter와 같은 utils/calendarRecurrence.js로 센다(#2535): 여기만 따로 세어
// 종료일·매달 말일·빼낸 회차(exdates)가 화면과 달랐다.
import { recurrenceSpans } from "../utils/calendarRecurrence.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 반복 일정의 인스턴스 생성 (창 앞뒤 하루를 넉넉히 보고, 알릴 시각은 부르는 쪽이 거른다). zone은 학교 시간대(없으면 서울).
 */
export function getUpcomingRecurringInstances(event, windowStart, windowEnd, { zone } = {}) {
  const type = event.recurrence?.type;
  if (!type || type === "none") return [];
  const from = new Date(windowStart.getTime() - DAY_MS);
  const to = new Date(windowEnd.getTime() + DAY_MS);
  return recurrenceSpans(event, from, to, { zone })
    .filter((span) => span.start >= from && span.start <= to)
    .map((span) => ({
      _id: event._id,
      title: event.title,
      start: span.start,
      end: span.end,
      color: event.color,
      isRecurring: true,
    }));
}
