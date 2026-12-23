/**
 * 활동 카드·할 일 목록용 마감 남은 시간 표시
 */
import i18n from "i18n";

/** 마감까지 남은 일/시간 문구 (지난 마감·없음은 null) */
export const getDeadlineRemainingLabel = (
  closeAt?: string | null
): string | null => {
  if (!closeAt) return null;
  const ms = new Date(closeAt).getTime() - Date.now();
  if (ms <= 0) return null;

  const minutes = Math.floor(ms / (60 * 1000));
  const hours = Math.floor(ms / (60 * 60 * 1000));
  const days = Math.floor(ms / (24 * 60 * 60 * 1000));

  if (days >= 1) return i18n.t("boards:activity.deadline.days", { count: days });
  if (hours >= 1) {
    return i18n.t("boards:activity.deadline.hours", { count: hours });
  }
  return i18n.t("boards:activity.deadline.minutes", {
    count: Math.max(1, minutes),
  });
};

/** 24시간 미만이면 긴급 스타일 */
export const isDeadlineUrgent = (closeAt?: string | null): boolean => {
  if (!closeAt) return false;
  const ms = new Date(closeAt).getTime() - Date.now();
  return ms > 0 && ms < 24 * 60 * 60 * 1000;
};

/** 마감이 24시간 안으로 남은 항목 수 (요약 숫자용) */
export const countDeadlineUrgent = (
  closeAts: ReadonlyArray<string | null | undefined>
): number => closeAts.filter((closeAt) => isDeadlineUrgent(closeAt)).length;
