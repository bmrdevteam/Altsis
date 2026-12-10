/**
 * One skill definition. The zod input is the only schema.
 * Allowed tools are registry names. This module does not call a provider.
 */

import { MAX_AGENT_TOOL_STEPS, MAX_SKILL_TOOL_STEPS } from "../core/limits.js";
import { expandActorRoles, resolveSkillMeta } from "../core/skillMeta.js";
import { jsonSchemaFromZod } from "../tools/schema.js";

const ID_RE = /^[a-z][a-z0-9-]{0,63}$/;
const TOOL_RE = /^[a-z][a-z0-9_]{0,63}$/;

/**
 * @param {{
 *   id: string,
 *   name: string,
 *   description: string,
 *   when: string,
 *   tools: string[],
 *   input: import("zod").ZodType,
 *   prompt: string,
 *   readOnly: boolean,
 *   permission: { roles: string[] },
 *   maxToolSteps?: number,
 *   chip?: boolean,
 * }} spec
 */
export const defineSkill = (spec) => {
  const id = String(spec?.id || "").trim();
  if (!ID_RE.test(id)) throw new Error(`스킬 id가 올바르지 않습니다: ${spec?.id}`);
  const name = String(spec?.name || "").trim();
  const description = String(spec?.description || "").trim();
  const when = String(spec?.when || "").trim();
  const prompt = String(spec?.prompt || "").trim();
  if (!name || !description || !when || !prompt) {
    throw new Error(`${id} 에 name, description, when, prompt 가 필요합니다.`);
  }
  if (!spec.input || typeof spec.input.safeParse !== "function") {
    throw new Error(`${id} 입력은 zod 스키마여야 합니다.`);
  }
  const tools = (Array.isArray(spec.tools) ? spec.tools : []).map((name) => String(name || "").trim());
  if (!tools.length || tools.some((name) => !TOOL_RE.test(name)) || new Set(tools).size !== tools.length) {
    throw new Error(`${id} 허용 도구가 비어 있거나 이름이 중복입니다.`);
  }
  const roles = spec.permission?.roles;
  if (!Array.isArray(roles) || roles.length === 0 || roles.some((role) => !String(role || "").trim())) {
    throw new Error(`${id} 에 역할이 없습니다.`);
  }
  if (typeof spec.readOnly !== "boolean") {
    throw new Error(`${id} readOnly 는 boolean 이어야 합니다.`);
  }
  // 도구 단계는 기본 한도를 따르고, 여러 도구를 차례로 읽는 스킬만 MAX_SKILL_TOOL_STEPS까지 올린다.
  const steps = spec.maxToolSteps ?? MAX_AGENT_TOOL_STEPS;
  if (!Number.isInteger(steps) || steps < 1 || steps > MAX_SKILL_TOOL_STEPS) {
    throw new Error(`${id} maxToolSteps 는 1~${MAX_SKILL_TOOL_STEPS} 정수여야 합니다.`);
  }
  const roleNames = roles.map((role) => String(role));
  const extra = spec.meta && typeof spec.meta === "object" ? spec.meta : {};
  const meta = resolveSkillMeta({
    id,
    title: name,
    description,
    kind: spec.readOnly ? "read" : "draft",
    channel: spec.readOnly ? "tool" : "dispatch",
    costTier: "low",
    requiredFlags: [],
    screens: [],
    ...extra,
    id,
    allowedTools: extra.allowedTools || tools,
    requiredRoles: extra.requiredRoles || expandActorRoles(roleNames),
    studentAllowed: extra.studentAllowed ?? roleNames.includes("student"),
  });
  return {
    id,
    name,
    description,
    when,
    tools,
    input: spec.input,
    parameters: jsonSchemaFromZod(spec.input),
    prompt,
    readOnly: spec.readOnly,
    permission: { roles: roleNames },
    maxToolSteps: steps,
    // 화면 칩으로 고를 수 있는 스킬. 칩을 누른 채 보낸 질문만 이 스킬로 돈다.
    chip: spec.chip === true,
    meta,
  };
};
