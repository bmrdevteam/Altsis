/**
 * 설문 결과 CSV의 파일 형식: 머리글, 이름 없는 응답자 표시, 파일 이름 앞머리.
 * 화면 문구가 아니라 파일에 적는 글자라 화면 언어와 상관없이 한국어로 둔다(기록 CSV와 같은 원칙).
 */
import { displayTimeZone } from "i18n/schoolTime";

export const SURVEY_CSV = {
  respondent: "응답자",
  respondedAt: "응답일시",
  anonymous: "익명",
  filePrefix: "설문결과",
} as const;

/**
 * 응답 일시 칸. 표기는 머리글처럼 화면 언어를 따르지 않고(한국어), 시각은 시간대를 저장한 학원만 학교 시각이다
 * (저장하지 않은 학원은 전처럼 이 기기 시각 — 옵션 없이 부른다).
 */
export const surveyCsvDate = (value: string | Date): string => {
  const timeZone = displayTimeZone();
  return new Date(value).toLocaleString("ko-KR", timeZone ? { timeZone } : undefined); // i18n-allow: ko-KR — CSV 파일 내용(머리글 SURVEY_CSV와 같이 화면 언어를 따르지 않는다)
};
