/**
 * 대화 카드의 색과 그림(「색」 시안). 카드가 하는 일을 색 하나와 그림 하나로 알아본다.
 * 색 값은 ToneCard.module.scss의 tone* 클래스 한 곳에 있고, 여기서는 무엇이 어느 색인지만 정한다.
 */
import type { TAlterSkillId } from "contexts/alterContext";
import type { TAnswerIcon } from "./answerIcons";
import type { TAlterDraftResult } from "./types";

export type TCardTone =
  | "evaluation"
  | "grade"
  | "archive"
  | "document"
  | "review"
  | "response"
  | "activity"
  | "course"
  | "form"
  | "deck"
  | "sheet"
  | "web"
  | "event"
  | "agent"
  | "custom"
  | "done"
  | "closed"
  | "danger";

export type TCardLook = { tone: TCardTone; icon: TAnswerIcon };

const SKILL_LOOK: Partial<Record<TAlterSkillId, TCardLook>> = {
  "syllabus-draft": { tone: "course", icon: "lesson" },
  "evaluation-draft": { tone: "evaluation", icon: "award" },
  "archive-draft": { tone: "archive", icon: "student" },
  "document-draft": { tone: "document", icon: "page" },
  "document-review": { tone: "review", icon: "inspect" },
  "form-response-draft": { tone: "response", icon: "write" },
  "activity-draft": { tone: "activity", icon: "checklist" },
  "form-draft": { tone: "form", icon: "fields" },
  "deck-draft": { tone: "deck", icon: "screen" },
  "sheet-draft": { tone: "sheet", icon: "table" },
  "site-draft": { tone: "web", icon: "globe" },
  "image-draft": { tone: "web", icon: "image" },
  "assessment-grade": { tone: "grade", icon: "marked" },
  search: { tone: "agent", icon: "search" },
};

/** 직접 만든 「내 스킬」 */
export const CUSTOM_LOOK: TCardLook = { tone: "custom", icon: "saved" };

export const AGENT_LOOK: TCardLook = { tone: "agent", icon: "bolt" };

/** 스킬 칩·설정 카드·작업 중 카드의 색 */
export const skillLook = (skill?: string | null): TCardLook => SKILL_LOOK[skill as TAlterSkillId] || AGENT_LOOK;

/** 초안 종류(draft.kind) → 그 초안을 만드는 스킬. 결과 카드는 설정 카드와 같은 색이어야 한 장으로 읽힌다. */
const DRAFT_SKILL: Record<string, TAlterSkillId> = {
  syllabus: "syllabus-draft",
  evaluation: "evaluation-draft",
  archive: "archive-draft",
  document: "document-draft",
  "form-response": "form-response-draft",
  activity: "activity-draft",
  form: "form-draft",
  deck: "deck-draft",
  sheet: "sheet-draft",
  site: "site-draft",
  "assessment-grade": "assessment-grade",
  search: "search",
};
export const draftLook = (draft?: Pick<TAlterDraftResult, "kind"> | null): TCardLook => skillLook(DRAFT_SKILL[String(draft?.kind || "")]);

/** 확인 카드: 스킬이면 그 스킬의 색, 도구면 id의 낱말로 고른다. 되돌릴 수 없는 일은 무엇이든 붉은색이다. */
const TOOL_LOOKS: Array<[RegExp, TCardLook]> = [
  [/generate_image/, { tone: "web", icon: "image" }],
  [/calendar|event|schedule|reminder|routine/, { tone: "event", icon: "schedule" }],
  [/evaluation|grade/, { tone: "evaluation", icon: "award" }],
  [/record|archive/, { tone: "archive", icon: "student" }],
  [/syllabus|course|classroom|enroll/, { tone: "course", icon: "lesson" }],
  [/form/, { tone: "form", icon: "fields" }],
  [/activity/, { tone: "activity", icon: "checklist" }],
  [/board|post|document|library/, { tone: "document", icon: "page" }],
];
export const confirmLook = (tool: string | undefined | null, danger: boolean): TCardLook => {
  if (danger) return { tone: "danger", icon: "trash" };
  const id = String(tool || "");
  const skill = SKILL_LOOK[id as TAlterSkillId];
  if (skill) return skill;
  return TOOL_LOOKS.find(([word]) => word.test(id))?.[1] || AGENT_LOOK;
};
