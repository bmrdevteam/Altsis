/**
 * 모델 성능 칩(기본 성능 ▾ · 고성능 ▾). 고성능이면 문서·활동·강의계획서 본문을 상위 모델이 쓰고, 그만큼 Alt를 많이 쓴다(배수를 목록에 적는다).
 * 본문을 쓰지 않는 모드(챗봇·점검 등)에서는 달라지는 것이 없어 보이지 않는다. 고른 값은 이 기기에 사용자별로 남는다.
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import type { TAlterSkillId } from "contexts/alterContext";
import type { TMyAiUsage } from "types/dashboard";
import ModeChip from "./ModeChip";

type TQuality = "base" | "upper";
const QUALITIES: TQuality[] = ["base", "upper"];
const WRITING_SKILLS: TAlterSkillId[] = ["agent", "document-draft", "activity-draft", "syllabus-draft", "deck-draft"];
const keyOf = (userId?: string) => `alterQuality:${userId || ""}`;

const saved = (userId?: string): TQuality => {
  try {
    return localStorage.getItem(keyOf(userId)) === "upper" ? "upper" : "base";
  } catch {
    return "base";
  }
};

export const useAlterQuality = (userId: string | undefined, upper: TMyAiUsage["upper"]) => {
  const [picked, setPicked] = useState<TQuality>(() => saved(userId));
  useEffect(() => setPicked(saved(userId)), [userId]);
  const showsOn = (skill: TAlterSkillId) => Boolean(upper) && WRITING_SKILLS.includes(skill);
  return {
    value: picked,
    rate: upper?.rate || 1,
    showsOn,
    pick: (next: TQuality) => {
      setPicked(next);
      try {
        localStorage.setItem(keyOf(userId), next);
      } catch {
        /* 저장하지 못해도 이번에는 고른 대로 쓴다 */
      }
    },
    /** 턴 요청에 싣는 칸. 칩이 보이지 않는 모드에서는 싣지 않는다. */
    requestFields: (skill: TAlterSkillId): { quality?: "upper" } => (picked === "upper" && showsOn(skill) ? { quality: "upper" } : {}),
  };
};

type Props = {
  quality: ReturnType<typeof useAlterQuality>;
  skill: TAlterSkillId;
  chipClass: string;
  disabled?: boolean;
};

export const QualityChip = ({ quality, skill, chipClass, disabled }: Props) =>
  quality.showsOn(skill) ? (
    <ModeChip
      modes={QUALITIES}
      mode={quality.value}
      pressed
      label={(one) => i18n.t(one === "upper" ? "alter:quality.upper" : "alter:quality.base")}
      itemLabel={(one) => (one === "upper" ? i18n.t("alter:quality.upperItem", { n: quality.rate }) : i18n.t("alter:quality.base"))}
      ariaLabel={i18n.t("alter:quality.aria")}
      chipClass={() => chipClass}
      onPick={quality.pick}
      disabled={disabled}
    />
  ) : null;
