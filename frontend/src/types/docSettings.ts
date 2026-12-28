/** 문서번호를 새로 시작하는 달. 0이면 이어 간다 */
export type TDocNoStart = 0 | 1 | 3;
export type TDocNoDigits = 0 | 3 | 4;

/** 학교의 문서번호 규칙(backend/src/services/docNumber.js) */
export type TDocNoRule = {
  /** 글자와 자리: `{year}` 연도, `{no}` 순번, `{form}` 양식 이름. 예: "{year}-{no}" */
  format: string;
  digits: TDocNoDigits;
  startMonth: TDocNoStart;
};

export type TDocSign = { label: string; /** 종이에 찍히는 높이(mm) */ height: number; url: string };

export type TDocSetting = {
  rule: TDocNoRule;
  /** 새로 시작하는 달마다의 번호 연도와 다음 순번 */
  next: Record<string, { year: number; seq: number }>;
  signs: TDocSign[];
};
