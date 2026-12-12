/**
 * 업무 스킬 레지스트리. 갈래(이번 턴에 실을 도구)와 업무 흐름·못 하는 일(턴 앞 사실)이 여기서 나온다.
 */

import { WORK_SKILLS, BOARD_PAGE_TYPES } from "./skills.js";

export { WORK_SKILLS, BOARD_PAGE_TYPES };

const families = new Set();
for (const skill of WORK_SKILLS) {
  if (families.has(skill.family)) throw new Error(`업무 스킬 갈래가 겹칩니다: ${skill.family}`);
  families.add(skill.family);
}

/** 갈래 이름 → 그 업무를 말하는 낱말(skills/intent.js BOARD_WORK_FAMILIES). */
export const familyPatterns = () => Object.fromEntries(WORK_SKILLS.map((skill) => [skill.family, skill.when]));

const BOARD_PAGES = new Set(BOARD_PAGE_TYPES);

/** 이 화면이 말하지 않아도 싣는 갈래. 화면이 가진 갈래는 그 화면의 일만이다. */
export const familiesOnPage = (pageContext) => {
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  const pageType = String(page.pageType || "");
  const onBoard = Boolean(page.boardId || page.formId) || BOARD_PAGES.has(pageType);
  return WORK_SKILLS.filter((skill) => (onBoard && skill.pages.includes("board")) || (pageType && skill.pages.includes(pageType))).map(
    (skill) => skill.family
  );
};

/** 이번 말이 직접 말한 업무 스킬(화면만으로 켜진 것은 빼고). 흐름 줄과 못 하는 일은 이것만 싣는다. */
export const spokenWorkSkills = (message = "") => {
  const text = String(message || "");
  if (!text.trim()) return [];
  return WORK_SKILLS.filter((skill) => skill.when.test(text));
};

/** 이번 턴에 켜진 갈래 가운데 말한 업무 스킬의 흐름 줄. 없으면 "". */
export const workFlowNote = (work = [], message = "") => {
  const open = new Set(Array.isArray(work) ? work : []);
  const lines = spokenWorkSkills(message)
    .filter((skill) => skill.flow && (open.size === 0 || open.has(skill.family)))
    .map((skill) => `- ${skill.flow}`);
  return lines.length ? ["[업무 흐름]", ...lines].join("\n") : "";
};
