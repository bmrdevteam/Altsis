/**
 * AI 작업 요청의 계약(2026-12-19 선생님 결정, 시안 「AI 작업 요청」). DB를 부르지 않는다.
 *
 * 선생님이 「AI 작업 요청」을 켜고 말하면 Alter는 초안을 쓰지 않고 요청을 꾸린다. 선생님은 휴대폰 공유 창으로
 * 요청문과 파일을 자기 AI 앱에 보내고, 앱이 준 답변을 「답변 가져오기」로 Alter에 돌려준다. 서버에 따로 저장소·링크·
 * 알림을 두지 않는다. 요청은 그 대화의 답 말풍선 하나(aiTask)에만 남는다.
 *
 * 계약:
 * - 요청 번호(code)는 사람이 읽기 쉬운 5글자다. 답변 첫 줄의 「[Altsis #코드]」로 어느 요청의 답인지 안다.
 * - 밖으로 나가는 글(요청문·작성 규칙·고칠 내용)은 이 학기 학생 이름, 메일 주소, 전화번호, 사람을 가리키는 숫자를 가린다.
 * - 돌아온 글은 바깥 AI가 쓴 자료다. 초안 카드로만 놓이고 선생님이 확인을 눌러야 저장된다.
 */
import crypto from "crypto";
import { SENSITIVE_PATTERNS } from "../core/safety.js";
import { hidePeople, restoreAliases } from "./people.js";

/**
 * 맡길 수 있는 일의 표(시안 「넓히는 구조」). 일마다 네 가지만 정한다: 요청에 싣는 것, 돌려줄 모양, 받는 것, 넣는 곳.
 * - via "reader": Alter가 짠 요청문과 너그러운 읽기(문서·활동, alter/aiTask/answer.js).
 * - via "skill": 그 화면의 초안 스킬이 모델에게 보내려던 말을 요청으로 쓰고, 답을 같은 스킬에 넣어 읽는다
 *   (services/modelStandIn.js). 응답·학습계획서·양식(시간표·학습계획서·출력)이 이 길이다.
 * - via "image": 그림 파일을 받는다. via "research": 출처가 붙은 글을 받는다.
 * revise는 고칠 대상(문서·활동)의 종류를 따른다. 학생은 어느 일도 맡길 수 없다(2026-12-19 선생님 결정 「교사만」).
 */
export const AI_TASK_KINDS = Object.freeze({
  document: Object.freeze({ label: "문서", via: "reader", answer: "text" }),
  activity: Object.freeze({ label: "활동", via: "reader", answer: "text" }),
  response: Object.freeze({ label: "응답", via: "skill", skill: "form-response-draft", answer: "text" }),
  syllabus: Object.freeze({ label: "학습계획서", via: "skill", skill: "syllabus-draft", answer: "text" }),
  form: Object.freeze({ label: "양식", via: "skill", skill: "form-draft", answer: "text" }),
  deck: Object.freeze({ label: "발표", via: "skill", skill: "deck-draft", answer: "text" }),
  sheet: Object.freeze({ label: "시트", via: "skill", skill: "sheet-draft", answer: "text" }),
  site: Object.freeze({ label: "홈페이지", via: "skill", skill: "site-draft", answer: "text" }),
  image: Object.freeze({ label: "그림", via: "image", answer: "image" }),
  research: Object.freeze({ label: "웹 조사", via: "research", answer: "text" }),
});

/** 양식(form-draft)의 종류와 이름. 「학습계획서」는 강의계획서 양식이다. */
export const AI_TASK_FORM_TYPES = Object.freeze({ timetable: "시간표 양식", syllabus: "학습계획서 양식", print: "출력 양식" });

export const isAiTaskKind = (kind) => typeof kind === "string" && Object.hasOwn(AI_TASK_KINDS, kind);

/** 헷갈리는 글자(0·O·1·I)를 뺀 요청 번호 글자. */
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 5;

export const newTaskCode = (random = crypto.randomBytes) => {
  const bytes = random(CODE_LENGTH);
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  return code;
};

