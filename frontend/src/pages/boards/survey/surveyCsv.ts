/**
 * 설문 결과 CSV의 파일 형식: 머리글, 이름 없는 응답자 표시, 파일 이름 앞머리.
 * 화면 문구가 아니라 파일에 적는 글자라 화면 언어와 상관없이 한국어로 둔다(기록 CSV와 같은 원칙).
 */
export const SURVEY_CSV = {
  respondent: "응답자",
  respondedAt: "응답일시",
  anonymous: "익명",
  filePrefix: "설문결과",
} as const;
