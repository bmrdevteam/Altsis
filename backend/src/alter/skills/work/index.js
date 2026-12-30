/**
 * 업무 스킬 레지스트리. 갈래(이번 턴에 실을 도구)와 업무 흐름·못 하는 일(턴 앞 사실)이 여기서 나온다.
 */

import { withoutQuotedSentences } from "../../core/quotedName.js";
import { actionTableLine } from "./actions.js";
import { WORK_SKILLS as LISTED_SKILLS, BOARD_PAGE_TYPES } from "./skills.js";
import { filingSkill } from "./filingSkill.js";
import { driveSkill } from "./driveSkill.js";
import { templateSkill } from "./templateSkill.js";

/** 업무 스킬 전부. skills.js(규칙 동결)의 목록 뒤에 파일로 따로 둔 업무를 더한다. */
export const WORK_SKILLS = Object.freeze([...LISTED_SKILLS, templateSkill, filingSkill, driveSkill]);
export { BOARD_PAGE_TYPES };

const families = new Set();
for (const skill of WORK_SKILLS) {
  if (families.has(skill.family)) throw new Error(`업무 스킬 갈래가 겹칩니다: ${skill.family}`);
  families.add(skill.family);
}

/** 갈래 이름 → 그 업무를 말하는 낱말(routing/rules/intent.js BOARD_WORK_FAMILIES). */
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

/** 이 화면에서 이 업무가 말에 열리지 않는가(quietWhen, 예: 보드 화면의 「양식」은 관리자 양식이 아님). */
const quietHere = (skill, text, pageContext) => Boolean(skill.quietWhen && skill.quietWhen(pageContext, text));

/** 이 말이 이 업무를 말하는가(지금 화면에서 읽어). */
export const saysWorkSkill = (skill, message = "", pageContext = null) => {
  // 따옴표 안 문장은 저장·게시할 내용이라 업무 낱말로 읽지 않는다(core/quotedName.js withoutQuotedSentences).
  const text = withoutQuotedSentences(message);
  return Boolean(text.trim()) && skill.when.test(text) && !quietHere(skill, text, pageContext);
};

/** 이번 말이 직접 말한 업무 스킬(화면만으로 켜진 것은 빼고). 흐름 줄과 못 하는 일은 이것만 싣는다. */
export const spokenWorkSkills = (message = "", pageContext = null) => WORK_SKILLS.filter((skill) => saysWorkSkill(skill, message, pageContext));

/** 이 화면에서 「하지 않는 일」을 볼 업무 스킬. 이 화면에서 말에 열리지 않는 업무(quietWhen)의 안내는 싣지 않는다. */
export const workSkillsHere = (message = "", pageContext = null) =>
  WORK_SKILLS.filter((skill) => !quietHere(skill, String(message || ""), pageContext));

/**
 * 이번 턴에 켜진 갈래 가운데 말한 업무 스킬의 흐름 줄과 동작 표 한 줄. 없으면 "".
 * tools를 주면 그 도구 정의(zod action)에서 할 수 있는 동작을 적는다(actions.js).
 */
const BOARD = "보드";
const ACTIVITY = "활동";
const WORKSHEET = "활동지";
const QUIZ = "퀴즈";
const SURVEY = "설문";
/**
 * 대화에서 글을 쓰는 말인데 보드·활동에 올리는 흐름을 실을 뻔했는가. 도구는 그대로 두고 흐름 줄만 뺀다. 「학부모 안내문도 써 줘」에 보드 글
 * 흐름을, 「문항 5개 만들어 줘」·「활동지」에 활동 고치는 흐름을 실어, 보드를 되묻고 끝나기도 했다(2026-12-29 chain의 턴 150개 중 29개, ch-20b).
 */
const postsNothing = (skill, message, pageContext, writesDoc) => {
  if ((skill.family !== "board" && skill.family !== "form") || message.includes(BOARD) || familiesOnPage(pageContext).includes(skill.family)) return false;
  if (writesDoc) return true;
  return skill.family === "form" && !message.replaceAll(WORKSHEET, "").includes(ACTIVITY) && !message.includes(QUIZ) && !message.includes(SURVEY);
};

export const workFlowNote = (work = [], message = "", tools = [], pageContext = null, { writesDoc = false } = {}) => {
  const open = new Set(Array.isArray(work) ? work : []);
  const lines = [];
  for (const skill of spokenWorkSkills(message, pageContext).filter((one) => open.size === 0 || open.has(one.family))) {
    if (postsNothing(skill, String(message), pageContext, writesDoc)) continue;
    if (skill.flow) lines.push(`- ${skill.flow}`);
    const table = actionTableLine(skill, tools);
    if (table) lines.push(table);
  }
  return lines.length ? ["[업무 흐름]", ...lines].join("\n") : "";
};
