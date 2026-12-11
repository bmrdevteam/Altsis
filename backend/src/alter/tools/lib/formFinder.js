/**
 * 사용자가 낼 수 있는 보드 양식 가운데 요청에 맞는 것을 고른다(신청서·기안·결석계).
 * 2026-12-11 측정: "현장체험학습 신청서 초안 써 줘"에 학교에 있는 양식을 찾지 않고 날짜·장소부터 물었다.
 * 낼 양식을 찾는 도구가 없었기 때문이다. 고르는 일은 순수 함수로 두고, 권한은 불러온 쪽이 정한다.
 */

import { searchWords, termWeights } from "../../core/searchTerms.js";

// 양식 제목에서 무엇을 내는지와 상관없는 말. 남기면 모든 신청서가 같은 점수를 받는다.
const FILING_WORDS = new Set(["초안", "기안", "작성", "제출", "결재", "올려", "양식", "서식", "문서", "부탁"]);

const fold = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();

/**
 * @param {Array<{ form: object, board: object }>} pairs 이미 권한을 거른 양식
 * @param {string} query 사용자 요청
 * @returns {{ kind: "one"|"many"|"none", pairs: Array }}
 */
export const pickFilingForms = (pairs, query) => {
  const list = Array.isArray(pairs) ? pairs : [];
  const exact = list.filter((pair) => fold(pair.form?.title) && fold(query).includes(fold(pair.form?.title)));
  if (exact.length === 1) return { kind: "one", pairs: exact };
  const titles = list.map((pair) => `${pair.form?.title || ""} ${pair.board?.name || ""}`);
  const words = searchWords(query).filter((word) => !FILING_WORDS.has(word.full));
  if (!words.length) return { kind: "none", pairs: [] };
  const weights = termWeights(words.map((word) => word.full).join(" "), titles);
  if (!weights.size) return { kind: "none", pairs: [] };
  const scored = list
    .map((pair, index) => {
      const title = fold(pair.form?.title);
      const board = fold(pair.board?.name);
      let score = 0;
      for (const [term, weight] of weights) {
        if (title.includes(term)) score += weight * 2;
        else if (board.includes(term)) score += weight;
      }
      return { pair, index, score };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  if (!scored.length) return { kind: "none", pairs: [] };
  const top = scored[0].score;
  // 가장 맞는 것과 거의 같은 점수면 함께 후보로 둔다(고르게 한다).
  const best = scored.filter((row) => row.score >= top * 0.8).map((row) => row.pair);
  return { kind: best.length === 1 ? "one" : "many", pairs: best.slice(0, 5) };
};

/** 양식을 쓰는 화면 경로(학교 접두어는 링크 칩이 붙인다). */
export const respondPath = (boardId, formId) =>
  `/boards/${encodeURIComponent(String(boardId))}?form=${encodeURIComponent(String(formId))}&mode=respond#활동`;
