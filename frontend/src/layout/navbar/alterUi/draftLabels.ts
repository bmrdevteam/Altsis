import i18n from "i18n";
import type { TAlterSkillId } from "contexts/alterContext";
import { SKILL_LABEL } from "./draftUi";
import { shapeOf } from "./shapes";
import { plainSetupWord } from "./setupWords";

/**
 * 화면에 보이는 이름(언어에 따라 사전에서 찾는다).
 * draftUi의 SKILL_LABEL·docTypeLabel 등은 설정 기록에 저장되거나 Alter에게 알려 주는 한국어 값이라 그대로 두고,
 * 화면에 그릴 때만 이 함수들을 쓴다.
 */
export const skillName = (id: TAlterSkillId) => i18n.t(`alter:skill.${id}`);

/** 말풍선 태그·목록의 스킬 이름. 칩이 없는 스킬도 도구 id가 그대로 보이지 않게 한다. */
export const skillDisplayName = (skill?: string) => {
  if (!skill) return "";
  if (skill === "syllabus-review") return skillName("syllabus-draft");
  if (skill in SKILL_LABEL) return skillName(skill as TAlterSkillId);
  return skill === "generate_image" ? i18n.t("alter:skill.image") : skill;
};

export const skillChipHint = (id: TAlterSkillId) => i18n.t(`alter:skillHint.${id}`);

const REVIEW_LEVELS = ["good", "fair", "needs_work", "empty"] as const;
export const reviewLevelLabel = (level?: string) => {
  const known = REVIEW_LEVELS.find((l) => l === level);
  return known ? i18n.t(`alter:reviewLevel.${known}`) : "";
};

/** 지금은 고를 수 없는 옛 형태. 저장된 초안에 남아 있어 이름은 보인다. */
const OLD_DOC_TYPES = ["checklist", "table", "lesson", "general"] as const;
const OLD_ACTIVITY_TYPES = ["checklist", "interactive"] as const;

export const docTypeName = (docType?: string) => {
  const shape = shapeOf("document", docType);
  const old = OLD_DOC_TYPES.find((id) => id === docType);
  return shape ? plainSetupWord(shape.name) : old ? i18n.t(`alter:docType.${old}`) : docType || "";
};
export const activityFormTypeName = (formType?: string) => {
  const shape = shapeOf("activity", formType);
  const old = OLD_ACTIVITY_TYPES.find((id) => id === formType);
  return shape ? plainSetupWord(shape.name) : old ? i18n.t(`alter:activityType.${old}`) : formType || "";
};

export const adminFormTypeName = (formType?: string) =>
  formType === "syllabus"
    ? i18n.t("alter:formKind.syllabus")
    : formType === "print"
      ? i18n.t("alter:formKind.print")
      : formType === "timetable"
        ? i18n.t("alter:formKind.timetable")
        : formType
          ? i18n.t("alter:formKind.other")
          : "";
