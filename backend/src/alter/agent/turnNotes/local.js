/**
 * runAlterAgent.js 안에 있던 턴 노트 문구(#875에서 옮김, 글자 그대로).
 */
import { alreadyTableNote } from "../../core/openTable.js";
import { openMarksNote } from "../../core/openMarks.js";
import { shortenNote } from "../../core/docLength.js";
import { isDocEdit } from "../../core/draftEdit.js";
import { turnLanguageLine } from "../turnLanguage.js";
import { quoteWith } from "../../core/particle.js";
import { asksToWrite } from "../../routing/rules/intent.js";
import { asksShorter, shortGoal } from "../../routing/rules/intoDoc.js";

/**
 * 이번 턴의 언어. 프롬프트가 한국어라 저가 모델은 영어 요청에도 한국어로 답하곤 했다.
 * 영어 턴에만 한 줄을 붙인다(한국어 턴의 프롬프트는 그대로). 답할 언어는 agent/turnLanguage.js 한 곳에서 정한다(#2735).
 * @param {string} message
 * @param {{ ctx?: object, input?: object }} [turn] 화면 이름·화면 언어·앞선 말(없으면 문장만 본다)
 */
export const languageNote = (message, turn = {}) => turnLanguageLine({ ctx: turn.ctx, input: { ...turn.input, message } });

/**
 * 앞 문서를 고쳐 달라는 턴의 앞 사실. 저가 모델은 "전개 3은 10분으로"에 문서 전체를 새로 쓰며 다른 단계 시간과
 * 지난 기록 예시를 바꿨다(2026-12-12). 고치기는 앞 문서에서 요청한 곳만 바꾸는 일임을 턴 앞에 둔다.
 * 바꿀 곳만 넘기게 된 뒤로는 거꾸로, 새 조건(「45분+환기 10분」)을 앞 문서의 조건(「45분에 환기 포함」)에 맞춰 버렸다
 * (2026-12-26 tc-draft-turns). 어긋나면 나중 말이 이긴다.
 */
export const editNote = (message, prior) =>
  prior && isDocEdit(message, prior)
    ? `이번 말은 앞서 만든 문서${quoteWith(prior.title, "을/를")} 고쳐 달라는 요청입니다. 한두 곳을 바꾸거나 더하거나 빼는 말이면 edit_document에 바꿀 곳만 넘기고, 전체를 줄이거나 말투·꼴을 바꾸는 말이면 write_document에 같은 제목과 전체 본문을 넘기세요. 요청하지 않은 문단·표·예시·평가는 글자 그대로 둡니다. 시간을 옮기라고 하면 말한 단계만 바꾸고 다른 단계 시간은 그대로 둡니다. 이번 말의 조건이 앞 문서와 다르면(포함이던 것을 따로 센다, 수나 기준이 바뀐다) 이번 말을 따르고, 앞 문서에서 어긋나게 되는 줄도 함께 고친 뒤 달라진 조건을 답에 한 문장으로 밝힙니다. 답에는 실제로 바꾼 곳만 한두 문장으로 씁니다. ${asksShorter(message) ? shortenNote(prior.content, shortGoal(message, prior.content)) : ""}${alreadyTableNote(message, prior.content)}\n${openMarksNote(prior.content)}`.trim()
    : "";

/**
 * 앞서 만든 문서를 파일로 받을 수 있는지 묻는 턴의 사실. 제품 안내에는 이 카드의 메뉴가 없어, 찾아본 뒤 「PDF로 받을 수 있는지
 * 확인되지 않는다」고 답했다(2026-12-26 context-pdf-question). 메뉴 이름은 화면 alterUi/draftCardActions.ts와 같다.
 */
const FILE_WORD = /\b(?:pdf|docx?|word|hwpx?|markdown|md)(?![a-z])/i;
export const docFileNote = (message, prior) =>
  prior && FILE_WORD.test(String(message || "")) && !asksToWrite(message)
    ? `앞서 만든 문서 「${prior.title}」 카드 ⋯ 메뉴에 「PDF로 받기」·「마크다운으로 받기」·「내용 복사」가 있습니다. 받는 방법을 묻는 말이면 도구를 부르거나 문서를 다시 만들지 말고, 물은 형식에 맞는 메뉴만 한 문장으로 알려 주세요. 워드·한글 파일을 물었으면 「내용 복사」로 그 프로그램에 붙여 넣는 길을 알려 주세요.`
    : "";

/** 이름 뒤에 붙는 말. 학기에 등록되지 않은 구성원(member)은 역할을 모르므로 이름만 쓴다. */
export const withTitle = (name, role) => (role === "member" ? name : `${name} ${role === "student" ? "학생" : "선생님"}`);

/**
 * 문서를 쓰는 턴에서 사용자가 자신을 '나'로 적었으면 그 자리에 쓸 이름을 턴 앞에 둔다.
 * 시스템 프롬프트의 사용자 줄만으로는 저가 모델이 붙여 넣은 메모의 "참석 나"를 그대로 옮겼다(2026-12-12 실측).
 */
const SELF_WORD = /(^|[\s,·/(:])(나|내가|제가|저)(?=$|[\s,·/)])/;
export const selfInDocNote = (message, user, writingDoc, role = "teacher") => {
  const name = String(user?.userName || "").trim();
  if (!writingDoc || !name || !SELF_WORD.test(String(message || ""))) return "";
  return `사용자가 '나'·'저'로 적은 사람은 ${withTitle(name, role)}입니다. 문서의 참석자·담당·작성자 자리에는 '나' 대신 이 이름을 씁니다.`;
};

/** 학기에 등록되지 않은 사람이 학교에서 연 대화(core/place.js)에만 붙는 안내. 학기가 필요한 도구는 게이트가 이미 뺐다. */
export const SCHOOL_PLACE_GUIDELINE =
  "이 사용자는 이 학교에 등록된 학기가 없습니다. 일정·리마인더·보드·활동·문서는 그대로 돕고, 수업·수강·평가·학생 기록은 학기에 등록된 뒤 쓸 수 있다고 한 문장으로 알리세요. 학기나 수업이 없는 것을 문제로 말하지 마세요.";

/** 활성화되지 않은 학기 대화에만 붙는 안내. 쓰기 도구는 게이트가 이미 뺐다. */
export const PAST_SEASON_GUIDELINE =
  "지금 고른 학기는 활성화되지 않은 학기(지난 학기나 아직 열지 않은 학기)라 조회만 할 수 있습니다. 일정·리마인더·기억 저장을 부탁받으면 활성화된 학기를 고른 뒤 다시 요청하라고 안내하세요.";
