/**
 * 만점·별 수가 끼는 문구의 사전 키. 영어는 1일 때 단수(pt, star)라 …One/…Many로 가른다.
 * 한국어는 두 키가 같은 글자다(i18n/pluralKeys.test.ts가 지킨다).
 */
const isOne = (value: unknown) => Number(value) === 1;

/** 키를 `forms` 영역 안에서 찾는 자리(useTranslation("forms")의 t)에서 쓴다. */
export const quizScoreKey = (total: unknown) => (isOne(total) ? "renderer.quiz.scoreOne" : "renderer.quiz.scoreMany");
export const starKey = (n: unknown) => (isOne(n) ? "renderer.rating.starOne" : "renderer.rating.starMany");

/** 영역까지 적은 키(i18n.t). */
export const scoreOfKey = (max: unknown) => (isOne(max) ? "forms:grade.scoreOfOne" : "forms:grade.scoreOfMany");
export const scoreCompactKey = (max: unknown) => (isOne(max) ? "forms:grade.scoreCompactOne" : "forms:grade.scoreCompactMany");
export const outOfKey = (max: unknown) => (isOne(max) ? "forms:grade.outOfOne" : "forms:grade.outOfMany");
export const avgOfKey = (max: unknown) => (isOne(max) ? "forms:summary.avgOfOne" : "forms:summary.avgOfMany");
export const avgOfFinalKey = (max: unknown) => (isOne(max) ? "forms:summary.avgOfFinalOne" : "forms:summary.avgOfFinalMany");
