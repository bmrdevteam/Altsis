/**
 * 시간표 칸의 요일을 읽는 한 곳. 서버(backend/src/utils/weekday.js)와 같은 규칙이다.
 * 시간표 양식의 요일은 학교가 표의 첫 줄에 직접 쓴 글이라 「월」·「월요일」·「(월)」·「Mon」이 모두 온다.
 */
export const WEEKDAY_LETTERS = ["일", "월", "화", "수", "목", "금", "토"] as const;
const ENGLISH = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const KOREAN_RE = /^[^가-힣A-Za-z\d]*([일월화수목금토])(?:요일)?(?![가-힣])/;
const ENGLISH_RE = /^[^가-힣A-Za-z\d]*(sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|r|rs|rsday|urday)?(?![a-z])/i;

/** 0(일)~6(토). 요일로 읽히지 않으면 null */
export const parseWeekday = (text: unknown): number | null => {
  const value = typeof text === "string" ? text : "";
  const korean = value.match(KOREAN_RE);
  if (korean) return (WEEKDAY_LETTERS as readonly string[]).indexOf(korean[1]);
  const english = value.match(ENGLISH_RE);
  return english ? ENGLISH.indexOf(english[1].toLowerCase()) : null;
};

/** 수업 시간 칸의 요일. day가 비었거나 읽히지 않으면 label(「월3」)의 앞을 본다. */
export const blockWeekday = (block?: { day?: string; label?: string }): number | null => parseWeekday(block?.day) ?? parseWeekday(block?.label);
