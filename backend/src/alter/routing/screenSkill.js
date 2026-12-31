/**
 * 화면이 따로 있는 일을 챗봇·에이전트가 받으면, 되묻지 않고 그 화면을 열어 그 화면의 스킬이 이어받게 한다.
 * 「수업 개설」이라고 치면 「에이전트로 이어서 할까요?」를 묻고, 에이전트는 수업 이름·교과목·시간·정원을 또 물었다.
 *
 * 어느 말이 어느 화면인지는 스킬이 적는다(skills/dispatchSkills.js opens). 여기에는 낱말을 두지 않는다. 모델을 부르지 않는다(Alt 0).
 */
import { DISPATCH_SKILLS } from "../skills/dispatchSkills.js";
import { isQuestionOrComplaint, requestPart } from "./rules/intent.js";
import { routeTurn } from "./routeTurn.js";

const SCREEN = "화면";
const OPEN = "열어";
const TO_SCREEN = "화면으로 이동해";
const TO_TAB = "탭으로 이동해";
const TAB = "탭";
const OBJECT = "을";
/** 「교사 권한 바꾸는 화면 열어 줘」「평가 탭으로 이동해 줘」처럼 화면을 열라는 말. 그 안의 「바꾸는」을 시키는 말로 읽어 무엇을 바꿀지 되물었다(#3223 112묶음). */
export const asksForScreen = (message = "") => {
  const text = String(message);
  return text.includes(TO_SCREEN) || text.includes(TO_TAB) || [SCREEN, TAB].some((noun) => opens(text, noun) || goes(text, noun));
};
/** 「○○ 화면(을) 열어」「○○ 탭(을) 열어」 */
const opens = (text, noun) => {
  const at = text.lastIndexOf(noun);
  const rest = text.slice(at + noun.length).trim();
  return at > 0 && (rest.startsWith(OPEN) || (rest.startsWith(OBJECT) && rest.slice(OBJECT.length).trim().startsWith(OPEN)));
};

const GO = "로가줘";
const LETS_GO = "로가자";
const OVER = "넘어";
/** 「…로 가 줘·넘어가 줘」, 또는 「…로 가자」로 끝나는 말. 「보드로 가자고 안내해 줘」는 아니다. */
const walks = (rest) => {
  const said = rest.replace(OVER, "");
  return said.startsWith(GO) || said === LETS_GO;
};
/** 「○○ 화면으로 가 줘」. 「보드로 가져와」「보드로 가정통신문 보내 줘」는 가 달라는 말이 아니라 끝까지 본다. */
const goes = (text, noun) => {
  const rest = text.slice(text.lastIndexOf(noun) + noun.length).replace(/[^\p{L}]+/gu, "");
  return text.includes(noun) && (walks(rest) || walks(rest.slice(1)));
};

const BOARD = "보드";
const MOVE = "로이동해";
const NEW = "새 ";
const NAME_CHARS = 40;
const OPEN_TAIL_CHARS = 10;
/** 「수강 현황 화면 열어 줘」가 부른 화면 이름. 그 말뿐인 짧은 부탁만 본다. 아니면 "" */
export const screenAsked = (message = "") => {
  const text = String(message || "").trim();
  if (!asksForScreen(text)) return "";
  const at = Math.max(text.lastIndexOf(SCREEN), text.lastIndexOf(TAB));
  const tail = text.slice(at).replace(/[^\p{L}]+/gu, "");
  const name = text.slice(0, at).trim();
  return name.length <= NAME_CHARS && !/[\n.,]/.test(name) && tail.length <= SCREEN.length + OPEN_TAIL_CHARS ? name : "";
};

/** 화면이 아니라 탭이라고 부른 말 */
export const asksForTab = (message = "") => String(message || "").includes(TAB);

