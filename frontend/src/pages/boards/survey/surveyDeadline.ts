/**
 * 설문 마감 입력 칸(datetime-local) ↔ 저장 값(순간).
 * 시간대를 저장한 학원은 양쪽 모두 학교 벽시계다(적은 시각이 그대로 보인다).
 * 저장하지 않은 학원은 전과 같다: 적은 값은 브라우저 시각으로 읽고, 칸에는 저장 값의 UTC 시각을 보인다
 * (전부터 있던 어긋남 — 고치면 기존 학교의 화면이 달라지므로 여기서는 건드리지 않는다).
 */
import { displayTimeZone, screenDatetimeLocal, screenTextToInstant } from "i18n/schoolTime";

/** 저장된 마감 → 입력 칸의 값. 없으면 빈 글. */
export const deadlineInputValue = (deadline?: string | null): string => {
  if (!deadline) return "";
  return displayTimeZone() ? screenDatetimeLocal(deadline) : new Date(deadline).toISOString().slice(0, 16);
};

/** 입력 칸의 값 → 저장할 마감(ISO). 비우면 null. */
export const deadlineFromInput = (value: string): string | null =>
  value ? screenTextToInstant(value).toISOString() : null;
