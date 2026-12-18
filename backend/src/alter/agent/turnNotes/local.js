/**
 * runAlterAgent.js 안에 있던 턴 노트 문구(#875에서 옮김, 글자 그대로).
 */
import { isDocEdit } from "../../core/draftEdit.js";
import { requestLanguage } from "../../core/docContracts.js";
import { quoteWith } from "../../core/particle.js";

/**
 * 이번 턴의 언어. 프롬프트가 한국어라 저가 모델은 영어 요청에도 한국어로 답하곤 했다.
 * 영어 턴에만 한 줄을 붙인다(한국어 턴의 프롬프트는 그대로).
 */
// 학교 자료의 이름(수업·강의실·보드·사람)은 Altsis에서 찾는 열쇠라 옮기면 못 찾는다
// (2026-12-11 실측: 강의실 "만나1"을 "Meeting Room 1"로 옮김). 영어 턴에는 이름을 그대로 두라고 함께 알린다.
const KEEP_NAMES_EN =
  " Keep names that come from Altsis data (classes, rooms, boards, forms, people) exactly as written, in Korean; add an English gloss in parentheses only if it helps.";

export const languageNote = (message) => {
  if (requestLanguage(message) !== "en") return "";
  return /[가-힣]/.test(String(message || ""))
    ? "이번 요청은 결과물을 영어로 원합니다. 문서·초안 본문은 영어로 쓰고, 대화 답은 한국어로 씁니다."
    : `This request is in English. Write your reply and any document or draft in English.${KEEP_NAMES_EN}`;
};

/**
 * 앞 문서를 고쳐 달라는 턴의 앞 사실. 저가 모델은 "전개 3은 10분으로"에 문서 전체를 새로 쓰며 다른 단계 시간과
 * 지난 기록 예시를 바꿨다(2026-12-12). 고치기는 앞 문서에서 요청한 곳만 바꾸는 일임을 턴 앞에 둔다.
 */
export const editNote = (message, prior) =>
  prior && isDocEdit(message, prior)
    ? prior.web
      ? webEditNote(prior)
      : `이번 말은 앞서 만든 문서${quoteWith(prior.title, "을/를")} 고쳐 달라는 요청입니다. 대화 기록에 있는 그 본문을 바탕으로 요청한 곳만 바꾸고, 나머지 문단·표·예시·평가는 글자 그대로 두어 write_document에 같은 제목과 전체 본문을 넘기세요. 시간을 옮기라고 하면 말한 단계만 바꾸고 다른 단계 시간은 그대로 둡니다. 답에는 실제로 바꾼 곳만 한두 문장으로 씁니다.`
    : "";

/**
 * 앞 웹 문서(앱·게임) 뒤의 턴. "체크표가 있어야지"에 모델이 앱을 두고 마크다운 문서를 새로 썼다(2026-12-18).
 * 고치기는 같은 앱의 새 판이므로, 기록의 HTML 전체를 바탕으로 같은 제목의 HTML을 다시 넘기게 한다.
 */
const webEditNote = (prior) =>
  `바로 앞에 만든 웹 문서${quoteWith(prior.title, "이/가")} 있습니다. 이번 말이 그 앱의 기능·화면(빠진 기능, 안 되는 곳, 모양)에 관한 것이면 설명 문서를 따로 쓰지 말고, 대화 기록에 있는 그 HTML 전체를 바탕으로 말한 곳만 고치고 나머지 코드는 그대로 두어 write_document에 같은 제목과 고친 HTML 전체를 넘기세요. 답에는 고친 곳만 한두 문장으로 씁니다.`;

/**
 * 문서를 쓰는 턴에서 사용자가 자신을 '나'로 적었으면 그 자리에 쓸 이름을 턴 앞에 둔다.
 * 시스템 프롬프트의 사용자 줄만으로는 저가 모델이 붙여 넣은 메모의 "참석 나"를 그대로 옮겼다(2026-12-12 실측).
 */
const SELF_WORD = /(^|[\s,·/(:])(나|내가|제가|저)(?=$|[\s,·/)])/;
export const selfInDocNote = (message, user, writingDoc, student = false) => {
  const name = String(user?.userName || "").trim();
  if (!writingDoc || !name || !SELF_WORD.test(String(message || ""))) return "";
  return `사용자가 '나'·'저'로 적은 사람은 ${name} ${student ? "학생" : "선생님"}입니다. 문서의 참석자·담당·작성자 자리에는 '나' 대신 이 이름을 씁니다.`;
};

/** 활성화되지 않은 학기 대화에만 붙는 안내. 쓰기 도구는 게이트가 이미 뺐다. */
export const PAST_SEASON_GUIDELINE =
  "지금 고른 학기는 활성화되지 않은 학기(지난 학기나 아직 열지 않은 학기)라 조회만 할 수 있습니다. 일정·리마인더·기억 저장을 부탁받으면 활성화된 학기를 고른 뒤 다시 요청하라고 안내하세요.";
