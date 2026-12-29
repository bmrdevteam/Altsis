import i18n from "i18n";

/** 학년 값의 끝말. `Registration.grade`는 자유 글자라 학교마다 「1」로도 「1학년」으로도 저장한다. */
const GRADE_WORD = "학년";

/** 끝말을 뗀 학년 값. 사전 문구(「{{grade}}학년」·「Grade {{grade}}」)에 넣을 때 끝말이 두 번 붙지 않게 한다. */
export const gradeValue = (grade: unknown) => {
  const text = String(grade ?? "").trim();
  return text.endsWith(GRADE_WORD) ? text.slice(0, -GRADE_WORD.length).trim() : text;
};

/** 화면에 그리는 학년(「1학년」·「Grade 1」). 값이 없으면 빈 글자. */
export const gradeLabel = (grade: unknown) => {
  const value = gradeValue(grade);
  return value ? i18n.t("pages:docs.grade", { grade: value }) : "";
};
