/**
 * 초안 검토가 준 바꿀 곳(찾을 글 → 바꿀 글)을 본문에 적용한다.
 * 전에는 검토가 고친 본문 전체를 다시 썼다. 한두 줄을 고치려고 긴 문서를 두 번 써서, 실무 측정(2026-12-26 office)에서
 * 출력의 26%가 검토였고 수업 계획 하나에 65초가 걸렸다.
 */
import { applyEdits } from "./webApp.js";

const MAX_EDITS = 40;

const LINE_MIN = 12;
const REPEATED_MIN = 3;
const longLines = (text) => String(text || "").split("\n").map((line) => line.trim()).filter((line) => line.length >= LINE_MIN);

/**
 * 바꿀 글에 찾은 자리 밖의 줄까지 다시 적었는가. 제목 한 줄을 찾아 놓고 바꿀 글에 문서 전체를 적어, 그대로 끼우니
 * 새 판 뒤에 옛 판이 이어진 회의록이 나갔다(2026-12-26 teacher 8차 측정 tc-doc-minutes).
 * @returns {"" | "part" | "all"} 문서의 반 넘게 다시 적었으면 all(바꿀 글이 곧 고친 전체 본문이다).
 */
const rewrites = (original, { find, replace }) => {
  const outside = new Set(longLines(original.replace(find, "")));
  const lines = longLines(replace);
  const repeated = new Set(lines.filter((line) => outside.has(line)));
  if (repeated.size < REPEATED_MIN || repeated.size * 2 < lines.length) return "";
  return repeated.size * 2 >= outside.size ? "all" : "part";
};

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
  const rewritten = edits.find((one) => rewrites(original, one) === "all");
  if (rewritten) return rewritten.replace;
  const { html: text, applied, problems } = applyEdits(original, edits.filter((one) => !rewrites(original, one)));
  if (!applied || (whole && (problems.length || edits.length < given.length))) return "";
  return text;
};
