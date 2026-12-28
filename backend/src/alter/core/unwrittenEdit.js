/**
 * 앞 문서를 고쳐 달라는 턴인데 문서는 그대로 두고 고쳤다고 답한 것(#2979). No domain imports outside core.
 *
 * 「예시 답안을 문서 끝에 표로 붙여 줘」에 「표로 추가해 다시 작성했습니다」라고 답했지만 새 문서는 없었다. 저장했다는 말
 * 목록(unbackedLookup.js)에 「작성했」이 없었고, 문서 도구는 저장하지 않으므로 쓰기 도구로 세지도 않는다. 낱말을 더하지 않고
 * 서버가 아는 사실로 본다: 앞 문서가 있고, 이번 말이 그 문서를 고치라는 말이고, 이번 턴에 나온 문서가 없다.
 * 그 턴의 답이 「…했습니다」로 끝낸 일을 말하면 고쳤다는 말로 본다. 되묻는 답과 못 했다는 문장은 뺀다.
 */
import { isDocEdit, pointsIntoDoc } from "./draftEdit.js";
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
const EDIT_TOOL = "edit_document";
/** 부탁한 꼴이 이미 문서에 있을 때 할 일(턴 앞 안내와 되돌림이 함께 쓴다). */
const ALREADY_SO = "가리킨 부분이 이미 부탁한 꼴이면 고르게 하지 말고, 사용자가 부른 이름과 열에 맞춰 제목·머리글·칸을 다듬은 판을 내고 이미 표였다는 것과 다듬은 곳을 한 문장으로 알리세요.";
const TO_TABLE = "표로 바";
/** 「A만 표로 바꿔 줘」인데 앞 문서에 이미 표가 있을 때의 턴 앞 안내. 아니면 "" */
export const alreadyTableNote = (message, prior) =>
  String(message || "").includes(TO_TABLE) && String(prior?.content || "").split("\n").some((line) => line.trim().startsWith("|")) ? ALREADY_SO : "";

const pastSyllable = (char) => {
  const code = String(char || "").charCodeAt(0) - HANGUL_START;
  return code >= 0 && code <= 11171 && code % FINALS === PAST_FINAL && char !== HAVE && char !== WILL;
};
const POLITE_SHORT = "어요";
/** 「…했습니다」처럼 끝낸 일을 말한 문장. */
const pastSentences = (text, ends = [POLITE_END]) =>
  String(text || "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .map((one) => one.trim())
    .filter((one) => ![CANNOT, NOT, NONE, EARLIER].some((word) => one.includes(word)) && ends.some((end) => one.split(end).slice(0, -1).some((part) => pastSyllable(part.slice(-1)))));
/** 답이 끝낸 일을 하나라도 말하는가(「만들어 드렸습니다」·「넣었어요」). */
export const saysDone = (text) => pastSentences(text, [POLITE_END, POLITE_SHORT]).length > 0;

/**
 * 고치지 않고 고쳤다고 말한 문장(최대 2개). 이번 턴에 문서나 카드가 나왔으면 부르지 않는다.
 * @param {{ text: string, message: string, prior: { title: string, content: string }|null }} turn
 */
export const unwrittenEditClaims = ({ text, message, prior }) =>
  prior && !String(text || "").includes("?") && isDocEdit(message, prior) ? pastSentences(text).slice(0, 2) : [];

const TABLE_LINE = "|";
const TABLE_ROWS = 3;
/**
 * 문서를 고쳐 달라는데 고친 표를 답에만 적은 것. 「지식 3문항을 빼고 적용 2문항을 늘려 줘」에 새 표를 말로만 보이고
 * 「다시 만들까요?」로 끝내, 다음 턴이 바꾸기 전 문서에서 다시 셈했다(2026-12-28 chain1 ch-21a).
 */
const tableOnly = ({ text, message, prior }) =>
  Boolean(prior) && String(text || "").split("\n").filter((line) => line.trim().startsWith(TABLE_LINE)).length >= TABLE_ROWS && pointsIntoDoc(message, prior);

const TELL = "알려";
const PICK = "골라";
const SAY = "말씀해";
const GIVE = "주";
const HANDED = 600;
/** 고치는 방법을 되묻거나 고르게 하는 문장이 있는가. */
const asksBack = (text) =>
  String(text || "").split(/(?<=[.!?。])\s+|\n+/).some((one) => one.trim().endsWith("?") || [TELL, PICK, SAY].some((word) => one.includes(`${word} ${GIVE}`)));
/**
 * 고칠 곳을 말했는데 문서를 고치지 않고 글로 되물은 답. 「A만 표로 바꿔 줘」의 A가 이미 표면 두 측정에서 여섯 번 모두 「어떻게 바꿀지 알려 주세요」로
 * 끝났다(2026-12-28 chain1·chain2 ch-04b·ch-08b·ch-18b). ask_user로 묻는 길은 tools/lib/givenAskGuard.js가 막는다.
 */
const asksHow = ({ text, message, prior }) => Boolean(prior) && String(text || "").length < HANDED && isDocEdit(message, prior) && asksBack(text);

/** 답을 끝내기 전 되돌릴 까닭. 없으면 빈 배열. 쓰기 도구를 부른 턴은 그 결과가 말한다. */
export const unwrittenEdit = ({ text, message, prior, called, byName }) => {
  if (!byName?.has?.(DOC_TOOL) || [...(called || [])].some((name) => byName.get(name)?.readOnly === false)) return [];
  const claims = unwrittenEditClaims({ text, message, prior });
  if (!claims.length && tableOnly({ text, message, prior })) {
    return [{ tool: DOC_TOOL, why: `바꿀 표를 답에만 적고 ${quoteWith(prior.title, "은/는")} 앞 턴 그대로입니다. 이대로면 다음 턴에 이번 변경이 사라집니다. 할지 묻지 말고 부탁한 변경을 문서에 넣어 같은 제목으로 부르세요. 딸린 수와 합계도 함께 고치세요` }];
  }
  if (!claims.length && asksHow({ text, message, prior })) {
    return [{ tool: byName.has(EDIT_TOOL) ? EDIT_TOOL : DOC_TOOL, why: `${quoteWith(prior.title, "을/를")} 고쳐 달라는 말에 고치지 않고 방법을 되물었습니다. 가장 자연스러운 뜻으로 바로 고치세요. ${ALREADY_SO} 사용자만 아는 값이 없어 고칠 수 없으면 그 값 하나만 물으세요` }];
  }
  if (!claims.length) return [];
  return [
    {
      tool: DOC_TOOL,
      why: `이번 턴에 문서를 다시 쓰지 않아 ${quoteWith(prior.title, "은/는")} 앞 턴 그대로인데 답의 다음 문장은 고친 것처럼 말합니다: ${claims.map((one) => `"${one.slice(0, 60)}"`).join(", ")}. 앞 문서 전체에 부탁한 내용을 넣어 같은 제목으로 부르세요. 고칠 것이 없으면 문서를 그대로 두었다고 답하세요`,
    },
  ];
};

/** 답 확인(agent/outcomeCheck.js)에 줄 사실 한 줄. */
export const unwrittenEditFact = (prior) =>
  `이번 턴에 문서를 새로 쓰거나 고치지 않았다. 사용자 화면의 문서 ${quoteWith(prior.title, "은/는")} 앞 턴 그대로이고 이번에 부탁한 내용이 들어 있지 않다. 답이 이 문서에 넣었다·고쳤다·다시 썼다고 하면 아직 고치지 못했다고 바꾼다.`;
