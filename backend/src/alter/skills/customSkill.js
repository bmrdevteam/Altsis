/**
 * 저장된 사용자 정의 스킬을 실행용 스킬 모양으로 바꾼다.
 * 절차문은 다른 교사가 쓴 글일 수 있으므로 믿을 수 없는 입력으로 감싼다.
 * 도구는 실행할 때 허용 목록과 다시 겹친다. 목록이 줄면 저장된 도구도 함께 빠진다.
 */

import { MAX_AGENT_TOOL_STEPS, MAX_SKILL_TOOL_STEPS } from "../core/limits.js";
import { neutralizeFences } from "../core/safety.js";
import { isCustomSkillTool } from "./customSkillTools.js";

/** 꺾쇠는 비슷한 글자로 바꿔 태그를 만들 수 없게 하고, 펜스는 마지막에 지운다. */
const escapeProcedure = (text) =>
  neutralizeFences(String(text || "").replace(/</g, "‹").replace(/>/g, "›"));

/** 이름은 한 줄, 따옴표·괄호 없이. 절차 블록 안에 넣는다. */
const escapeName = (name) =>
  escapeProcedure(name)
    .replace(/[\r\n]+/g, " ")
    .replace(/[「」『』"'`\[\]{}()]/g, "")
    .trim();

/** 도구 수만큼 단계를 주되 채팅 한도(MAX_AGENT_TOOL_STEPS) 이상, 스킬 상한(MAX_SKILL_TOOL_STEPS) 이하. */
export const customSkillSteps = (tools) =>
  Math.min(MAX_SKILL_TOOL_STEPS, Math.max(MAX_AGENT_TOOL_STEPS, tools.length));

/** 시스템 프롬프트의 사용자 정의 스킬 칸에 들어갈 글. 감싸는 태그와 안내는 프롬프트가 붙인다. */
export const customSkillProcedure = (doc) =>
  [`스킬 이름: ${escapeName(doc.name)}`, escapeProcedure(doc.prompt)].join("\n");

/**
 * @param {{ _id: unknown, name: string, prompt: string, tools: string[] }} doc
 */
export const toRuntimeCustomSkill = (doc) => {
  const tools = [...new Set((doc.tools || []).map(String))].filter(isCustomSkillTool);
  return {
    id: `custom-${String(doc._id)}`,
    customId: String(doc._id),
    name: String(doc.name || ""),
    tools,
    // 학교 지침과 섞지 않고 따로 넣는다(prepareGatedTurn → input.procedure).
    procedure: customSkillProcedure(doc),
    prompt: "",
    readOnly: true,
    permission: { roles: ["teacher"] },
    maxToolSteps: customSkillSteps(tools),
    chip: false,
    custom: true,
  };
};
