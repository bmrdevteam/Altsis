/**
 * 모델 칩(기본 모델 ▾ · 고급 모델 ▾). 고급 모델을 고르면 그 뒤의 요청을 모두 고급 모델이 처리하고, 그만큼 Alt를 많이 쓴다.
 * 배수는 여기에 적지 않는다. 관리자 화면(플랜)에만 보인다(2026-12-26 사용자).
 * 고를 고급 모델이 없는 학원에서만 보이지 않는다. 고른 값은 이 기기에 사용자별로 남는다.
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import type { TMyAiUsage } from "types/dashboard";
import ModeChip from "./ModeChip";

type TQuality = "base" | "upper";
const QUALITIES: TQuality[] = ["base", "upper"];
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
  return {
    value: picked,
    baseName: upper?.baseName || "",
    upperName: upper?.name || "",
    available: Boolean(upper),
    pick: (next: TQuality) => {
      setPicked(next);
      try {
        localStorage.setItem(keyOf(userId), next);
      } catch {
        /* 저장하지 못해도 이번에는 고른 대로 쓴다 */
      }
    },
    /** 요청에 싣는 칸 */
    requestFields: (): { quality?: "upper" } => (picked === "upper" && upper ? { quality: "upper" } : {}),
  };
};

type Props = {
  quality: ReturnType<typeof useAlterQuality>;
  chipClass: string;
  disabled?: boolean;
};

export const QualityChip = ({ quality, chipClass, disabled }: Props) =>
  quality.available ? (
    <ModeChip
      modes={QUALITIES}
      mode={quality.value}
      pressed
      label={(one) => i18n.t(one === "upper" ? "alter:quality.upper" : "alter:quality.base")}
      itemHint={(one) => (one === "upper" ? [quality.upperName, i18n.t("alter:quality.upperUse")] : [quality.baseName])}
      ariaLabel={i18n.t("alter:quality.aria")}
      chipClass={() => chipClass}
      onPick={quality.pick}
      disabled={disabled}
    />
  ) : null;