/** 답변 첫 줄에 두게 하는 표시. 요청문의 표시(「[Altsis 요청 #코드]」)와 다르게 「요청」이 없다. */
export const answerMark = (code) => `[Altsis #${code}]`;
export const requestMark = (code) => `[Altsis 요청 #${code}]`;

/** 글 안의 답변 표시(요청 표시는 고르지 않는다). 대소문자와 # 앞뒤 띄어쓰기는 너그럽게 본다. */
const ANSWER_MARK_RE = /\[\s*altsis\s*#\s*([a-z0-9]{5})\s*\]/i;
export const answerCodeIn = (text) => {
  const match = String(text || "").match(ANSWER_MARK_RE);
  return match ? match[1].toUpperCase() : "";
};

/**
 * 학번·주민번호처럼 생긴 숫자. 요청에는 필요 없고 사람을 가리킬 수 있어 되돌리지 않고 가린다.
 * 앞뒤가 글자·숫자·주소 기호면 id·주소·base64의 일부라 가리지 않는다(2026-12-20: 필드 id 안 숫자를 가려 답을 칸에 못 이음).
 * 쌍점 뒤는 한글 이름표(「학번:20240123」)일 때만 가린다. z-index:999999 같은 웹 문서의 값은 그대로 둔다.
 */
const ID_LIKE = /(?<![\w./%=+-]|[^\uAC00-\uD7A3]:)(?:\d{6}-\d{7}|\d{6,})(?![\w/%+-]|\.\w)/g;
export const NUMBER_MASK = "(숫자 가림)";

const patternOf = (kind) => SENSITIVE_PATTERNS.find(({ name }) => name === kind).regex;
/** 별칭으로 바꾸는 연락처. 마지막 것은 02-123-4567 같은 집·학교 전화번호다. */
const CONTACTS = [
  { label: "이메일", regex: patternOf("email") },
  { label: "연락처", regex: patternOf("phone") },
  { label: "연락처", regex: /(?<![\w./%=+-])\d{2,4}-\d{3,4}-\d{4}(?![\w/%+-]|\.\w)/g },
];
/** 글에 이미 적힌 「[이름번호]」 꼴. 새 별칭이 이것과 겹치지 않게 한다. 「」 안의 것은 안내 줄(request.js NAME_LINE)이 든 예라 세지 않는다. */
const ALIAS_LIKE = /(?<!「)\[[^\][\s]{1,8}\d\]/g;

/** 메일 주소와 전화번호를 별칭(「[이메일1]」·「[연락처1]」)으로. 답을 받으면 이름과 같은 표로 되돌린다. */
const hideContacts = (text, aliases) => {
  const raw = String(text ?? "");
  const used = new Set([...Object.values(aliases), ...(raw.match(ALIAS_LIKE) || [])]);
  let masked = 0;
  const aliasOf = (value, label) => {
    masked += 1;
    if (!aliases[value]) {
      let n = 1;
      while (used.has(`[${label}${n}]`)) n += 1;
      aliases[value] = `[${label}${n}]`;
      used.add(aliases[value]);
    }
    return aliases[value];
  };
  const out = CONTACTS.reduce((said, { label, regex }) => said.replace(regex, (value) => aliasOf(value, label)), raw);
  return { text: out, masked };
};

/**
 * 나가는 글에서 사람(이름·아이디)과 연락처를 별칭으로, 사람을 가리키는 그 밖의 숫자를 「(숫자 가림)」으로 바꾼다.
 * 연락처를 먼저 가린다. 아이디가 든 메일(chulsoo01@…)의 아이디만 바뀌면 나머지 주소가 그대로 나간다.
 * 별칭 표(aliases)는 서버에만 두고 답을 받을 때 restoreAliases로 되돌린다(alter/aiTask/people.js).
 * @returns {{ text: string, masked: number, aliases: Record<string, string> }}
 */
export const hideOutgoing = (text, people = [], aliases = {}) => {
  const contacts = hideContacts(text, aliases);
  const named = hidePeople(contacts.text, people, aliases);
  let numbers = 0;
  const out = named.text.replace(ID_LIKE, () => {
    numbers += 1;
    return NUMBER_MASK;
  });
  return { text: out, masked: contacts.masked + named.masked + numbers, aliases: named.aliases };
};

export { restoreAliases };
