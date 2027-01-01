import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { TDashboardDelta } from "types/dashboard";

export const formatBytes = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
};

export const formatNumber = (n: number): string => n.toLocaleString();

/** Alt usage display (1 Alt = 10,000 tokens) */
export const formatAlt = (n: number): string => {
  if (!Number.isFinite(n) || n === 0) return "0";
  if (n >= 100) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (n >= 10) return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return n.toLocaleString(undefined, {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
};

export const tokensToAlts = (tokens: number, tokensPerAlt = 10000): number => {
  const n = Math.max(0, Number(tokens) || 0);
  const per = tokensPerAlt > 0 ? tokensPerAlt : 10000;
  return Math.round((n / per) * 1e6) / 1e6;
};

export const formatDate = (dateStr: string): string => {
  // 통계의 날짜 열쇠(「YYYY-MM-DD」)를 글자 그대로 「월/일」로 적는다. 달력 날짜라 시간대를 입히지 않는다.
  const [, month, day] = dateStr.split("-");
  return `${Number(month)}/${Number(day)}`;
};

export type DeltaTone = "up" | "down" | "flat" | "none";

export const getDeltaTone = (
  delta: TDashboardDelta | undefined,
  invert = false
): DeltaTone => {
  if (!delta || delta.absolute === null) return "none";
  if (delta.absolute === 0) return "flat";
  const positiveIsGood = !invert;
  if (delta.absolute > 0) return positiveIsGood ? "up" : "down";
  return positiveIsGood ? "down" : "up";
};

export const formatDeltaPercent = (
  delta: TDashboardDelta | undefined
): string | null => {
  if (!delta || delta.percent === null) return null;
  const sign = delta.percent > 0 ? "+" : "";
  return `${sign}${delta.percent}%`;
};

/** Response-time health for status coloring */
export const responseTimeStatus = (
  ms: number
): "success" | "warning" | "error" => {
  if (ms <= 200) return "success";
  if (ms <= 500) return "warning";
  return "error";
};

/** AI 사용 기록의 기능 값(`FEATURE_PROFILES`의 feature 등)을 화면 말로. 모르는 값은 그대로. */
const AI_FEATURES = [
  "chat",
  "agent",
  "search",
  "alter-web-search",
  "alter-image-gen",
  "prompt_refine",
  "form-ai-chat",
  "form_draft",
  "deck_draft",
  "sheet_draft",
  "site_draft",
  "form_response_draft",
  "syllabus_draft",
  "syllabus_review",
  "guidelines_template",
  "evaluation_draft",
  "assessment_grade",
  "archive_draft",
  "document_draft",
  "document_review",
  "talk_notes",
  "meeting_minutes",
  "activity_draft",
  "skill_review",
  "unknown",
] as const;
type TAiFeature = (typeof AI_FEATURES)[number];

export const aiFeatureLabel = (feature: string): string =>
  (AI_FEATURES as readonly string[]).includes(feature)
    ? i18n.t(`admin:dashboard.feature.${feature as TAiFeature}` as const)
    : feature || i18n.t("admin:dashboard.feature.unknown");

/**
 * 기능별 사용량 줄의 이름. 서버가 붙인 한국어 이름(`label`)은 한국어 화면에서만 그대로 쓰고,
 * 다른 언어 화면은 기능 값으로 사전을 찾는다(사전에 없는 값이면 서버 이름).
 */
export const aiFeatureName = (feature: string, serverLabel?: string): string =>
  serverLabel && (i18n.language === DEFAULT_LOCALE || !(AI_FEATURES as readonly string[]).includes(feature))
    ? serverLabel
    : aiFeatureLabel(feature);
