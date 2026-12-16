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

/**
 * 쓰기 도구를 부르지 않고 저장을 마친 것처럼 답한 턴(#1482).
 * 「댓글 2개 달아 줘」→ 되묻기 →「알아서 정해 주세요」 턴에서 모델이 도구 없이 "댓글을 달았습니다. 내용: 확인했습니다."로
 * 답했고, 댓글은 저장되지 않았다(카드도 없었음). 저장은 쓰기 도구의 확인 카드로만 일어나므로, 이번 턴에 쓰기 도구를
 * 하나도 부르지 않았는데 "달았습니다·만들었습니다·저장했습니다"라고 하면 한 번 되돌린다. 앞 턴 카드가 한 일을 말하는
 * 문장(「앞서」「이미」「지난」)과 부정·카드 이야기는 넘어간다.
 */
const DONE_WRITE_WORDS = Object.freeze([
  "달았", "등록했", "올렸", "저장했", "만들었", "추가했", "바꿨", "바꾸었", "변경했", "삭제했", "지웠", "보냈", "공개했",
  "게시했", "남겼", "넣었", "고쳤", "수정했", "반영했", "덧붙였", "초대했", "승인했", "반려했", "옮겼",
]);
const DONE_TAILS = Object.freeze(["습니다", "어요", "아요"]);
// 남이 한 일을 전하는 문장(「김하늘 학생이 글을 올렸습니다」)도 넘어간다.
const EARLIER_WORDS = Object.freeze(["앞서", "이미", "지난", "아까", "앞카드", "앞단계", "앞에서", "카드", "못", "않", "없", "님이", "학생이", "께서"]);

/** 이번 턴에 한 것처럼 저장을 마쳤다고 말한 문장(앞에서부터 최대 2개). */
export const doneWriteClaims = (text) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((one) => one.trim())
    .filter((one) => {
      const flat = squash(one);
      const done = DONE_WRITE_WORDS.some((word) => DONE_TAILS.some((tail) => flat.includes(`${word}${tail}`)));
      return done && !EARLIER_WORDS.some((word) => flat.includes(word));
    })
    .slice(0, 2);

/**
 * 되돌릴 까닭. 없으면 빈 배열. 이번 턴에 도구를 하나라도 불렀으면 넘어간다: 쓰기 도구면 그 결과가 말하고,
 * 읽기 도구면 읽은 사실(남이 한 일)을 전하는 답일 수 있어서다. #1482처럼 도구 없이 끝낸 턴만 본다.
 * @returns {Array<{ tool: string, why: string }>}
 */
export const unbackedWrite = ({ text, called, byName }) => {
  const claims = doneWriteClaims(text);
  if (!claims.length) return [];
  if ([...(called || [])].some((name) => byName?.has(name))) return [];
  const quoted = claims.map((one) => `"${one.slice(0, 60)}"`).join(", ");
  return [
    {
      tool: "알맞은 쓰기 도구",
      why: `이번 턴에 쓰기 도구를 부르지 않아 아무것도 저장되지 않았는데 답의 다음 문장은 저장을 마친 것처럼 말합니다: ${quoted}. 이번 요청이 쓰기면 그 쓰기 도구를 불러 확인 카드를 내고(처음 요청의 개수·대상 그대로), 앞 턴 카드가 한 일이면 「앞서」로 밝혀 답을 고쳐 쓰세요. 쓸 도구가 없으면 저장하지 않았다고 답하세요`,
    },
  ];
};
