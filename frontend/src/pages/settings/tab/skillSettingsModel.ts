import i18n from "i18n";
import { formatDateWith } from "i18n/format";
import { screenParts } from "i18n/schoolTime";
import { DEFAULT_LOCALE } from "i18n/locale";
import {
  TAlterCustomSkill,
  TAlterCustomSkillInput,
  TAlterCustomSkillVersion,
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
  i18n.t(`settings:skill.visibility.${visibility}` as const);

/** 만들 때 고를 수 있는 공개 범위. 학교 공식은 학교 관리자만. */
export const creatableVisibilities = (isStaff: boolean): TAlterCustomSkillVisibility[] =>
  isStaff ? ["personal", "shared", "school"] : ["personal", "shared"];

/** 저장 전에 화면에서 알려 줄 문제. 없으면 "". 서버가 같은 규칙으로 다시 본다. */
export const skillFormError = (form: TAlterCustomSkillInput, limits: SkillLimits = DEFAULT_SKILL_LIMITS) => {
  if (!form.name.trim()) return i18n.t("settings:skill.error.name");
  if (form.name.trim().length > limits.name) return i18n.t("settings:skill.error.nameMax", { n: limits.name });
  if (form.when.trim().length > limits.when) return i18n.t("settings:skill.error.whenMax", { n: limits.when });
  if (!form.prompt.trim()) return i18n.t("settings:skill.error.prompt");
  if (form.prompt.trim().length > limits.prompt) return i18n.t("settings:skill.error.promptMax", { n: limits.prompt });
  if (form.tools.length === 0) return i18n.t("settings:skill.error.tools");
  if (form.tools.length > limits.tools) return i18n.t(limits.tools === 1 ? "settings:skill.error.toolsMaxOne" : "settings:skill.error.toolsMaxMany", { n: limits.tools });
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
export const SKILL_IMPORT_MAX_BYTES = 64 * 1024;

// 서버(alterCustomSkills.js)와 같은 정리. 읽어 보는 글과 저장되는 글이 같아야 한다.
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g;
const cleanLine = (value: string) =>
  value.normalize("NFC").replace(INVISIBLE_RE, "").replace(/\s+/g, " ").trim();
const cleanProcedure = (value: string) =>
  value
    .normalize("NFC")
    .replace(INVISIBLE_RE, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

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
  | { ok: true; form: TAlterCustomSkillInput; droppedTools: number; tooLong: boolean }
  | { ok: false; error: string };

/**
 * 가져온 파일을 새 스킬 입력 칸으로 바꾼다. 저장은 하지 않는다.
 * 서버와 같은 정리를 해서 보여 준다. 이 학원에 없는 도구와 상한을 넘는 도구는 빼고 개수를 알려 준다.
 */
export const parseSkillImport = (
  text: string,
  toolNames: string[],
  limits: SkillLimits = DEFAULT_SKILL_LIMITS
): SkillImportResult => {
  if (text.length > SKILL_IMPORT_MAX_BYTES) return { ok: false, error: i18n.t("settings:skill.fileTooBig") };
  if (toolNames.length === 0) return { ok: false, error: i18n.t("settings:skill.importError.toolsNotLoaded") };
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: i18n.t("settings:skill.importError.notJson") };
  }
  if (!data || typeof data !== "object" || data.format !== SKILL_EXPORT_FORMAT) {
    return { ok: false, error: i18n.t("settings:skill.importError.notSkill") };
  }
  if (data.version !== SKILL_EXPORT_VERSION) {
    return { ok: false, error: i18n.t("settings:skill.importError.version") };
  }
  const asText = (value: unknown) => (typeof value === "string" ? value : "");
  const name = cleanLine(asText(data.name));
  const when = cleanLine(asText(data.when));
  const prompt = cleanProcedure(asText(data.prompt));
  if (!name || !prompt) return { ok: false, error: i18n.t("settings:skill.importError.empty") };
  const raw: unknown[] = Array.isArray(data.tools) ? data.tools : [];
  const tools = Array.from(
    new Set(raw.filter((tool): tool is string => typeof tool === "string" && toolNames.includes(tool)))
  ).slice(0, limits.tools);
  const droppedTools = Array.from(new Set(raw.map((tool) => JSON.stringify(tool)))).length - tools.length;
  const tooLong = name.length > limits.name || when.length > limits.when || prompt.length > limits.prompt;
  return { ok: true, form: { name, when, prompt, tools }, droppedTools, tooLong };
};

export type SkillDiffLine = { kind: "same" | "old" | "now"; text: string };

/**
 * 두 절차문을 줄 단위로 견준다(가장 긴 공통 줄 기준). old는 그 판에만 있는 줄, now는 지금에만 있는 줄.
 * 절차는 2000자까지라 줄 수가 적어 표 계산으로 충분하다.
 */
export const skillLineDiff = (before: string, after: string): SkillDiffLine[] => {
  const a = before ? before.split("\n") : [];
  const b = after ? after.split("\n") : [];
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: SkillDiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ kind: "same", text: a[i] });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ kind: "old", text: a[i] });
      i += 1;
    } else {
      out.push({ kind: "now", text: b[j] });
      j += 1;
    }
  }
  while (i < a.length) out.push({ kind: "old", text: a[i++] });
  while (j < b.length) out.push({ kind: "now", text: b[j++] });
  return out;
};

