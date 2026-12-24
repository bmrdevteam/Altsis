/**
 * Alter 대화 목록·말풍선의 이름과 시각(AlterPanel에서 옮김: 큰 파일 래칫). 화면 상태를 읽지 않는 글자 계산만.
 */
import { givenScreenName } from "./screenLabel";
import i18n from "i18n";
import { intlLocale } from "i18n/format";
import type { TAlterSkillId } from "contexts/alterContext";
import { SKILL_LABEL } from "./draftUi";
import { skillDisplayName } from "./draftLabels";

export const formatAlterListTime = (dateString?: string) => {
  if (!dateString) return "";
  const date = new Date(dateString);
  const now = new Date();
  const diffDays = Math.floor(
    (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (diffDays === 0) {
    return date.toLocaleTimeString(intlLocale(), {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  if (diffDays === 1) return i18n.t("alter:history.yesterday");
  if (diffDays < 7) return i18n.t("alter:history.daysAgo", { n: diffDays });
  return date.toLocaleDateString(intlLocale(), {
    month: "short",
    day: "numeric",
  });
};

export const formatBubbleTime = (dateString?: string) => {
  if (!dateString) return "";
  return new Date(dateString).toLocaleTimeString(intlLocale(), {
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** 칩이 없는 스킬 이름. 말풍선에 도구 id가 그대로 보이지 않게 한다. */
/** 저장되는 머리 제목에 쓰는 한국어 이름(화면에는 draftLabels.skillDisplayName). */
const EXTRA_SKILL_LABEL: Record<string, string> = {
  generate_image: "이미지",
};

export const skillLabel = (skill?: string) => {
  if (!skill) return "";
  if (skill === "syllabus-review") return SKILL_LABEL["syllabus-draft"];
  if (skill in SKILL_LABEL) return SKILL_LABEL[skill as TAlterSkillId];
  return EXTRA_SKILL_LABEL[skill] || skill;
};

export const normalizeSkillId = (skill?: string): TAlterSkillId => {
  if (skill === "syllabus-review") return "syllabus-draft";
  if (skill && skill in SKILL_LABEL) return skill as TAlterSkillId;
  return "chat";
};

export const conversationListTitle = (c: {
  contextLabel?: string;
  lastSkill?: string;
  title?: string;
  titleCustom?: boolean;
}) => {
  // 제목은 첫 요청으로 지은 것을 먼저 쓴다. 화면 이름은 목록 줄의 작은 표시로 따로 보인다(#707).
  const title = c.title?.trim();
  if (c.titleCustom && title) return title;
  if (title && title !== "새 대화") return title;
  return shownScreen(c.contextLabel) || skillDisplayName(c.lastSkill) || i18n.t("alter:history.conversation");
};
// 대화에 저장된 화면 이름(한국어 값)은 그대로 두고, 목록에 그릴 때만 화면 언어로 바꾼다(#2728). 사용자 글이 낀 조각은 그대로다.
const shownScreen = (label?: string) => (label?.trim() ? givenScreenName(label.trim()) : "");

/** 목록 줄에 붙일 화면 이름. 제목과 같으면 두 번 쓰지 않는다. */
export const listScreenTag = (c: { contextLabel?: string; title?: string; titleCustom?: boolean }) => {
  const label = shownScreen(c.contextLabel);
  return label && label !== conversationListTitle(c) ? label : "";
};
