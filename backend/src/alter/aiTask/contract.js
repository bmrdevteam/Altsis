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

/** 맡길 수 있는 일. revise는 고칠 대상(문서·활동)의 종류를 따른다. */
export const AI_TASK_KINDS = Object.freeze({
  document: Object.freeze({ label: "문서" }),
  activity: Object.freeze({ label: "활동" }),
});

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
