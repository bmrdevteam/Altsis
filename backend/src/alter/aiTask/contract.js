/**
 * AI 작업 요청의 계약(2026-12-19 선생님 결정, 시안 「AI 작업 요청」). DB를 부르지 않는다.
 *
 * 선생님이 「AI 작업 요청」을 켜고 말하면 Alter는 초안을 쓰지 않고 요청을 꾸린다. 선생님은 휴대폰 공유 창으로
 * 요청문과 파일을 자기 AI 앱에 보내고, 앱이 준 답변을 「답변 가져오기」로 Alter에 돌려준다. 서버에 따로 저장소·링크·
 * 알림을 두지 않는다. 요청은 그 대화의 답 말풍선 하나(aiTask)에만 남는다.
 *
 * 계약:
 * - 요청 번호(code)는 사람이 읽기 쉬운 5글자다. 답변 첫 줄의 「[Altsis #코드]」로 어느 요청의 답인지 안다.
 * - 밖으로 나가는 글(요청문·작성 규칙·고칠 내용)은 이 학기 학생 이름과 사람을 가리키는 숫자를 가린다.
 * - 돌아온 글은 바깥 AI가 쓴 자료다. 초안 카드로만 놓이고 선생님이 확인을 눌러야 저장된다.
 */
import crypto from "crypto";
import { nameMasker, NAME_MASK } from "../mcp/output.js";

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

/** 학번·전화번호·주민번호처럼 생긴 숫자. 요청에는 필요 없고 사람을 가리킬 수 있다. */
const ID_LIKE = /(\d{2,4}-\d{3,4}-\d{4})|(\d{6}-\d{7})|(\d{6,})/g;
export const NUMBER_MASK = "(숫자 가림)";

/** 학생 이름과 사람을 가리키는 숫자를 가린 글과 가린 곳 수. */
export const maskOutgoing = (text, studentNames = []) => {
  const raw = String(text ?? "");
  const byName = nameMasker(studentNames)(raw);
  const count = (value) => value.split(NAME_MASK).length - 1;
  const named = byName === raw ? 0 : Math.max(1, count(byName) - count(raw));
  let numbers = 0;
  const out = byName.replace(ID_LIKE, () => {
    numbers += 1;
    return NUMBER_MASK;
  });
  return { text: out, masked: named + numbers };
};

/**
 * 학생 이름을 「학생1」·「학생2」로 바꾼다(학생마다 다른 글이 필요한 응답·학습계획서). 같은 이름은 같은 별칭이다.
 * 바꾼 표(aliases)는 서버에만 두고, 답을 받을 때 restoreAliases로 되돌린다.
 */
export const aliasOutgoing = (text, studentNames = [], aliases = {}) => {
  let out = String(text ?? "");
  const names = [...new Set(studentNames.map((n) => String(n || "").trim()).filter((n) => n.length >= 2))].sort((a, b) => b.length - a.length);
  let count = 0;
  for (const name of names) {
    if (!out.includes(name)) continue;
    if (!aliases[name]) aliases[name] = `학생${Object.keys(aliases).length + 1}`;
    count += out.split(name).length - 1;
    out = out.split(name).join(aliases[name]);
  }
  return { text: out, masked: count, aliases };
};

/** 별칭을 원래 이름으로(긴 별칭부터: 「학생12」가 「학생1」보다 먼저). */
export const restoreAliases = (text, aliases = {}) =>
  Object.entries(aliases || {})
    .sort((a, b) => b[1].length - a[1].length)
    .reduce((out, [name, alias]) => out.split(alias).join(name), String(text ?? ""));
