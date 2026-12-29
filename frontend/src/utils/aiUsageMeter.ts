import { TMyAiUsage } from "types/dashboard";

export type TAiUsageMeter = {
  used: number;
  limit: number | null;
  ratio: number | null;
  exceeded: boolean;
  warn: boolean;
};

export const getUsageMeter = (usage: TMyAiUsage): TAiUsageMeter => {
  const used = usage.usedAlts ?? 0;
  const limit =
    usage.limitEnabled && usage.limitAlts != null && usage.limitAlts > 0
      ? usage.limitAlts
      : null;
  const ratio = limit != null ? Math.min(1, used / limit) : null;
  const exceeded = limit != null && used >= limit;
  const warn = !exceeded && ratio != null && ratio >= 0.8;
  return { used, limit, ratio, exceeded, warn };
};

/** 오늘 남은 사용량 %. 한도가 없으면 null, 있으면 0–100 사이 정수 */
export const remainingPercent = (
  meter: Pick<TAiUsageMeter, "used" | "limit">
): number | null => {
  if (meter.limit == null || meter.limit <= 0) return null;
  const pct = Math.round((1 - meter.used / meter.limit) * 100);
  return Math.min(100, Math.max(0, pct));
};
