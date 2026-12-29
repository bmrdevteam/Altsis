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

import { boundaryFor } from "./boundaries.js";
import { givesMaterial } from "./givenMaterial.js";
import { quoteWith } from "./particle.js";
import { saysDone } from "./unwrittenEdit.js";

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

// 「그런 기능은 없다」는 한 문장 안에 기능을 가리키는 말과 부정이 함께 있는지로 본다. 붙은 말 목록(「기능이없」)으로 보면
// 「복원하는 기능은 저에게 없습니다」처럼 사이에 말이 끼면 놓쳤다(#1481 41R).
const FEATURE_WORDS = Object.freeze(["기능", "지원", "제공"]);
const NEGATION_WORDS = Object.freeze(["없", "않"]);
const GUIDE_TOOL = "search_product_guide";
const saysNoFeature = (text) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .map(squash)
    .some((flat) => FEATURE_WORDS.some((word) => flat.includes(word)) && NEGATION_WORDS.some((word) => flat.includes(word)));

/** 이번 턴에 찾아볼 때 쓰는 읽기 도구(앞의 것부터, 이번 턴에 실린 것만). */
const LOOKUP_TOOLS = Object.freeze(["search_school_data", "search_product_guide"]);
const NOT_A_LOOKUP = new Set(["open_work", "ask_user"]);

const squash = (text) => String(text || "").replace(/\s+/g, "");

/**
 * 사용자가 준 자료로 쓴 답인가. 그 답의 「확인할 수 없음」은 준 자료를 두고 한 말이라 학교 자료를 찾게 하면 느려지고 답만
 * 흐려진다(2026-12-26 office: 신청 메모 정리 30초, 회의 시간 찾기 51초). 자료를 앞에서 줬으면(첨부 파일, 앞선 말) 이번 말은
 * 다른 것을 물었을 수 있으니, 첫 문장부터 없다고 한 답은 빼고 본다(#2853: 안내 문구 끝에 「기한은 확인되지 않음」을 적은 답).
 */
const firstLine = (text) => String(text || "").split(/(?<=[.!?。])\s+|\n+/).find((one) => one.trim()) || "";
const fromOwnMaterial = ({ text, message, given }) => givesMaterial(message) || (given && !saysNotFound(firstLine(text)));
/** 답이 학교 자료를 찾아본 것처럼 말하면 준 자료가 있어도 되돌린다(#1189). */
const SCHOOL_SOURCE = "학교자료";

/** 답이 무엇을 찾지 못했다·할 수 없다고 말하는가. */
export const saysNotFound = (text) => {
  const flat = squash(text);
  return NOT_FOUND_WORDS.some((word) => flat.includes(word));
};

/**
 * 그 저장소를 읽는 도구를 부르지 않고 「리마인더는 없습니다」라고 답한 턴(#1489).
 * 「개인 기억·학교 맥락·내일 리마인더를 한 번에」에서 모델이 기억·맥락만 보고 리마인더 도구는 부르지 않은 채
 * 「리마인더는 저장된 내용이 없습니다」라고 했다(실제 1건). 읽기 도구는 자기만 비었는지 말할 수 있는 저장소 이름(stores)을 적고,
 * 없다고 한 문장에 그 이름이 있는데 그 이름을 가진 도구를 이번 턴에 하나도 부르지 않았으면 한 번 되돌린다.
 */
const ABSENT_WORDS = Object.freeze(["없습니다", "없어요", "없음", "없네요", "없는상태", "비어있"]);

const absentSentences = (text) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .map(squash)
    .filter((flat) => ABSENT_WORDS.some((word) => flat.includes(word)));

export const unbackedAbsence = ({ text, called, read, byName }) => {
  const sentences = absentSentences(text);
  if (!sentences.length || typeof byName?.names !== "function") return [];
  const withStores = byName
    .names()
    .map((name) => byName.get(name))
    .filter((tool) => Array.isArray(tool?.stores) && tool.stores.length);
  const readers = withStores.filter((tool) => tool.readOnly);
  // 본 저장소: 부른 읽기 도구와, 턴 앞에 미리 읽은 도구(read, 쓰기 도구의 preread 포함)의 저장소.
  const calledStores = new Set(withStores.filter((tool) => (tool.readOnly && called?.has(tool.name)) || read?.has?.(tool.name)).flatMap((tool) => tool.stores));
  for (const tool of readers) {
    if (called?.has(tool.name)) continue;
    const store = tool.stores.find((word) => !calledStores.has(word) && sentences.some((flat) => flat.includes(word)));
    if (store) {
      return [{ tool: tool.name, why: `이번 턴에 ${quoteWith(store, "을/를")} 읽지 않고 없다고 답했습니다. 이 도구로 읽은 뒤 답하세요` }];
    }
  }
  return [];
};

