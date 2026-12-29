/**
 * 앞 문서를 고쳐 달라는 턴인데 문서는 그대로 두고 고쳤다고 답한 것(#2979). No domain imports outside core.
 *
 * 「예시 답안을 문서 끝에 표로 붙여 줘」에 「표로 추가해 다시 작성했습니다」라고 답했지만 새 문서는 없었다. 저장했다는 말
 * 목록(unbackedLookup.js)에 「작성했」이 없었고, 문서 도구는 저장하지 않으므로 쓰기 도구로 세지도 않는다. 낱말을 더하지 않고
 * 서버가 아는 사실로 본다: 앞 문서가 있고, 이번 말이 그 문서를 고치라는 말이고, 이번 턴에 나온 문서가 없다.
 * 그 턴의 답이 「…했습니다」로 끝낸 일을 말하면 고쳤다는 말로 본다. 되묻는 답과 못 했다는 문장은 뺀다.
 */
import { pointsIntoDoc } from "./draftEdit.js";
import { QUOTED_MARK } from "./editTruth.js";
import { quoteWith } from "./particle.js";

const POLITE_END = "습니다";
const HAVE = "있";
const WILL = "겠";
const CANNOT = "못";
const NOT = "않";
const NONE = "없";
const EARLIER = "앞서";
const HANGUL_START = 0xac00;
const FINALS = 28;
const PAST_FINAL = 20; // 받침 ㅆ
const DOC_TOOL = "write_document";

const pastSyllable = (char) => {
  const code = String(char || "").charCodeAt(0) - HANGUL_START;
  return code >= 0 && code <= 11171 && code % FINALS === PAST_FINAL && char !== HAVE && char !== WILL;
};
const POLITE_SHORT = "어요";
const TAIL_WORDS = 2;
/**
 * 끝맺음이 부정인가(「고치지 못했습니다」·「바꾸지 않았습니다」·「달라진 곳은 없었습니다」). 문장 앞쪽의 부정은 까닭일 뿐이다:
 * 「설문을 하지 않았으므로 그 사정을 적은 문단을 넣었습니다」를 못 했다는 말로 읽어, 고치지 않은 문서를 고쳤다고 답했다(2026-12-29 ch-07c).
 */
const deniesAtEnd = (sentence) => {
  const tail = sentence.split(" ").slice(-TAIL_WORDS).join(" ");
  return [CANNOT, NOT, NONE].some((word) => tail.includes(word));
};
/** 「…했습니다」처럼 끝낸 일을 말한 문장. */
const pastSentences = (text, ends = [POLITE_END]) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((one) => one.trim())
    .filter((one) => !deniesAtEnd(one) && !one.includes(EARLIER) && ends.some((end) => one.split(end).slice(0, -1).some((part) => pastSyllable(part.slice(-1)))));
/** 답이 끝낸 일을 하나라도 말하는가(「만들어 드렸습니다」·「넣었어요」). */
export const saysDone = (text) => pastSentences(text, [POLITE_END, POLITE_SHORT]).length > 0;

const DOC = "문서";
/**
 * 사용자 말에 고칠 곳이 안 드러나도 답 스스로 문서를 고쳤다고 한 문장. 「그날은 빼고 뒤로 밀어 줘」에 「문서의 차시 표와 제목에
 * 날짜를 반영했고…」라고 했지만 문서는 앞 턴 그대로였다(2026-12-28 chain ch-15a).
 */
const KEPT = "그대로 두었";
/** 문서를 제 이름으로 부르는 말. 「급식 재료 구입 품의서(안)」이면 「품의서」. 「품의서의 금액을 고쳐 두었습니다」를 「문서」가 없다고 놓쳤다(2026-12-29 ch-01c). */
const nameOf = (title) => (String(title || "").replace(/\([^)]*\)/g, " ").match(/\p{L}+/gu) || []).filter((word, at, all) => at === all.length - 1 && word.length > 2)[0];
const editsSaidOfDoc = (text, title) => {
  const names = [DOC, nameOf(title)].filter(Boolean);
  return pastSentences(text).filter((one) => names.some((name) => one.includes(name)) && !one.includes(KEPT));
};

