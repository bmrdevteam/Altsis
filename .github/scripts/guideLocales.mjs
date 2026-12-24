/**
 * 안내 문서 언어판의 뒤처짐 판정. 자리·짝·머리 줄·지문의 규칙은 frontend/scripts/guideDocsBundle.js(묶음과 같은 한 곳)에 있고,
 * 여기는 그 묶음을 받아 문서마다 상태를 매긴다. 파일을 읽고 쓰는 일은 check-guide-locales.mjs가 한다.
 */
import bundle from "../../frontend/scripts/guideDocsBundle.js";

export const { GUIDE_LOCALES, SCREEN_EXTRA_DOCS, collectGuideDocs, guideSourceHash, readSourceMark, withSourceMark, localizedPath, sourcePath } = bundle;

/** 상태 이름(출력·--json에 그대로 쓴다). */
export const STATE_LABEL = {
  missing: "없음",
  current: "최신",
  stale: "뒤처짐",
  unstamped: "머리 줄 없음",
  orphan: "짝 없음",
};

/**
 * @param {ReturnType<typeof collectGuideDocs>} collected
 * @param {string} locale
 * @returns {Array<{ key: string, state: keyof typeof STATE_LABEL, sourceHash?: string, markHash?: string|null }>}
 *   missing: 그 언어판이 없다(한국어로 보인다 — 문제가 아니다). current: 머리의 지문이 지금 한국어와 같다.
 *   stale: 한국어가 그 뒤 바뀌었다. unstamped: 머리 줄이 없어 무엇을 보고 옮겼는지 모른다. orphan: 한국어 문서가 없다.
 */
export const guideLocaleRows = (collected, locale) => {
  const own = collected.localized?.[locale] || {};
  const marks = collected.marks?.[locale] || {};
  const rows = Object.keys(collected.docs)
    .sort()
    .map((key) => {
      if (own[key] === undefined) return { key, state: "missing" };
      const sourceHash = guideSourceHash(collected.docs[key]);
      const markHash = marks[key] ?? null;
      const state = !markHash ? "unstamped" : markHash === sourceHash ? "current" : "stale";
      return { key, state, sourceHash, markHash };
    });
  return [...rows, ...(collected.orphans?.[locale] || []).map((key) => ({ key, state: "orphan" }))];
};

export const countStates = (rows) => {
  const counts = Object.fromEntries(Object.keys(STATE_LABEL).map((state) => [state, 0]));
  for (const row of rows) counts[row.state] += 1;
  return counts;
};

/** 고쳐야 하는 상태(지금은 경고, --strict면 실패). 「없음」은 들어가지 않는다. */
export const needsWork = (row) => row.state === "stale" || row.state === "unstamped" || row.state === "orphan";

const HANGUL_RE = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/;

/**
 * 다른 언어 문서에 섞인 한글 줄(화면 이름·자료 이름을 따온 것일 수 있어 경고로만 알린다).
 * @param {string} text 파일 글 그대로(머리 줄 포함 — 줄 번호가 파일과 맞는다)
 * @returns {Array<{ line: number, text: string }>}
 */
export const hangulLines = (text) =>
  String(text || "")
    .split(/\r?\n/)
    .map((line, index) => ({ line: index + 1, text: line }))
    .filter((row) => HANGUL_RE.test(row.text));

export const summaryLine = (locale, rows) => {
  const counts = countStates(rows);
  const total = rows.filter((row) => row.state !== "orphan").length;
  return `안내 문서 ${locale}: 한국어 ${total}개 가운데 최신 ${counts.current} · 뒤처짐 ${counts.stale} · 머리 줄 없음 ${counts.unstamped} · 없음 ${counts.missing}, 짝 없는 ${locale} 문서 ${counts.orphan}`;
};
