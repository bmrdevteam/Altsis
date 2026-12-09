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

/** 학원 간 공유용 파일 형식. 만든 사람·학교·공개 범위는 넣지 않는다. */
export const SKILL_EXPORT_FORMAT = "altsis.alter-skill";
export const SKILL_EXPORT_VERSION = 1;
export const SKILL_IMPORT_MAX_BYTES = 20000;

export const skillExportData = (skill: TAlterCustomSkill) => ({
  format: SKILL_EXPORT_FORMAT,
  version: SKILL_EXPORT_VERSION,
  name: skill.name,
  when: skill.when || "",
  prompt: skill.prompt,
  tools: skill.tools.slice(),
});

export const skillExportFilename = (name: string) =>
  `alter-skill-${(name.trim() || "skill").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 40)}.json`;

export type SkillImportResult =
  | { ok: true; form: TAlterCustomSkillInput; droppedTools: string[] }
  | { ok: false; error: string };

/**
 * 가져온 파일을 새 스킬 입력 칸으로 바꾼다. 저장은 하지 않는다.
 * 이 학원에 없는 도구와 상한을 넘는 도구는 빼고 알려 준다. 길이 규칙은 저장할 때 다시 본다.
 */
export const parseSkillImport = (
  text: string,
  toolNames: string[],
  limits: SkillLimits = DEFAULT_SKILL_LIMITS
): SkillImportResult => {
  if (text.length > SKILL_IMPORT_MAX_BYTES) return { ok: false, error: "파일이 너무 큽니다." };
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "JSON 파일이 아닙니다." };
  }
  if (!data || typeof data !== "object" || data.format !== SKILL_EXPORT_FORMAT) {
    return { ok: false, error: "Alter 스킬 파일이 아닙니다." };
  }
  if (data.version !== SKILL_EXPORT_VERSION) {
    return { ok: false, error: "이 버전의 스킬 파일은 가져올 수 없습니다." };
  }
  const asText = (value: unknown) => (typeof value === "string" ? value : "");
  const name = asText(data.name).trim();
  const prompt = asText(data.prompt);
  if (!name || !prompt.trim()) return { ok: false, error: "스킬 이름이나 절차가 비어 있습니다." };
  const wanted: string[] = Array.isArray(data.tools)
    ? Array.from(new Set(data.tools.filter((tool: unknown): tool is string => typeof tool === "string")))
    : [];
  const known = wanted.filter((tool) => toolNames.includes(tool));
  const tools = known.slice(0, limits.tools);
  const droppedTools = wanted.filter((tool) => !tools.includes(tool));
  return { ok: true, form: { name, when: asText(data.when), prompt, tools }, droppedTools };
};
