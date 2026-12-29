import i18n from "i18n";
import {
  TAiLibraryItem,
  TAiLibraryKind,
  TAiLibraryVisibility,
  TAlterSkillId,
} from "types/schools";
import { isLibraryStaffAuth } from "./libraryAccess";
import { TSchoolManagerUser } from "utils/schoolManager";

export type TLibraryListFilter =
  | "all"
  | TAiLibraryKind
  | TAiLibraryVisibility;

export const INSTRUCTION_CHAR_HINT = 2400;

export type TLibraryChipTone =
  | "All"
  | "Draft"
  | "Optional"
  | "Direct"
  | "Scheduled"
  | "Submitted"
  | "Pending"
  | "Closed"
  | "Activity"
  | "Form"
  | "Deck"
  | "Sheet" | "Site"
  | "Grade";

export const ALL_SKILLS_TONE: TLibraryChipTone = "All";

export const LIBRARY_SKILL_LABELS: Array<{
  id: TAlterSkillId;
  labelKey: `pages:alterLibrary.skill.${"chat" | "syllabus" | "evaluation" | "archive" | "document" | "documentReview" | "formResponse" | "activity" | "form" | "deck" | "sheet" | "site" | "grade" | "search"}`;
  tone: TLibraryChipTone;
}> = [
  { id: "chat", labelKey: "pages:alterLibrary.skill.chat", tone: "Closed" },
  { id: "syllabus-draft", labelKey: "pages:alterLibrary.skill.syllabus", tone: "Direct" },
  { id: "evaluation-draft", labelKey: "pages:alterLibrary.skill.evaluation", tone: "Pending" },
  { id: "archive-draft", labelKey: "pages:alterLibrary.skill.archive", tone: "Draft" },
  { id: "document-draft", labelKey: "pages:alterLibrary.skill.document", tone: "Optional" },
  { id: "document-review", labelKey: "pages:alterLibrary.skill.documentReview", tone: "Scheduled" },
  { id: "form-response-draft", labelKey: "pages:alterLibrary.skill.formResponse", tone: "Submitted" },
  { id: "activity-draft", labelKey: "pages:alterLibrary.skill.activity", tone: "Activity" },
  { id: "form-draft", labelKey: "pages:alterLibrary.skill.form", tone: "Form" },
  { id: "deck-draft", labelKey: "pages:alterLibrary.skill.deck", tone: "Deck" },
  { id: "sheet-draft", labelKey: "pages:alterLibrary.skill.sheet", tone: "Sheet" },
  { id: "site-draft", labelKey: "pages:alterLibrary.skill.site", tone: "Site" },
  { id: "assessment-grade", labelKey: "pages:alterLibrary.skill.grade", tone: "Grade" },
  { id: "search", labelKey: "pages:alterLibrary.skill.search", tone: "All" },
];

export const skillLabel = (id: string) =>
  ((key) => (key ? i18n.t(key) : id))(LIBRARY_SKILL_LABELS.find((s) => s.id === id)?.labelKey);

/** 배지 순서는 고른 차례가 아니라 스킬 목록의 차례다(항목마다 순서가 달라 견주기 어려웠다). */
export const orderedSkillTags = <T extends string>(tags: T[] = []): T[] => {
  const at = (id: string) => ((i) => (i < 0 ? LIBRARY_SKILL_LABELS.length : i))(LIBRARY_SKILL_LABELS.findIndex((s) => s.id === id));
  return [...tags].sort((a, b) => at(a) - at(b));
};

export const kindTone = (kind: TAiLibraryKind): TLibraryChipTone => (kind === "instruction" ? "Draft" : "Optional");

export const visibilityTone = (item: TAiLibraryItem): TLibraryChipTone =>
  item.visibility === "personal" ? "Direct" : item.visibility === "shared" ? "Scheduled" : "Submitted";

export const skillTone = (id: string): TLibraryChipTone =>
  LIBRARY_SKILL_LABELS.find((s) => s.id === id)?.tone || "Optional";

export const isSchoolOfficialItem = (item: TAiLibraryItem) =>
  !item.visibility || item.visibility === "school";

export const visibilityLabel = (item: TAiLibraryItem) => {
  if (item.visibility === "personal") return i18n.t("pages:alterLibrary.vis.personal");
  if (item.visibility === "shared") return i18n.t("pages:alterLibrary.vis.shared");
  return i18n.t("pages:alterLibrary.vis.school");
};

export const kindLabel = (kind: TAiLibraryKind) =>
  kind === "instruction" ? i18n.t("pages:alterLibrary.kind.instruction") : i18n.t("pages:alterLibrary.kind.learning");

export const filterLibraryItems = (
  items: TAiLibraryItem[],
  {
    keyword = "",
    filter = "all",
  }: { keyword?: string; filter?: TLibraryListFilter }
) => {
  const q = keyword.trim().toLowerCase();
  return items.filter((item) => {
    if (filter === "instruction" || filter === "learning") {
      if (item.kind !== filter) return false;
    } else if (filter === "personal") {
      if (item.visibility !== "personal") return false;
    } else if (filter === "shared") {
      if (item.visibility !== "shared") return false;
    } else if (filter === "school") {
      if (!isSchoolOfficialItem(item)) return false;
    }
    if (!q) return true;
    const hay = [
      item.title,
      item.content,
      item.ownerName,
      item.ownerId,
      kindLabel(item.kind),
      visibilityLabel(item),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
};

export const libraryFilterCounts = (items: TAiLibraryItem[]) => ({
  all: items.length,
  instruction: items.filter((i) => i.kind === "instruction").length,
  learning: items.filter((i) => i.kind === "learning").length,
  personal: items.filter((i) => i.visibility === "personal").length,
  shared: items.filter((i) => i.visibility === "shared").length,
  school: items.filter((i) => isSchoolOfficialItem(i)).length,
});

export const canEditLibraryItem = (
  item: TAiLibraryItem,
  {
    userId,
    auth,
    user,
    schoolId,
  }: {
    userId?: string;
    auth?: string | null;
    user?: TSchoolManagerUser;
    schoolId?: string;
  }
) => {
  const staff = isLibraryStaffAuth(auth, user, schoolId);
  if (isSchoolOfficialItem(item)) return staff;
  if (item.visibility === "shared") {
    return staff || String(item.owner) === String(userId);
  }
  if (item.visibility === "personal") {
    return String(item.owner) === String(userId);
  }
  return false;
};

export const canPromoteLibraryItem = (
  item: TAiLibraryItem,
  auth?: string | null,
  user?: TSchoolManagerUser,
  schoolId?: string
) => isLibraryStaffAuth(auth, user, schoolId) && item.visibility === "shared";