/**
 * 고치지 않고 고쳤다고 말한 문장(최대 2개). 이번 턴에 문서나 카드가 나왔으면 부르지 않는다.
 * @param {{ text: string, message: string, prior: { title: string, content: string }|null }} turn
 */
export const unwrittenEditClaims = ({ text, message, prior }) =>
  prior && !String(text || "").includes("?") ? (pointsIntoDoc(message, prior) ? pastSentences(text).filter((one) => !one.includes(KEPT)) : editsSaidOfDoc(text, prior.title)).slice(0, 2) : [];

const TABLE_LINE = "|";
const TABLE_ROWS = 3;
/**
 * 문서를 고쳐 달라는데 고친 표를 답에만 적은 것. 「지식 3문항을 빼고 적용 2문항을 늘려 줘」에 새 표를 말로만 보이고
 * 「다시 만들까요?」로 끝내, 다음 턴이 바꾸기 전 문서에서 다시 셈했다(2026-12-28 chain1 ch-21a).
 */
const tableOnly = ({ text, message, prior }) =>
  Boolean(prior) && String(text || "").split("\n").filter((line) => line.trim().startsWith(TABLE_LINE)).length >= TABLE_ROWS && pointsIntoDoc(message, prior);

/** 답을 끝내기 전 되돌릴 까닭. 없으면 빈 배열. 쓰기 도구를 부른 턴은 그 결과가 말한다. */
export const unwrittenEdit = ({ text, message, prior, called, byName }) => {
  if (!byName?.has?.(DOC_TOOL) || [...(called || [])].some((name) => byName.get(name)?.readOnly === false)) return [];
  const claims = unwrittenEditClaims({ text, message, prior });
  if (!claims.length && tableOnly({ text, message, prior })) {
    return [{ tool: DOC_TOOL, why: `바꿀 표를 답에만 적고 ${quoteWith(prior.title, "은/는")} 앞 턴 그대로입니다. 이대로면 다음 턴에 이번 변경이 사라집니다. 할지 묻지 말고 부탁한 변경을 문서에 넣어 같은 제목으로 부르세요. 딸린 수와 합계도 함께 고치세요` }];
  }
  if (!claims.length) return [];
  return [
    {
      tool: DOC_TOOL,
      why: `이번 턴에 문서를 다시 쓰지 않아 ${quoteWith(prior.title, "은/는")} 앞 턴 그대로인데 답의 다음 문장은 고친 것처럼 말합니다: ${claims.map((one) => `"${one.slice(0, 60)}"`).join(", ")}. 앞 문서 전체에 부탁한 내용을 넣어 같은 제목으로 부르세요. 고칠 것이 없으면 문서를 그대로 두었다고 답하세요. 이 답은 사용자에게 가지 않았으니 앞서 고쳤다고 했다는 말이나 사과는 쓰지 말고, 이번에 고친 것만 말하세요`,
    },
  ];
};

/** 답 확인(agent/outcomeCheck.js)에 줄 사실 한 줄. */
export const unwrittenEditFact = (prior) =>
  `이번 턴에 문서를 새로 쓰거나 고치지 않았다. 사용자 화면의 문서 ${quoteWith(prior.title, "은/는")} 앞 턴 그대로이고 이번에 부탁한 내용이 들어 있지 않다. 답이 이 문서에 넣었다·고쳤다·다시 썼다고 하면 아직 고치지 못했다고 바꾼다.`;

/** 문서에 없는 빈칸 표시를 두었다고 적은 줄을 문서에서 뺀다(2026-12-29 ch-12d: 「장소는 '(추후 확정)'으로 두었습니다」). 받는 사람이 없는 칸을 찾게 된다. */
export const dropFalseMarks = (content) => {
  const bare = String(content || "").replace(QUOTED_MARK, " ");
  return String(content || "")
    .split("\n")
    .filter((line) => {
      const marks = [...line.matchAll(QUOTED_MARK)].map((m) => m[1]);
      return !marks.length || marks.some((mark) => bare.includes(mark)) || !pastSyllable(line.split(POLITE_END).slice(0, -1).at(-1)?.slice(-1));
    })
    .join("\n");
};
