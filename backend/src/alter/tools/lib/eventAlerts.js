/**
 * 일정 알림(#769). 캘린더 일정 화면에는 알림이 두 가지 있다.
 * - 일정 시작 알림(scheduleStart.enabled): 시작 시각에 울린다.
 * - 리마인더(reminder): 기본 설정(15분 전) 또는 15분·30분·1시간·1일 전 가운데 하나.
 * 두 알림 모두 종일 일정에는 울리지 않는다(services/schedulerQueue.js가 종일 일정을 건너뛴다).
 *
 * Alter의 remindBefore는 0이면 일정 시작 알림, 그 밖에는 리마인더 분이다.
 * 예전에는 0을 리마인더 0분으로 저장해, 카드는 "시작할 때 알림"인데 화면에는 리마인더(15분 전)가 켜졌다
 * (스케줄러가 minutesBefore || 15를 쓴다). 화면에 없는 분(예: 20분)도 저장돼 화면과 달랐다.
 * 그래서 카드·저장·화면이 같은 값을 쓰도록 화면의 선택지만 받는다.
 */

import { sayJoin } from "../../core/say.js";

/** 리마인더 선택지(frontend EventFormPopup과 같다). */
export const REMIND_CHOICES = [15, 30, 60, 1440];

const choiceWord = (minutes) => (minutes === 1440 ? "1일" : minutes === 60 ? "1시간" : `${minutes}분`);

export const ALERT_CHOICES_TEXT = "일정 시작 알림(0) 또는 리마인더 15분·30분·1시간(60)·1일(1440) 전";

export const ALERT_NOT_CHOICE = `알림은 ${ALERT_CHOICES_TEXT} 가운데서만 고를 수 있습니다(캘린더 일정 화면의 선택지와 같습니다). 사용자가 말한 시점이 이 가운데 없으면 가장 가까운 값을 제안하고 고르게 하세요.`;

export const ALERT_ALL_DAY =
  "종일 일정에는 일정 시작 알림도 리마인더도 울리지 않습니다(캘린더 화면도 같습니다). 알림이 필요하면 시각을 정하자고 하세요.";

/** remindBefore 값 하나를 화면 글로. 0은 일정 시작 알림. */
export const alertChoiceWords = (minutes) => (minutes === 0 ? "일정 시작 알림(시작 시각)" : `리마인더 ${choiceWord(minutes)} 전`);

/**
 * 저장할 알림. remindBefore가 없으면 바꾸지 않는다(null을 돌려준다).
 * remindBefore가 -1(또는 null)이면 알림을 모두 끈다(고치기에서만).
 * @returns {null | { error, summary } | { reminder, scheduleStart, text }}
 */
export const planAlert = (remindBefore, isAllDay) => {
  if (remindBefore === undefined) return null;
  if (remindBefore === null || remindBefore === -1) {
    return { reminder: { enabled: false }, scheduleStart: { enabled: false }, text: "알림 없음" };
  }
  if (remindBefore !== 0 && !REMIND_CHOICES.includes(remindBefore)) return { error: "INVALID_INPUT", summary: ALERT_NOT_CHOICE };
  if (isAllDay) return { error: "INVALID_INPUT", summary: ALERT_ALL_DAY };
  if (remindBefore === 0) return { reminder: { enabled: false }, scheduleStart: { enabled: true }, text: alertChoiceWords(0) };
  return {
    reminder: { enabled: true, minutesBefore: remindBefore, useDefault: false },
    scheduleStart: { enabled: false },
    text: alertChoiceWords(remindBefore),
  };
};

/** 저장된 일정의 알림을 화면 글로. 아무것도 없으면 "알림 없음". */
export const eventAlertWords = (event) => {
  const parts = [];
  if (event?.scheduleStart?.enabled === true) parts.push(alertChoiceWords(0));
  const reminder = event?.reminder;
  if (reminder?.enabled === true) {
    const minutes = reminder.useDefault !== false ? 0 : Number(reminder.minutesBefore) || 15;
    parts.push(minutes ? `리마인더 ${choiceWord(minutes)} 전` : "리마인더 기본 설정(15분 전)");
  }
  return parts.length ? sayJoin(parts, ", ") : "알림 없음";
};
