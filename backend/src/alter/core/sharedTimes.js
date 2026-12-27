/**
 * 여러 사람의 시간이 줄마다 적힌 말(「김: 월 13-15 수업, 수 15-17 출장」)에 붙이는 안내. No domain imports.
 * 모두 되는 칸이 없는 것은 바르게 찾고도, 이어서 권한 대안은 암산이라 자주 틀렸다. 「한 분만 빠지면 모든 시간이 됩니다」라고 했지만
 * 두 사람이 함께 안 되는 칸이 있었다(2026-12-27 office31 of-meeting-slot, 앞 회차 여럿). 칸마다 센 값에서 대안을 고르게 한다.
 */
const PEOPLE = 3;
const PERSON_LINE = /^\s*[-*•]?\s*\p{L}[^:：\d]{0,15}[:：](.+)$/u;
const RANGE = /\d{1,2}(?::\d{2})?\s*[-~–]\s*\d{1,2}/;

/** 이름 뒤에 때를 둘 넘게 늘어놓은 줄이 세 줄 이상인가. 한 줄에 시각 하나인 행사 일정표(「점심: 12:00-13:00」)는 아니다. */
export const listsPeopleTimes = (message) =>
  String(message || "")
    .split("\n")
    .map((line) => line.match(PERSON_LINE)?.[1] || "")
    .filter((said) => RANGE.test(said) && said.split(/[,;/]/).length >= 2).length >= PEOPLE;

export const sharedTimesNote = (message) =>
  listsPeopleTimes(message)
    ? "여러 사람의 시간이 줄마다 적혀 있습니다. 함께 되는 때를 찾는 일이면 run_code로 말한 범위를 칸으로 나누고 칸마다 안 되는 사람을 모두 찍어, 그 결과만으로 답하세요. 모두 되는 칸이 없으면 없다고 하고, 한 사람만 안 되는 칸을 요일마다 빠짐없이 날짜·시각·그 사람과 까닭으로 표에 보인 뒤 가장 조정하기 쉬운 칸 하나를 권하세요. 코드로 확인하지 않은 다른 방법은 되는 것처럼 말하지 마세요."
    : "";