const boardCall = (message) => {
  const text = String(message || "").trim();
  const at = text.lastIndexOf(BOARD);
  const tail = text.slice(at + BOARD.length).replace(/[^\p{L}]+/gu, "");
  const name = at > 0 ? text.slice(0, at).trim() : "";
  const asked = at >= 0 && name.length <= NAME_CHARS && !/[\n.,]/.test(name) && tail.length <= OPEN_TAIL_CHARS && (tail.includes(OPEN) || tail.startsWith(MOVE) || walks(tail));
  return asked ? { name, direct: tail.indexOf(OPEN) <= OBJECT.length, goes: !tail.includes(OPEN) } : null;
};
/** 「가정통신문 보드 열어 줘」가 부른 보드 이름. 그 말뿐인 짧은 부탁만 본다. 아니면 "" */
export const boardAsked = (message = "") => boardCall(message)?.name || "";
/** 있는 보드를 찾는 말인가. 「○○ 보드로 이동해 줘」는 늘 그렇고, 「새 토론 보드 열어 줘」는 만들어 달라는 말일 수 있다. */
export const findsBoard = (message = "") => {
  const call = boardCall(message);
  return Boolean(call?.name) && (call.goes || !call.name.startsWith(NEW));
};
export const goesToBoard = (message = "") => Boolean(boardCall(message)?.goes);
/** 어느 보드인지 말하지 않은 「보드 열어 줘」. 보드 화면을 연다. */
export const boardsAsked = (message = "") => {
  const call = boardCall(message);
  return call?.name === "" && call.direct ? BOARD : "";
};

const CONTENTS = "목차";
const WHOLE = "전체";
const GUIDE = "안내";
const SHOW = "보여";
const GUIDE_NAME_CHARS = 12;
/** 「전체 목차 열어 줘」「안내 목차 보여 줘」: Altsis 안내의 목차를 여는 말. 「전체 목차 보여 줘」는 쓰던 문서의 목차일 수 있어 「안내」라고 했을 때만 본다. */
export const guideContentsAsked = (message = "") => {
  const said = String(message || "").replace(/[^\p{L}]+/gu, "");
  const at = said.lastIndexOf(CONTENTS);
  const name = at > 0 ? said.slice(0, at) : "";
  const tail = said.slice(at + CONTENTS.length);
  if (name.length > GUIDE_NAME_CHARS || tail.length > OPEN_TAIL_CHARS) return false;
  const go = tail.includes(OPEN) || tail.startsWith(MOVE);
  return name.startsWith(GUIDE) ? go || tail.includes(SHOW) : name === WHOLE && go;
};

/** 요청 말고 다른 내용(수업 이름·주제)이 있는가. 있으면 그 말을 들고 가 바로 쓸 수 있다. */
const restOf = (text, pattern) => text.replace(pattern, " ").replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * @param {{ message?: string, pageContext?: object|null, fullAnswers?: boolean }} turn
 *   fullAnswers: 값을 다 적어 준 말은 에이전트가 확인 카드 하나로 끝내므로 넘기지 않는다(에이전트를 고른 대화).
 * @returns {{ skill: string, pageType: string, path: string, permission: string, words: string, ask: string, students: boolean } | null}
 */
export const screenSkillFor = ({ message = "", pageContext = null, fullAnswers = false } = {}) => {
  const text = (requestPart(String(message || "").trim()) || String(message || "")).trim();
  if (!text || isQuestionOrComplaint(text)) return null;
  const skill = DISPATCH_SKILLS.find((one) => one.opens && new RegExp(one.opens.when, "u").test(text));
  if (!skill || skill.screens.includes(String(pageContext?.pageType || ""))) return null;
  if (fullAnswers && (text.match(/\d+/g) || []).length >= 2) return null;
  // 다른 일도 함께 시킨 말(개설하고 안내문 보내기)은 화면 하나로 끝나지 않는다. 지금 화면이 여는 갈래(캘린더의 일정)는 말이 아니라 보지 않는다.
  if (routeTurn({ message: text }).families.some((family) => !skill.opens.families.includes(family))) return null;
  const more = restOf(text, new RegExp(skill.opens.when, "u"));
  return { skill: skill.id, pageType: skill.screens[0], path: skill.opens.path, permission: skill.opens.permission, words: skill.opens.words, ask: more ? String(message).trim() : "", students: skill.studentAllowed === true };
};
