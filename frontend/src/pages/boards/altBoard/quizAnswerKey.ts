/**
 * 퀴즈 정답 칸 규칙(#2621). 보기를 고치거나 지우면 정답도 따라가고, 「선택」으로 되돌리면 정답이 없다.
 * 서버 채점(backend services/quizGrade.js)과 같은 뜻: 빈 정답은 채점하지 않는 문항이다.
 */
import type { TAltFormField } from "types/altForm";

export const QUIZ_GRADABLE_TYPES = ["select", "radio", "checkbox", "number", "multiSelect"];
/** 주관식. correctAnswer가 배열이면 정답으로, 없으면 교사가 직접 채점한다 */
export const QUIZ_TEXT_TYPES = ["text", "textarea"];
/** 언제나 교사가 직접 채점하는 문항(서버 quizGrade.js QUIZ_WORK_TYPES) */
export const QUIZ_WORK_TYPES = ["docResponse", "file", "drawing", "link"];

export const answerUnset = (key: unknown) =>
  key === undefined || key === null || key === "" || (Array.isArray(key) && key.length === 0);

/** 보기 글을 바꿨을 때의 정답 */
export const answerAfterRename = (key: unknown, before: string, after: string) =>
  Array.isArray(key) ? key.map((v) => (v === before ? after : v)) : key === before ? after : key;

/** 보기를 지웠을 때의 정답 */
export const answerAfterRemove = (key: unknown, removed: string) => {
  if (Array.isArray(key)) {
    const rest = key.filter((v) => v !== removed);
    return rest.length ? rest : undefined;
  }
  return key === removed ? undefined : key;
};

/** 다중선택에서 보기 하나를 정답에 넣거나 뺀다 */
export const toggleCorrectOption = (key: unknown, option: string) => {
  const list = Array.isArray(key) ? key : [];
  const next = list.includes(option) ? list.filter((v) => v !== option) : [...list, option];
  return next.length ? next : undefined;
};

/** 정답을 응답자에게 보일 글. 체크박스(한 칸)의 정답은 참·거짓이라 화면 낱말로 바꾼다. */
export const answerKeyText = (key: unknown, words: { checked: string; unchecked: string }) =>
  Array.isArray(key) ? key.join(", ") : key === true ? words.checked : key === false ? words.unchecked : String(key);

/** 교사가 점수를 적는 문항인가 */
export const quizHandGraded = (field: TAltFormField) =>
  field.permission !== "owner" &&
  Number(field.points) > 0 &&
  (QUIZ_WORK_TYPES.includes(field.type) || (QUIZ_TEXT_TYPES.includes(field.type) && answerUnset(field.correctAnswer)));

/** 맞는 답을 하나 더한다. 띄어쓰기와 대소문자만 다른 답은 서버가 같은 답으로 보므로 더하지 않는다. */
export const withAcceptedAnswer = (answers: string[], typed: string) => {
  const loose = (text: string) => text.normalize("NFC").replace(/\s+/g, "").toLowerCase();
  const answer = typed.trim();
  return !answer || answers.some((one) => loose(one) === loose(answer)) ? answers : [...answers, answer];
};

/** 배점은 있는데 정답이 없는 자동 채점 문항 이름(공개 전에 짚는다) */
export const quizAnswerMissing = (fields: TAltFormField[]) =>
  fields
    .filter((f) => Number(f.points) > 0 && answerUnset(f.correctAnswer) && (QUIZ_GRADABLE_TYPES.includes(f.type) || (QUIZ_TEXT_TYPES.includes(f.type) && Array.isArray(f.correctAnswer))))
    .map((f) => f.label);
