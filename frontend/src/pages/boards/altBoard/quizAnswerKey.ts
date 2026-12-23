/**
 * 퀴즈 정답 칸 규칙(#2621). 보기를 고치거나 지우면 정답도 따라가고, 「선택」으로 되돌리면 정답이 없다.
 * 서버 채점(backend services/quizGrade.js)과 같은 뜻: 빈 정답은 채점하지 않는 문항이다.
 */
import type { TAltFormField } from "types/altForm";

export const QUIZ_GRADABLE_TYPES = ["select", "radio", "checkbox", "number", "multiSelect"];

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

/** 배점은 있는데 정답이 없는 자동 채점 문항 이름(공개 전에 짚는다) */
export const quizAnswerMissing = (fields: TAltFormField[]) =>
  fields
    .filter((f) => QUIZ_GRADABLE_TYPES.includes(f.type) && Number(f.points) > 0 && answerUnset(f.correctAnswer))
    .map((f) => f.label);
