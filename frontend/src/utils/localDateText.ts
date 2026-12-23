/**
 * 서버 시각(UTC ISO)을 화면과 같은 이 기기의 시각 글자로(#2629).
 * Alter에 싣는 화면 문맥이 ISO 글자를 잘라 써서, 한국에서는 화면보다 9시간 이른 시각(날짜는 하루 앞선 날)이 들어갔다.
 */
const pad = (n: number) => String(n).padStart(2, "0");

const asDate = (value: unknown) => {
  if (!value) return null;
  const d = new Date(value as string);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** YYYY-MM-DD */
export const localDateText = (value: unknown): string => {
  const d = asDate(value);
  return d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : "";
};

/** YYYY-MM-DD HH:mm */
export const localDateTimeText = (value: unknown): string => {
  const d = asDate(value);
  return d ? `${localDateText(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}` : "";
};
