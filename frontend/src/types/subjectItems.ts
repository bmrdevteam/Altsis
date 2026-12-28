/** 교과목 항목: 교과목 이름에 붙이는 값(「영어」 이름 등). 규칙은 서버의 utils/subjectItems.js */
export type TSubjectItemName = {
  /** 학기 교과목의 머리글(교과·과목) */
  column: string;
  name: string;
  values: { label: string; value: string }[];
};

export type TSubjectItems = { labels: string[]; names: TSubjectItemName[] };

/** 바꿀 것만 보낸다 */
export type TSubjectItemsPatch = {
  /** 항목 이름 전체. 빠진 항목은 값까지 지운다 */
  labels?: string[];
  rename?: { from: string; to: string };
  /** 값을 바꿀 교과목(그 교과목의 값 전체) */
  names?: TSubjectItemName[];
};

export type TSubjects = { label: string[]; data: string[][] };
