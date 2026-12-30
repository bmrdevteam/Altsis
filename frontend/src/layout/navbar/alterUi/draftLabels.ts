import i18n from "i18n";
import type { TAlterSkillId } from "contexts/alterContext";
import { ACTIVITY_FORM_TYPES, DOCUMENT_DOC_TYPES, SKILL_LABEL } from "./draftUi";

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

const DOC_TYPE_IDS = ["manual", "notice", "minutes", "checklist", "table", "lesson", "general"] as const;
const ACTIVITY_TYPE_IDS = ["survey", "quiz", "application", "checklist", "interactive", "assessment", "general"] as const;

export const docTypeName = (docType?: string) => {
  const known = DOC_TYPE_IDS.find((id) => id === docType);
  return known ? i18n.t(`alter:docType.${known}`) : docType || "";
};
export const activityFormTypeName = (formType?: string) => {
  const known = ACTIVITY_TYPE_IDS.find((id) => id === formType);
  return known ? i18n.t(`alter:activityType.${known}`) : formType || "";
};
/** 고르는 목록: id는 그대로, 이름만 화면 언어로. */
/** 고르지 않은 상태. 요청을 읽고 정한다. */
const byRequest = () => ({ id: "", label: i18n.t("alter:prep.byRequest") });
export const documentDocTypes = () => [byRequest(), ...DOCUMENT_DOC_TYPES.map((t) => ({ id: t.id, label: docTypeName(t.id) }))];
export const activityFormTypes = () => [byRequest(), ...ACTIVITY_FORM_TYPES.map((t) => ({ id: t.id, label: activityFormTypeName(t.id) }))];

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
