/**
 * 화면이 따로 있는 일을 챗봇·에이전트가 받으면, 되묻지 않고 그 화면을 열어 그 화면의 스킬이 이어받게 한다.
 * 「수업 개설」이라고 치면 「에이전트로 이어서 할까요?」를 묻고, 에이전트는 수업 이름·교과목·시간·정원을 또 물었다.
 *
 * 어느 말이 어느 화면인지는 스킬이 적는다(skills/dispatchSkills.js opens). 여기에는 낱말을 두지 않는다. 모델을 부르지 않는다(Alt 0).
 */
import { DISPATCH_SKILLS } from "../skills/dispatchSkills.js";
import { isQuestionOrComplaint, requestPart } from "./rules/intent.js";
import { routeTurn } from "./routeTurn.js";

const SCREENS = ["화면", "페이지"];
const OPEN = "열어";
/** 「교사 권한 바꾸는 화면 열어 줘」처럼 화면을 열라는 말. 그 안의 「바꾸는」을 시키는 말로 읽어 무엇을 바꿀지 되물었다(#3223 112묶음). */
export const asksForScreen = (message = "") => {
  const text = String(message);
  return SCREENS.some((name) => {
    const at = text.lastIndexOf(name);
    return at > 0 && text.slice(at + name.length).trim().startsWith(OPEN);
  });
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