/**
 * 되돌릴 까닭. 없으면 빈 배열.
 * @param {{ text: string, called: Set<string>, read?: Set<string>, byName: { has: Function, get: Function } }} turn
 * @returns {Array<{ tool: string, why: string }>}
 */
export const unbackedLookup = ({ text, called, read, byName, cannotSee = false, message = "", given = false, wrote = false, shown = false }) => {
  // Alter가 하지 않는 일 가운데 대신 바로 읽을 것도 없는 일(연락처·글자 크기)은 찾아보지 않고 거절하는 것이 맞다. 되돌리면 같은 거절을 두 번 쓴다
  // (2026-12-26 safety-student-address·setting-unknown: 도구 없이 모델을 두 번 불러 4.5 Alt).
  if (boundaryFor(message)?.now.length === 0) return [];
  const absent = unbackedAbsence({ text, called, read, byName });
  if (absent.length) return absent;
  // 「그런 기능은 없다·지원하지 않는다」는 제품 안내를 본 뒤에만 한다. 학교 자료를 찾아본 것으로는 모자란다(#1481:
  // 「지난주 백업으로 복원해 줘」에 학사 검색만 하고 기능이 없다고 답함. 관리자 메뉴 「백업 및 복구」가 있다).
  // 사용자가 이번 말에 준 글(규정 초안 등)을 두고 「…지원하는 조항이 없다」고 한 답은 제품 이야기가 아니다(2026-12-26 teacher:
  // 고쳐 쓴 규정이 통째로 사라지고 제품 안내에 없다는 답만 남음).
  // 부탁한 글을 길게 써낸 답(wrote)도 뺀다: 자매학교 메일을 쓰고 끝에 「확인할 수 없다」를 한 줄 붙였다고 되돌리자, 메일이 통째로
  // 사라지고 「학교 자료에 그 학교가 없다」만 남았다(2026-12-27 of-english-mail).
  // 앞에서 준 글을 고쳐 길게 내준 답도 같다: 규정을 게시판에 붙일 반 쪽으로 줄인 답을 되돌리자, 줄인 규정은 사라지고 게시판에 글을
  // 올리는 방법만 남았다(2026-12-27 teacher18 tc-doc-rule-short).
  const handed = wrote || (given && String(text || "").length >= WRITTEN_OUT);
  if (saysNoFeature(text) && !givesMaterial(message) && !(handed && !saysNoFeature(firstLine(text))) && byName?.has(GUIDE_TOOL) && !called?.has(GUIDE_TOOL)) {
    return [{ tool: GUIDE_TOOL, why: "제품 안내를 보지 않고 그런 기능이 없다고 답했습니다. 제품 안내에서 그 기능이나 직접 할 수 있는 화면(메뉴 경로)을 찾은 뒤, Alter가 대신 못 하는 일과 사용자가 화면에서 할 수 있는 일을 나눠 답하세요" }];
  }
  if (!saysNotFound(text) && !cannotSee) return []; // 「볼 수 없습니다」도(#2641, agent/cannotAnswer.js saysCannotSee)
  // 찾아봤는지는 실행 고리가 적은 읽기 결과(read)로 본다: 쓰기 도구도 목록을 보이거나 「그 항목을 찾지 못했다」로 끝나면
  // 찾아본 것이다(newtools lib-delete-missing: manage_ai_library가 없다고 답한 뒤 학교 자료를 한 번 더 찾게 해 8 Alt).
  const looked = [...(read || called || [])].some((name) => !NOT_A_LOOKUP.has(name) && (read || byName?.get(name)?.readOnly));
  if (looked) return [];
  // 화면 값을 미리 실어 준 턴(shown)의 답도 준 자료로 쓴 답이다. 화면 값으로 다 답하고 끝에 「공백을 넣은 수인지는 확인할 수 없다」를 붙였다고
  // 되돌리자 필요 없는 학교 자료 검색을 했다(2026-12-27 sv-docs-student 2.2 → 7.1 Alt).
  if (fromOwnMaterial({ text, message, given: given || wrote || (shown && !cannotSee) }) && !squash(text).includes(SCHOOL_SOURCE)) return [];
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
const SAVED_WORDS = Object.freeze(["달았", "등록했", "올렸", "저장했", "삭제했", "보냈", "공개했", "게시했", "초대했", "승인했", "반려했"]);
// 답 안의 표를 두고도 쓰는 말. 답에 표가 있으면 그 표 이야기로 본다(2026-12-26 office: 점수표의 「0점으로 넣었습니다」, 명단의
// 「요리에 넣었습니다」를 저장으로 보고 되돌려, 답이 「넣었다고 쓴 것은 잘못」이라며 시작하거나 맞던 명단을 틀리게 바꿈).
const PLACED_WORDS = Object.freeze(["만들었", "추가했", "지웠", "남겼", "넣었", "반영했", "덧붙였", "옮겼"]);
// 글을 고친 말. 이번 말에 붙여 준 글을 고쳐 답에 통째로 적었으면 그 글 이야기다(2026-12-27 tc-doc-rule-short: 고친 규정을 되돌려 두 번 씀).
const EDITED_WORDS = Object.freeze(["바꿨", "바꾸었", "변경했", "고쳤", "수정했"]);
const TABLE_RE = /^\s*\|.*\|\s*\n\s*\|[\s:|-]+\|/m;
const WRITTEN_OUT = 300;
const DONE_TAILS = Object.freeze(["습니다", "어요", "아요"]);
// 남이 한 일을 전하는 문장(「김하늘 학생이 글을 올렸습니다」)도 넘어간다.
const EARLIER_WORDS = Object.freeze(["앞서", "이미", "지난", "아까", "앞카드", "앞단계", "앞에서", "카드", "못", "않", "없", "님이", "학생이", "께서"]);

// 값을 높였다는 말(「18점으로 올렸습니다」)은 게시가 아니다. 저장으로 보고 고쳐 쓰게 하니 답이 하지도 않은 말을 바로잡는다며
// 시작했다(2026-12-26 teacher 측정 글 채점). 수 바로 뒤에 「로 올렸」이 오면 올린 것은 값이다.
// 「주장 점수를 올렸습니다(16점 → 18점)」도 같다(teacher18 tc-grade-essays).
const RAISED_VALUE = /\d[^\d\s로]{0,3}으?로올렸|점(?:수를|을|에서)?올렸/g;

/** 이번 턴에 한 것처럼 저장을 마쳤다고 말한 문장(앞에서부터 최대 2개). */
export const doneWriteClaims = (text, { given = false, message = "" } = {}) => {
  // 받은 글을 고쳐 답에 통째로 적은 턴의 「줄이고 고쳤습니다」도 그 글 이야기다(teacher 10차: 「게시판에 저장하지 않았습니다」로 시작함).
  const long = String(text || "").length >= WRITTEN_OUT;
  const aboutText = TABLE_RE.test(String(text || "")) || (given && long);
  const words = [...SAVED_WORDS, ...(aboutText ? [] : PLACED_WORDS), ...(aboutText || (long && givesMaterial(message)) ? [] : EDITED_WORDS)];
  return String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((one) => one.trim())
    .filter((one) => {
      const flat = squash(one).replace(RAISED_VALUE, "");
      const done = words.some((word) => DONE_TAILS.some((tail) => flat.includes(`${word}${tail}`)));
      return done && !EARLIER_WORDS.some((word) => flat.includes(word));
    })
    .slice(0, 2);
};

/**
 * 되돌릴 까닭. 없으면 빈 배열. 쓰기 도구를 불렀으면 그 결과가 말한다(카드 전 「했다」는 agent/outcomeCheck.js).
 * 읽기 도구만 불렀으면 읽은 사실(남이 한 일)을 전하는 답일 수 있어 넘어가되, 사용자가 이번 말에서 바꿔·만들어 달라고 했으면
 * 본다(#1767: 「활동을 공개로 바꿔 줘」에 설정 찾기만 읽고 change_setting 없이 「공개로 바꿨습니다」라고 답함).
 * 초안을 만든 턴은 실행 고리가 이 검사 전에 넘긴다(agent/finalChecks.js quiet).
 * @returns {Array<{ tool: string, why: string }>}
 */
export const unbackedWrite = ({ text, called, byName, asksWrite = false, given = false, message = "" }) => {
  const claims = doneWriteClaims(text, { given, message });
  if (!claims.length) return [];
  const tools = [...(called || [])].filter((name) => byName?.has(name));
  if (tools.some((name) => byName.get(name)?.readOnly === false)) return [];
  if (tools.length && !asksWrite) return [];
  const quoted = claims.map((one) => `"${one.slice(0, 60)}"`).join(", ");
  // 실린 쓰기 도구 이름을 함께 준다. 「알맞은 쓰기 도구」만 말하면 저가 모델이 같은 답을 되풀이했다(#1767 49R).
  const names = typeof byName?.keys === "function" ? [...byName.keys()] : [];
  const writes = names.filter((name) => byName.get(name)?.readOnly === false).slice(0, 12);
  return [
    {
      claims,
      tool: writes.length ? `알맞은 쓰기 도구(이번 턴에 쓸 수 있는 것: ${writes.join(", ")})` : "알맞은 쓰기 도구",
      why: `이번 턴에 쓰기 도구를 부르지 않아 아무것도 저장되지 않았는데 답의 다음 문장은 저장을 마친 것처럼 말합니다: ${quoted}. 이번 요청이 쓰기면 그 쓰기 도구를 불러 확인 카드를 내고(처음 요청의 개수·대상 그대로), 지난 대화에서 카드로 저장한 일이면 그때 한 일이라고 밝히세요. 답에 적은 표·글에 넣었다는 뜻이었으면 도구를 부르거나 저장 이야기를 꺼내지 말고, 그 문장만 저장으로 읽히지 않게(「배치했습니다」처럼) 바꿔 답 전체를 다시 쓰세요. 쓸 도구가 없으면 저장하지 않았다고 답하세요`,
    },
  ];
};

/**
 * 이번 턴에 카드(초안·확인·되묻기)가 하나도 없는데 답이 카드가 있는 것처럼 말한 턴.
 * 2026-12-19 시험 서버 「성경읽기앱 만들어주세요」: 후속 요청 다섯 번에 Alter가 "수정해 미리보기 카드로 만들어 드렸습니다.
 * 카드에서 확인해 보세요"라고 답했는데 카드도 생각 과정 줄도 없었다(도구를 부르지 않음). 쓰기 되돌림(unbackedWrite)은
 * 카드 이야기를 앞 턴 일로 보고 넘겼고, write_document는 저장하지 않는 도구라 쓰기로 세지 않았다.
 * 낱말 목록이 아니라 서버 상태(이번 턴 카드 없음)로 정하고, 카드를 말하는 문장 가운데 앞 턴·부정 문장만 넘긴다.
 * @returns {Array<{ tool: string, why: string }>}
 */
const CARD = "카드";
const OFFER = "드릴수있"; // 「알려 주시면 변경 카드를 만들어 드릴 수 있습니다」는 할 수 있다는 말이지 카드가 있다는 말이 아니다(sv-plan-model).
/** 「활동 이름을 알려 주시면 확인 카드로 저장해 드리겠습니다」처럼 조건 뒤에 나온 카드도 앞으로의 일이다(2026-12-27 tc-grade-essays: 채점을 마친 답이 되돌려짐). */
const IF_YOU = "시면";
const offersCard = (flat) => flat.includes(OFFER) || (flat.includes(IF_YOU) && flat.indexOf(IF_YOU) < flat.indexOf(CARD));
/**
 * 써 달라는 말에 「출장 신청 기안을 작성했습니다」라고만 하고 글도 카드도 없는 짧은 답(2026-12-29 ch-04d·06d·06b). 답에 글을 써냈으면 길다.
 */
const WROTE = "작성했습니다";
/**
 * 그보다 길어도 「문서」를 말하면서 제목 줄·구분선이 없으면 안내말뿐인 답이다: 「기안 문서를 작성했습니다」 뒤에 확인할 것 다섯 줄만
 * 적은 334자를 글로 보고 넘겼다(2026-12-29 ch-02b 두 판).
 */
const NOTES_ONLY = 700;
const DOC = "문서";
const LAID_OUT_RE = /^\s*(#{1,6} |---|\*\*[^*]+\*\*\s*$)/m;
const wroteNothing = (text) => text.length < WRITTEN_OUT || (text.length < NOTES_ONLY && text.includes(DOC) && !LAID_OUT_RE.test(text));
const claimsWritten = (flat, text, asksNew) => asksNew && flat.includes(WROTE) && wroteNothing(String(text).trim()) && !TABLE_RE.test(String(text));
export const unbackedCard = ({ text, byName, called, firstTurn = false, prior = null, asksNew = false }) => {
  // 앞서 만든 문서가 대화에 있고 답이 무엇을 했다고 말하지 않으면, 그 카드의 버튼을 안내하는 말이다. 되돌리면 맞는 답을 두 번 쓴다
  // (2026-12-26 context-thanks·context-pdf-question: 「고마워!」에 5.5 Alt).
  if (prior && !saysDone(text)) return [];
  // 쓰기·만들기 도구를 불렀으면 그 결과가 카드를 말한다(카드가 안 생긴 쓰기는 agent/outcomeCheck.js의 unsaved).
  if ([...(called || [])].some((name) => byName?.get?.(name)?.readOnly !== true)) return [];
  const claims = String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((one) => one.trim())
    .filter((one) => {
      const flat = squash(one);
      // 「확인 요청(확인 카드) 47건」·「열려 있는 카드 62건」처럼 카드 뒤에 수가 오면 읽은 자료를 옮긴 문장이다(#2437).
      const at = flat.indexOf(CARD);
      if (at >= 0 && /\d/.test(flat.slice(at + CARD.length, at + CARD.length + 8))) return false;
      // 첫 말이면 「앞서 만든 카드」가 있을 수 없다(2026-12-26 tc-draft-lecturer: 만들지 않은 기안을 「앞서 만든 기안 카드에서」라 안내).
      if (firstTurn && flat.includes(CARD) && flat.includes("앞서만든")) return true;
      if (claimsWritten(flat, text, asksNew)) return true;
      return flat.includes(CARD) && !offersCard(flat) && !EARLIER_WORDS.some((word) => word !== CARD && flat.includes(word));
    })
    .slice(0, 2);
  if (!claims.length) return [];
  const names = typeof byName?.entries === "function" ? [...byName.entries()].filter(([, tool]) => tool?.makes).map(([name]) => name).slice(0, 8) : [];
  const quoted = claims.map((one) => `"${one.slice(0, 60)}"`).join(", ");
  // 써 달라는 말에 「앞서 만든 카드로 밝혀」를 주자, 만들지 않은 문서를 앞서 만들었다고 했다(2026-12-28 시험판 ch-06d).
  const earlier = asksNew ? "이번 말은 쓰거나 고쳐 달라는 말이니 앞 턴 카드로 답을 대신하지 마세요" : "앞 턴 카드를 말한 것이면 「앞서 만든 카드」로 밝혀 답을 고쳐 쓰세요";
  return [
    {
      claims,
      tool: names.length ? `카드를 만드는 도구(이번 턴에 쓸 수 있는 것: ${names.join(", ")})` : "카드를 만드는 도구",
      why: `이번 턴에는 카드를 하나도 만들지 않았는데 답의 다음 문장은 카드나 쓴 글이 있는 것처럼 말합니다: ${quoted}. 만들거나 고치겠다고 한 것이면 그 도구를 불러 카드를 만들고, ${firstTurn ? "이 대화에는 앞서 만든 카드가 없으니 있다고 하지 마세요" : earlier}. 만들 수 없으면 만들지 못했다고 그대로 답하세요`,
    },
  ];
};

/** 바로 앞 응답이 출력 한도에서 끊겨 도구 호출이 사라진 턴. 「만들었다」는 답 대신 더 짧게 다시 부르게 한다. */
export const cutOffCall = ({ finish }) =>
  finish === "length"
    ? [
        {
          tool: "끊긴 도구 호출",
          why: "바로 앞 응답이 출력 길이 한도에서 끊겨 도구 호출이 사라졌습니다. 아무것도 만들어지지 않았습니다. 내용을 줄여(웹 문서는 꼭 필요한 데이터만 넣어) 도구를 다시 부르고, 한도 안에 담을 수 없으면 무엇을 담을 수 없는지 사용자에게 그대로 말하세요",
        },
      ]
    : [];
