/**
 * 양식 조건의 자동 값(오늘 날짜·지금 시각·요일). 서버 backend/src/services/altForms.js의 getSystemVariableValue와 같은 값이어야 한다.
 * 셋 다 같은 순간·같은 기준에서 읽는다: 시간대를 저장한 학원은 학교 시각, 아니면 브라우저 시각(UTC가 아니다).
 */
import { nowParts, todayKey } from "i18n/schoolTime";
import { WEEKDAY_LABELS } from "./weekdaySchedule";

const pad = (value: number) => String(value).padStart(2, "0");

export const systemVariableValue = (varId: string, at: Date = new Date()): string => {
  switch (varId) {
    case "_system_date":
      return todayKey(at); // "YYYY-MM-DD"
    case "_system_time": {
      const now = nowParts(at);
      return `${pad(now.hour)}:${pad(now.minute)}`;
    }
    case "_system_day":
      return WEEKDAY_LABELS[nowParts(at).weekday]; // 저장된 조건 값과 견주는 글자라 화면 언어를 따르지 않는다
    default:
      return "";
  }
};