/** 판과 지금 내용의 차이를 한 줄씩. 같으면 빈 목록. */
export const skillVersionChanges = (
  version: TAlterCustomSkillInput,
  current: TAlterCustomSkillInput,
  toolLabel: (name: string) => string = (name) => name
) => {
  const lines: string[] = [];
  if (version.name !== current.name) lines.push(i18n.t("settings:skill.change.name", { old: version.name, now: current.name }));
  const none = i18n.t("settings:skill.change.none");
  if ((version.when || "") !== (current.when || "")) {
    lines.push(i18n.t("settings:skill.change.when", { old: version.when || none, now: current.when || none }));
  }
  const onlyOld = version.tools.filter((tool) => !current.tools.includes(tool));
  const onlyNow = current.tools.filter((tool) => !version.tools.includes(tool));
  if (onlyOld.length) lines.push(i18n.t("settings:skill.change.onlyOld", { tools: onlyOld.map(toolLabel).join(", ") }));
  if (onlyNow.length) lines.push(i18n.t("settings:skill.change.onlyNow", { tools: onlyNow.map(toolLabel).join(", ") }));
  if (version.prompt !== current.prompt) {
    const diff = skillLineDiff(version.prompt, current.prompt);
    const old = diff.filter((line) => line.kind === "old").length;
    const now = diff.filter((line) => line.kind === "now").length;
    lines.push(i18n.t("settings:skill.change.prompt", { old, now }));
  }
  return lines;
};

/** 판을 저장한 때와 사람. 날짜를 모르면 사람만. */
export const skillVersionTitle = (version: TAlterCustomSkillVersion, now: Date = new Date()) => {
  const by = version.savedByName ? i18n.t("settings:skill.version.savedBy", { name: version.savedByName }) : "";
  if (!version.savedAt) return by || i18n.t("settings:skill.version.untitled");
  const at = new Date(version.savedAt);
  if (Number.isNaN(at.getTime())) return by || i18n.t("settings:skill.version.untitled");
  const parts = screenParts(at);
  const time = `${parts.hour}:${String(parts.minute).padStart(2, "0")}`;
  // 올해면 「12월 3일」, 아니면 「2026년 12월 3일」(영어는 December 3 / December 3, 2026)
  const day = formatDateWith(at, { year: parts.year === screenParts(now).year ? undefined : "numeric", month: "long", day: "numeric" });
  return [`${day} ${time}`, by].filter(Boolean).join(" · ");
};

/**
 * 절차문 경고의 화면 이름. 서버(backend/src/alter/skills/customSkillWarnings.js)가 준 한국어 이름표는 그대로 두고,
 * 다른 언어 화면만 경고 코드로 사전(settings:skill.warning.<code>)을 찾는다. 모르는 코드는 받은 글 그대로.
 */
export const skillWarningLabel = (code: string, label: string) => {
  if (i18n.language === DEFAULT_LOCALE) return label;
  const key = `settings:skill.warning.${code}`;
  return i18n.exists(key) ? i18n.t(key as "settings:skill.warning.hide") : label;
};
