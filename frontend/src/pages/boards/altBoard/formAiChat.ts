import i18n from "i18n";
import {
  TAssessmentGradeChatPayload,
  TFormAiChatSummary,
} from "types/aiChat";

export const isAiChatFieldType = (type?: string) => type === "aiChat";

export const parseAiChatSummary = (value: unknown): TFormAiChatSummary | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const sessionId = String(raw.sessionId || "").trim();
  if (!sessionId) return null;
  return {
    sessionId,
    messageCount: Number(raw.messageCount || 0),
    studentMessageCount: Number(raw.studentMessageCount || 0),
    lastMessagePreview: raw.lastMessagePreview
      ? String(raw.lastMessagePreview)
      : undefined,
    lastMessageAt: raw.lastMessageAt ? String(raw.lastMessageAt) : undefined,
  };
};

export const isAiChatRequiredMet = (value: unknown) => {
  const summary = parseAiChatSummary(value);
  return Number(summary?.studentMessageCount || 0) >= 1;
};

export const isAssessmentGradeChatPayload = (
  payload: unknown
): payload is TAssessmentGradeChatPayload => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return false;
  }
  const raw = payload as TAssessmentGradeChatPayload;
  return raw.kind === "assessment-grade" && !!raw.byField && typeof raw.byField === "object";
};

export const formatAiChatCell = (value: unknown) => {
  const summary = parseAiChatSummary(value);
  if (!summary) return "";
  const n = summary.studentMessageCount || 0;
  const preview = (summary.lastMessagePreview || "").trim();
  const label = n > 0 ? i18n.t(n === 1 ? "forms:aiChat.turnsOne" : "forms:aiChat.turnsMany", { n }) : i18n.t("forms:misc.noChat");
  return preview ? `${label} · ${preview}` : label;
};
