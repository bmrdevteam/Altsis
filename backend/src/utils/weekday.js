/**
 * 시간표 칸의 요일을 읽는 한 곳. 화면(frontend/src/utils/weekday.ts)과 같은 규칙이다.
 *
 * 시간표 양식의 요일은 학교가 표의 첫 줄에 직접 쓴 글이라 「월」·「월요일」·「(월)」·「Mon」이 모두 온다.
 * 읽는 곳마다 「월」 한 글자와 견주어, 다르게 쓴 학교의 수업이 출석부와 캘린더에서 말없이 빠졌다.
 */
export const WEEKDAY_LETTERS = ["일", "월", "화", "수", "목", "금", "토"];
const ENGLISH = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const KOREAN_RE = /^[^가-힣A-Za-z\d]*([일월화수목금토])(?:요일)?(?![가-힣])/;
const ENGLISH_RE = /^[^가-힣A-Za-z\d]*(sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|r|rs|rsday|urday)?(?![a-z])/i;

/**
 * @param {unknown} text 「월」, 「월요일」, 「(월)」, 「월3」, 「Mon」, 「Monday」
 * @returns {number | null} 0(일)~6(토). 요일로 읽히지 않으면 null
 */
export const parseWeekday = (text) => {
  const value = typeof text === "string" ? text : "";
  const korean = value.match(KOREAN_RE);
  if (korean) return WEEKDAY_LETTERS.indexOf(korean[1]);
  const english = value.match(ENGLISH_RE);
  return english ? ENGLISH.indexOf(english[1].toLowerCase()) : null;
};

/** 수업 시간 칸(syllabus.time)의 요일. day가 비었거나 읽히지 않으면 label(「월3」)의 앞을 본다. */
export const blockWeekday = (block) => parseWeekday(block?.day) ?? parseWeekday(block?.label);
