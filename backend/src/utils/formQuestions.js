/**
 * 활동(AltForm)의 「문항」 판정. 안내 글(type "content")은 응답을 받지 않으므로 문항이 아니다.
 * 활동 탭 카드(frontend pages/boards/altBoard/AltSheetView.tsx 「N개 항목」)와 같은 규칙이고,
 * 문항 수를 세거나 문항만 고르는 백엔드 코드는 이 판정을 함께 쓴다(tests/services/formQuestions.test.js가 확인).
 * 응답자 칸만 고르는 규칙(permission "respondent")이나 결재 칸을 빼는 규칙은 뜻이 달라 여기서 다루지 않는다.
 */
export const isFormQuestion = (field) => Boolean(field) && field.type !== "content";

/** 칸 목록(또는 활동)에서 문항만. */
export const formQuestions = (formOrFields) =>
  (Array.isArray(formOrFields) ? formOrFields : formOrFields?.fields || []).filter(isFormQuestion);

/** 문항 수(안내 글 제외). */
export const countFormQuestions = (formOrFields) => formQuestions(formOrFields).length;
