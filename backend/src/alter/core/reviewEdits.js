/**
 * 초안 검토가 준 바꿀 곳(찾을 글 → 바꿀 글)을 본문에 적용한다.
 * 전에는 검토가 고친 본문 전체를 다시 썼다. 한두 줄을 고치려고 긴 문서를 두 번 써서, 실무 측정(2026-12-26 office)에서
 * 출력의 26%가 검토였고 수업 계획 하나에 65초가 걸렸다.
 */
import { applyEdits } from "./webApp.js";

const MAX_EDITS = 40;

/**
 * 고친 본문. edits가 없으면 content(전체 본문)를 그대로 쓴다. 자리를 찾지 못한 바꿀 곳은 건너뛴다.
 * @param {{ edits?: object[], content?: string }} data 검토 모델의 답
 * @param {{ whole?: boolean }} [options] whole이면 하나라도 못 찾았을 때 아무것도 바꾸지 않는다.
 * @returns {string} 바꾼 것이 없으면 "".
 */
export const reviewedText = (data, original, { whole = false } = {}) => {
  const given = (Array.isArray(data?.edits) ? data.edits : []).slice(0, MAX_EDITS);
  if (!given.length) return typeof data?.content === "string" ? data.content : "";
  // replace가 빠진 것은 지우라는 말이 아니라 잘못 적은 것이다.
  const edits = given.filter((one) => typeof one?.find === "string" && typeof one.replace === "string");
  const { html: text, applied, problems } = applyEdits(original, edits);
  if (!applied || (whole && (problems.length || edits.length < given.length))) return "";
  return text;
};
