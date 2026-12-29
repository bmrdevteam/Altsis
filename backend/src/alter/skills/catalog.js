/**
 * One capability list for tools, procedural skills, and draft skills.
 * Draft skills are metadata only. Their HTTP executors stay on the old path
 * until the dispatch channel is wired.
 */

import { listTools } from "../tools/registry.js";
import { listSkills } from "./registry.js";
import { DISPATCH_SKILLS } from "./dispatchSkills.js";

export { DISPATCH_SKILLS, USE_SKILL_IDS } from "./dispatchSkills.js";

const withSource = (meta, source) => ({ ...meta, source });

export const listCapabilities = () => [
  ...listTools().map((tool) => withSource(tool.meta, "tool")),
  ...listSkills().map((skill) => withSource(skill.meta, "skill")),
  ...DISPATCH_SKILLS.map((meta) => withSource(meta, "dispatch")),
];

export const getCapability = (id) =>
  listCapabilities().find((item) => item.id === String(id || "")) || null;

/**
 * 이 초안 스킬의 결과를 지금 화면에 반영할 수 있는가. applyOn이 없으면 어디서든 된다.
 * 2026-12-12: 화면 밖에서 "퀴즈 만들어 줘"를 규칙이 활동 초안으로 넘기면, 반영 버튼이 없는 미리보기만 남아
 * 교사가 활동 화면을 열고 다시 말해야 했다. 그런 턴은 모델에 넘겨 보드에 바로 만드는 도구를 쓰게 한다.
 */
export const draftAppliesHere = (skillId, pageContext) => {
  const applyOn = getCapability(skillId)?.applyOn || "";
  if (!applyOn) return true;
  return String(pageContext?.pageType || "") === applyOn;
};
