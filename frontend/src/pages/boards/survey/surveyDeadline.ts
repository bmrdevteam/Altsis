/**
 * 설문 마감 입력 칸(datetime-local) ↔ 저장 값(순간).
 * 양쪽 모두 화면 시각이다: 시간대를 저장한 학원은 학교 벽시계, 저장하지 않은 학원은 브라우저 시각.
 * 적은 시각이 다시 열 때 그대로 보인다(전에는 저장하지 않은 학원에서 칸에 UTC 시각을 넣어, 한국에서 9시간 당겨져 보였다).
 */
import { screenDatetimeLocal, screenTextToInstant } from "i18n/schoolTime";

/** 저장된 마감 → 입력 칸의 값. 없거나 읽을 수 없으면 빈 글. */
export const deadlineInputValue = (deadline?: string | null): string => {
  if (!deadline || Number.isNaN(new Date(deadline).getTime())) return "";
  return screenDatetimeLocal(deadline);
};

/** 입력 칸의 값 → 저장할 마감(ISO). 비우면 null. */
export const deadlineFromInput = (value: string): string | null =>
  value ? screenTextToInstant(value).toISOString() : null;
