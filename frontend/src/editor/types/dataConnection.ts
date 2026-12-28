/** 표가 학생 자료를 줄마다 불러오는 설정: 반복, 거르기, 차례, 빈 항목 */

export interface DataRepeatConfig {
  by: string;
  index: number;
  max: number;
}

export interface FilterConfig {
  key: string;
  by: string;
  operator: "===" | "!==" | "empty" | "notEmpty";
  value: string;
  cell?: string;
}

export interface OrderConfig {
  key: string;
  by: string;
  priority: string;
  order: "asc" | "desc";
}

/** 비어 있는 교과목 항목: 원래 이름(처음 값)·빈칸 (editor/functions/subjectItemFallback.ts) */
export type TSubjectItemEmpty = "name" | "blank";
