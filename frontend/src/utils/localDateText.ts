import { screenClock, screenDayKey } from "i18n/schoolTime";

/**
 * 서버 시각(UTC ISO)을 화면과 같은 시각 글자로(#2629). 시간대를 저장한 학원은 학교 시각, 아니면 이 기기의 시각이다.
 * Alter에 싣는 화면 문맥이 ISO 글자를 잘라 써서, 한국에서는 화면보다 9시간 이른 시각(날짜는 하루 앞선 날)이 들어갔다.
 */
const asDate = (value: unknown) => {
  if (!value) return null;
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** YYYY-MM-DD */
export const localDateText = (value: unknown): string => {
  const d = asDate(value);
  return d ? screenDayKey(d) : "";
};

/** YYYY-MM-DD HH:mm */
export const localDateTimeText = (value: unknown): string => {
  const d = asDate(value);
  return d ? `${screenDayKey(d)} ${screenClock(d)}` : "";
};
