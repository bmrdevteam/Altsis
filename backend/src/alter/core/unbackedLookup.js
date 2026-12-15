/**
 * 찾아보지 않고 "찾지 못했다·안내할 수 없다"고 답한 턴(#1189 13라운드).
 *
 * 보드 화면에서 "Altsis 개발팀 보드 주소를 알려 줘"에 모델이 도구를 하나도 부르지 않고
 * "학교 자료와 제품 안내에서 찾지 못했습니다"라고 검색한 것처럼 답했다. 같은 턴에 보드 목록 요청에는
 * "조회할 수 있는 도구가 없다"고 했지만 학교 자료 검색(search_school_data)이 보드 목록과 주소를 준다.
 * 없다·못 한다는 답은 실제로 찾아본 뒤에만 한다: 이번 턴에 읽기 도구를 하나도 부르지 않았으면 실행 고리가
 * 한 번 되돌려 찾아보게 한다(mustRead와 같은 길). 찾아본 뒤에도 없으면 그 답은 그대로 간다.
 * 정규식 대신 낱말 목록으로 본다(띄어쓰기를 지우고 찾는다).
 */

const NOT_FOUND_WORDS = Object.freeze([
  "찾지못",
  "찾을수없",
  "도구가없",
  "드릴수없",
  "조회할수없",
  "조회되지않",
  "확인할수없",
  "확인되지않",
  "제공되지않",
  "알수없",
  "기능이없",
  "지원하지않",
]);

/** 이번 턴에 찾아볼 때 쓰는 읽기 도구(앞의 것부터, 이번 턴에 실린 것만). */
const LOOKUP_TOOLS = Object.freeze(["search_school_data", "search_product_guide"]);
const NOT_A_LOOKUP = new Set(["open_work", "ask_user"]);

const squash = (text) => String(text || "").replace(/\s+/g, "");

/** 답이 무엇을 찾지 못했다·할 수 없다고 말하는가. */
export const saysNotFound = (text) => {
  const flat = squash(text);
  return NOT_FOUND_WORDS.some((word) => flat.includes(word));
};

/**
 * 되돌릴 까닭. 없으면 빈 배열.
 * @param {{ text: string, called: Set<string>, byName: { has: Function, get: Function } }} turn
 * @returns {Array<{ tool: string, why: string }>}
 */
export const unbackedLookup = ({ text, called, byName }) => {
  if (!saysNotFound(text)) return [];
  const looked = [...(called || [])].some((name) => !NOT_A_LOOKUP.has(name) && byName?.get(name)?.readOnly);
  if (looked) return [];
  const tool = LOOKUP_TOOLS.find((name) => byName?.has(name));
  if (!tool) return [];
  return [{ tool, why: "이번 턴에 아무것도 찾아보지 않고 없다·할 수 없다고 답했습니다. 실제로 찾아본 뒤, 없으면 어디서 무엇을 찾았는지 밝혀 답하세요" }];
};
