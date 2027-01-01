/**
 * 사용자가 낼 수 있는 보드 양식 가운데 요청에 맞는 것을 고른다(신청서·기안·결석계).
 * 2026-12-11 측정: "현장체험학습 신청서 초안 써 줘"에 학교에 있는 양식을 찾지 않고 날짜·장소부터 물었다.
 * 낼 양식을 찾는 도구가 없었기 때문이다. 고르는 일은 순수 함수로 두고, 권한은 불러온 쪽이 정한다.
 */

import { searchWords, termWeights } from "../../core/searchTerms.js";

// 무엇을 내는지가 아니라 "내는 글의 꼴"이나 요청 동작을 뜻하는 말. 이것만 맞은 양식은 맞는 양식이 아니다.
// 2026-12-11 3차 측정: "현장체험학습 신청서"에 '신청'만 겹치는 컴퓨터·강의실 신청 양식 5개를 후보로 냈다.
// 「운영 계획 3단계」의 「계획」만 겹친 학생 활동 「모둠 자료 조사 계획서」에 도서관 공모 신청서를 냈다(2027-01-01 mixB39).
const KIND_RE = /^(신청|기안|품의|서식|양식|보고|계획|프로그램|초안|작성|제출|결재|올려|부탁|문서|싶|해야|하고|내야|내려)/;

const fold = (value) => String(value || "").replace(/\s+/g, "").toLowerCase();

/**
 * @param {Array<{ form: object, board: object }>} pairs 이미 권한을 거른 양식
 * @param {string} query 사용자 요청
 * @param {{ byTitle?: boolean }} [how] byTitle이면 보드 이름만 맞은 양식은 고르지 않는다
 * @returns {{ kind: "one"|"many"|"none"|"vague", pairs: Array }}
 */
export const pickFilingForms = (pairs, query, { byTitle = false } = {}) => {
  const list = Array.isArray(pairs) ? pairs : [];
  const exact = list.filter((pair) => fold(pair.form?.title) && fold(query).includes(fold(pair.form?.title)));
  if (exact.length === 1) return { kind: "one", pairs: exact };
  const titles = list.map((pair) => `${pair.form?.title || ""} ${pair.board?.name || ""}`);
  // 주제 낱말(현장체험학습, 조퇴, 강의실)이 제목·보드 이름에 있어야 맞는 양식이다.
  const words = searchWords(query).filter((word) => !KIND_RE.test(word.full));
  // "신청서 써 줘"처럼 무엇을 내는지 없는 말은 고를 수 없다(되물어야 한다).
  if (!words.length) return { kind: "vague", pairs: [] };
  const weights = termWeights(words.map((word) => word.full).join(" "), titles);
  if (!weights.size) return { kind: "none", pairs: [] };
  const scored = list
    .map((pair, index) => {
      const title = fold(pair.form?.title);
      const board = fold(pair.board?.name);
      let score = 0;
      for (const [term, weight] of weights) {
        if (title.includes(term)) score += weight * 2;
        else if (!byTitle && board.includes(term)) score += weight;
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

const TITLE_MIN = 4;
/**
 * 말할 때 쓰는 이름들: 제목과, 제목에 이름이 든 고르기 칸의 보기로 바꾼 제목. 양식은 「특별실 사용 신청」인데 말은 「시청각실 사용 신청해 줘」라
 * 양식이 있는데도 못 찾아 에이전트가 찾았다(2026-12-30 rq-room 14 Alt).
 */
const spokenTitles = (form) => {
  const title = fold(form?.title);
  const picks = (form?.fields || []).filter((field) => Array.isArray(field?.options) && fold(field.label) && title.includes(fold(field.label)));
  return [title, ...picks.flatMap((field) => field.options.map((option) => fold(typeof option === "string" ? option : option?.label)).filter(Boolean).map((option) => title.replace(fold(field.label), option)))];
};
const saidTitle = (form, said) => Math.max(0, ...spokenTitles(form).filter((title) => title.length >= TITLE_MIN && said.includes(title)).map((title) => title.length));

/** 말에 제목이 그대로 든 양식 하나. 「출장 신청서」와 「출장 신청서(해외)」가 다 맞으면 긴 이름이다. 같은 이름이 둘이면 고르지 않는다. */
export const namedForm = (pairs, text) => {
  const said = fold(text);
  const hits = (pairs || []).map((pair) => ({ pair, size: saidTitle(pair.form, said) })).filter((hit) => hit.size);
  const longest = Math.max(0, ...hits.map((hit) => hit.size));
  const best = hits.filter((hit) => hit.size === longest).map((hit) => hit.pair);
  return best.length === 1 ? best[0] : null;
};

export { respondPath } from "./screenPaths.js";
