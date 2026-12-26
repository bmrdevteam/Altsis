/**
 * 학교 셈·기간에서 모델이 되풀이해 틀린 두 가지를 턴 앞에 알린다(2026-12-26 teacher 10차). No domain imports.
 */
import { zonedParts } from "./time.js";

const MONTH = "월";
/** 「2월 5일」 공개수업 계획서에 「2027학년도」라고 적었다(2026학년도가 맞음, tc-new-bundle). */
export const schoolYearNote = (message, now = new Date(), zone = undefined) => {
  const early = String(message || "").split(MONTH).slice(0, -1).some((part) => /(^|\D)0?[12]\s*$/.test(part));
  if (!early) return "";
  const { year, month } = zonedParts(now, zone);
  const coming = month >= 3 ? year + 1 : year;
  return `학년도는 3월에 시작해 다음 해 2월에 끝납니다. ${coming}년 1~2월에 하는 일은 ${coming - 1}학년도이니, 문서에 학년도를 적으면 ${coming - 1}학년도로 씁니다(사용자가 학년도를 말했거나 학교 학기 이름이 다르면 그것을 따릅니다).`;
};

const COURSEWORK = "수행";
const WRITTEN_TEST = "지필";
/** 40점 만점 수행 28.8과 60점 만점 지필 40.2를 그대로 견줘 「지필이 더 높다」고 분석했다(득점률은 거꾸로, tc-new-grade-file). */
export const scoreScaleNote = (message) => {
  const text = String(message || "");
  if (!text.includes(COURSEWORK) || !text.includes(WRITTEN_TEST)) return "";
  return "만점이 다른 점수(예: 수행 40점, 지필 60점)는 평균을 그대로 견주지 않습니다. 어느 쪽이 높고 낮은지는 만점으로 나눈 득점률(%)로 말하고, 만점을 모르면 견주지 않습니다.";
};
