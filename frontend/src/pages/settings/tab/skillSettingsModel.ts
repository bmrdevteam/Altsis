import {
  TAlterCustomSkill,
  TAlterCustomSkillInput,
  TAlterCustomSkillVisibility,
} from "types/alterSkills";

export type SkillLimits = { perUser: number; name: number; when: number; prompt: number; tools: number };

export const DEFAULT_SKILL_LIMITS: SkillLimits = {
  perUser: 20,
  name: 40,
  when: 200,
  prompt: 2000,
  tools: 6,
};

export const emptySkillForm = (): TAlterCustomSkillInput => ({
  name: "",
  when: "",
  prompt: "",
  tools: [],
});

export const skillVisibilityLabel = (visibility: TAlterCustomSkillVisibility) =>
  visibility === "school" ? "학교 공식" : visibility === "shared" ? "학교 교사와 공유" : "나만";

/** 만들 때 고를 수 있는 공개 범위. 학교 공식은 학교 관리자만. */
export const creatableVisibilities = (isStaff: boolean): TAlterCustomSkillVisibility[] =>
  isStaff ? ["personal", "shared", "school"] : ["personal", "shared"];

/** 저장 전에 화면에서 알려 줄 문제. 없으면 "". 서버가 같은 규칙으로 다시 본다. */
export const skillFormError = (form: TAlterCustomSkillInput, limits: SkillLimits = DEFAULT_SKILL_LIMITS) => {
  if (!form.name.trim()) return "스킬 이름을 적어 주세요.";
  if (form.name.trim().length > limits.name) return `스킬 이름은 ${limits.name}자까지입니다.`;
  if (form.when.trim().length > limits.when) return `쓰는 때는 ${limits.when}자까지입니다.`;
  if (!form.prompt.trim()) return "절차를 적어 주세요.";
  if (form.prompt.trim().length > limits.prompt) return `절차는 ${limits.prompt}자까지입니다.`;
  if (form.tools.length === 0) return "도구를 하나 이상 고르세요.";
  if (form.tools.length > limits.tools) return `도구는 ${limits.tools}개까지 고를 수 있습니다.`;
  return "";
};

/** 도구 체크를 켜고 끈다. 상한에 닿으면 더 켜지 않는다. */
export const toggleSkillTool = (tools: string[], name: string, max: number) => {
  if (tools.includes(name)) return tools.filter((tool) => tool !== name);
  if (tools.length >= max) return tools;
  return [...tools, name];
};

export const formFromSkill = (skill: TAlterCustomSkill): TAlterCustomSkillInput => ({
  name: skill.name,
  when: skill.when,
  prompt: skill.prompt,
  tools: skill.tools.slice(),
});

/** 내 스킬이 먼저, 그다음 학교 공식, 공유 순. */
export const sortSkills = (skills: TAlterCustomSkill[]) => {
  const rank = (skill: TAlterCustomSkill) =>
    skill.mine ? 0 : skill.visibility === "school" ? 1 : 2;
  return skills.slice().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "ko"));
};
