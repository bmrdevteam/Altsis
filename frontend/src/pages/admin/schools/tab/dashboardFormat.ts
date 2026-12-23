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
  const d = new Date(dateStr + "T00:00:00");
  return `${d.getMonth() + 1}/${d.getDate()}`;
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
export const AI_FEATURE_LABELS: Record<string, string> = {
  chat: "Alter 대화",
  agent: "Alter 에이전트",
  search: "학사 검색",
  "alter-web-search": "웹 검색",
  "alter-image-gen": "이미지 생성",
  prompt_refine: "프롬프트 다듬기",
  "form-ai-chat": "양식 AI 대화",
  form_draft: "양식 초안",
  form_response_draft: "양식 응답 초안",
  syllabus_draft: "강의계획서 초안",
  syllabus_review: "강의계획서 검토",
  guidelines_template: "작성 지침 템플릿",
  evaluation_draft: "평가 초안",
  assessment_grade: "평가 채점",
  archive_draft: "기록 초안",
  document_draft: "문서 초안",
  document_review: "문서 검토",
  activity_draft: "활동 초안",
  skill_review: "스킬 결과 점검",
  unknown: "기타",
};

export const aiFeatureLabel = (feature: string): string =>
  AI_FEATURE_LABELS[feature] || feature || "기타";
