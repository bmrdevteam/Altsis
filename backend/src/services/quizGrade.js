/**
 * 퀴즈 채점(#2621). 화면 채점·수업 근거(courseActivityEvidence)·다시 채점이 이 규칙 하나를 쓴다.
 * - 고르는 문항과 숫자는 정답으로 채점한다. 정답이 비어 있으면(「선택」으로 되돌린 드롭다운 등) 채점하지 않는 문항이다(총점에도 넣지 않는다).
 * - 글로 쓰는 문항(주관식)은 정답을 적어 두면 정답으로, 적지 않으면 교사가 직접 채점한다. 직접 채점한 점수는 `_quiz_manual`에 둔다.
 * - 비운 답은 언제나 오답이다(예전에는 Number("")가 0이라 정답 0과 맞았고, 빈 글자가 빈 정답과 맞았다).
 * - 조건에 맞지 않아 보이지 않은 문항은 채점하지 않는다(총점에도 넣지 않는다). 숨은 답은 낼 때 null로 저장된다.
 * - 체크박스(한 칸)는 체크했는지가 답이고, 다중선택은 고른 보기 묶음이 정답과 같아야 맞다.
 */
import { isFieldVisible } from "./fieldCondition.js";

export const QUIZ_GRADABLE_TYPES = ["select", "radio", "checkbox", "number", "multiSelect"];
/** 글로 쓰는 문항 */
export const QUIZ_TEXT_TYPES = ["text", "textarea"];
/** 정답으로 견줄 수 없어 언제나 교사가 직접 채점하는 문항(문서, 파일로 낸 풀이, 그림, 링크) */
const QUIZ_WORK_TYPES = ["docResponse", "file", "drawing", "link"];

const blank = (value) =>
  value === undefined || value === null || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && value.length === 0);

const isText = (field) => QUIZ_TEXT_TYPES.includes(field.type);
const worth = (field) => Number(field.points) > 0;

/** 배점이 있고 정답을 정한 자동 채점 문항인가 */
export const quizAnswerKeyed = (field) =>
  (QUIZ_GRADABLE_TYPES.includes(field.type) || isText(field)) && worth(field) && !blank(field.correctAnswer);

/** 교사가 직접 채점하는 문항인가: 배점은 있고 정답을 적지 않은 주관식이나 결과물로 내는 문항 */
export const quizHandGraded = (field) =>
  field.permission !== "owner" && worth(field) && (QUIZ_WORK_TYPES.includes(field.type) || (isText(field) && blank(field.correctAnswer)));

const sortedText = (list) => JSON.stringify([...list].map(String).sort());
/** 띄어쓰기와 대소문자가 달라도 같은 답으로 본다. 한글 자모가 나뉜 글(맥)도 합쳐서 견준다. */
const looseText = (value) => String(value).normalize("NFC").replace(/\s+/g, "").toLowerCase();

export const quizAnswerCorrect = (field, answer) => {
  const key = field.correctAnswer;
  if (field.type === "checkbox") return Boolean(answer) === (key === true || key === "true");
  if (blank(answer)) return false;
  if (isText(field)) return (Array.isArray(key) ? key : [key]).filter((one) => !blank(one)).some((one) => looseText(one) === looseText(answer));
  if (field.type === "multiSelect") return Array.isArray(answer) && sortedText(answer) === sortedText(Array.isArray(key) ? key : [key]);
  if (field.type === "number") return Number(answer) === Number(key);
  return String(answer) === String(key);
};

/** 낼 때 보이지 않던 문항인가. 답이 남아 있으면 보였던 문항이다. */
const wasHidden = (field, answer, data, clock) => (answer === null || answer === undefined) && !isFieldVisible(field, data, clock);

/**
 * clock: 오늘 날짜 같은 자동 값 조건을 볼 순간(altForms.conditionClock)
 * @returns {{ score: number, total: number, pending: number, fieldResults: Record<string, boolean>, fieldScores: Record<string, number> }}
 *   pending은 교사가 아직 채점하지 않은 주관식 수. 비운 주관식은 0점이라 기다리지 않는다.
 */
export const gradeQuizRow = (form, data, clock) => {
  const result = { score: 0, total: 0, pending: 0, fieldResults: {}, fieldScores: {} };
  const manual = data._quiz_manual || {};
  for (const field of form.fields || []) {
    if (field.permission !== "respondent") continue;
    const byKey = quizAnswerKeyed(field);
    if (!byKey && !quizHandGraded(field)) continue;
    const fieldId = field._id.toString();
    const answer = data[fieldId];
    if (wasHidden(field, answer, data, clock)) continue;
    const points = Number(field.points);
    result.total += points;
    let got = null;
    if (byKey) {
      result.fieldResults[fieldId] = quizAnswerCorrect(field, answer);
      got = result.fieldResults[fieldId] ? points : 0;
    } else if (Number.isFinite(manual[fieldId])) got = Math.min(points, Math.max(0, manual[fieldId])); // 배점을 줄이면 점수도 그 안으로
    else if (blank(answer)) got = 0;
    if (got === null) {
      result.pending += 1;
      continue;
    }
    result.fieldScores[fieldId] = got;
    result.score += got;
  }
  return result;
};

/** 채점 결과를 응답에 담는 칸. 응답을 저장하는 곳은 모두 이 이름으로 쓴다. */
export const quizCells = (result) => ({
  _quiz_score: result.score,
  _quiz_total: result.total,
  _quiz_pending: result.pending,
  _quiz_fieldResults: result.fieldResults,
  _quiz_fieldScores: result.fieldScores,
});

/** 다시 낸 응답에서 답이 그대로인 문항의 직접 채점 점수만 남긴다. 고친 답은 다시 채점해야 한다. */
export const manualScoresAfterEdit = (before, after) =>
  Object.fromEntries(
    Object.entries(before?._quiz_manual || {}).filter(([fieldId]) => JSON.stringify(before[fieldId] ?? "") === JSON.stringify(after[fieldId] ?? ""))
  );
