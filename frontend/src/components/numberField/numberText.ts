/** 저장된 숫자를 입력 칸의 글로. 비었거나 숫자로 읽을 수 없는 값(NaN)은 빈칸이다. 0은 0으로 보인다. */
export const numberToText = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  return String(value).trim();
};

/** 숫자를 쓰는 중인 글인지("-", "1."처럼 아직 끝나지 않은 글도 된다) */
export const isNumberDraft = (text: string): boolean => /^-?\d*\.?\d*$/.test(text);

/** 입력 칸의 글을 저장할 값으로. 빈칸은 0이 아니라 빈 값이다. */
export const textToNumber = (text: string): number | "" => {
  const value = parseFloat(text);
  return Number.isFinite(value) ? value : "";
};
