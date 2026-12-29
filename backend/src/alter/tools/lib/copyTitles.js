/**
 * 복사본 제목(「원래 이름 (복사)」). 활동·보드를 복제하면 이름 끝에 (복사)가 붙는다(services/altFormClone.js 등).
 * 사람이 원래 이름으로 부르면 원본을 가리킨다. 이름이 원본과 복사본에 함께 맞는다고 되물으면
 * 「광합성 퀴즈 채점 기준 알려 줘」에 원본과 「(복사)」 중 어느 것인지 물었다(2026-12-12 재측정 quiz-grading-setup).
 */

const COPY_SUFFIX_RE = /\s*[(（]\s*(복사|사본|copy)\s*\d*\s*[)）]\s*$/i;
const fold = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();

/** 제목 끝의 (복사)를 모두 걷는다. */
export const stripCopyMarks = (title) => {
  let text = String(title || "").trim();
  while (COPY_SUFFIX_RE.test(text)) text = text.replace(COPY_SUFFIX_RE, "").trim();
  return text;
};

export const isCopyTitle = (title) => COPY_SUFFIX_RE.test(String(title || "").trim());

/**
 * 맞은 것이 원본 하나와 그 복사본뿐이면 원본과 복사본을 나눠 준다. 아니면 null.
 * @template T
 * @param {T[]} rows
 * @param {(row: T) => string} titleOf
 * @returns {{ original: T, copies: T[] } | null}
 */
export const originalAmongCopies = (rows, titleOf) => {
  const list = Array.isArray(rows) ? rows : [];
  if (list.length < 2) return null;
  const originals = list.filter((row) => !isCopyTitle(titleOf(row)));
  if (originals.length !== 1) return null;
  const base = fold(titleOf(originals[0]));
  const copies = list.filter((row) => row !== originals[0]);
  if (!copies.every((row) => fold(stripCopyMarks(titleOf(row))) === base)) return null;
  return { original: originals[0], copies };
};
