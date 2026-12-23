/**
 * 퀴즈 자동 채점(#2621). 화면 채점·수업 근거(courseActivityEvidence)·다시 채점이 이 규칙 하나를 쓴다.
 * - 정답이 비어 있으면(「선택」으로 되돌린 드롭다운 등) 채점하지 않는 문항이다(총점에도 넣지 않는다).
 * - 비운 답은 언제나 오답이다(예전에는 Number("")가 0이라 정답 0과 맞았고, 빈 글자가 빈 정답과 맞았다).
 * - 체크박스(한 칸)는 체크했는지가 답이고, 다중선택은 고른 보기 묶음이 정답과 같아야 맞다.
 */
export const QUIZ_GRADABLE_TYPES = ["select", "radio", "checkbox", "number", "multiSelect"];

const blank = (value) => value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

/** 배점이 있고 정답을 정한 자동 채점 문항인가 */
export const quizAnswerKeyed = (field) =>
  QUIZ_GRADABLE_TYPES.includes(field.type) && Number(field.points) > 0 && !blank(field.correctAnswer);

const sortedText = (list) => JSON.stringify([...list].map(String).sort());

export const quizAnswerCorrect = (field, answer) => {
  const key = field.correctAnswer;
  if (field.type === "checkbox") return Boolean(answer) === (key === true || key === "true");
  if (blank(answer)) return false;
  if (field.type === "multiSelect") return Array.isArray(answer) && sortedText(answer) === sortedText(Array.isArray(key) ? key : [key]);
  if (field.type === "number") return Number(answer) === Number(key);
  return String(answer) === String(key);
};

export const gradeQuizRow = (form, data) => {
  let score = 0;
  let total = 0;
  const fieldResults = {};
  for (const field of form.fields || []) {
    if (field.permission !== "respondent" || !quizAnswerKeyed(field)) continue;
    total += Number(field.points);
    const fieldId = field._id.toString();
    const correct = quizAnswerCorrect(field, data[fieldId]);
    if (correct) score += Number(field.points);
    fieldResults[fieldId] = correct;
  }
  return { score, total, fieldResults };
};
