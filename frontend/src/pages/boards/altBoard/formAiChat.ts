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

/** 챗봇이 닫힌 학생이 낸 답. 교사가 「대화 없음」과 가려 볼 수 있게 적어 둔다. */
const WITHOUT_AI = { withoutAi: true } as const;

export const isWithoutAiAnswer = (value: unknown) =>
  !!value && typeof value === "object" && (value as Record<string, unknown>).withoutAi === true;

/** 보관 기간이 지나 서버가 대화를 지운 답. 몇 번 나눴는지만 남아 있다. */
export const isExpiredAiChat = (value: unknown) =>
  !!value && typeof value === "object" && !!(value as Record<string, unknown>).expiredAt;

/** 낼 답: 챗봇이 닫혀 있고 나눈 대화가 없으면 「AI 없이 함」으로 적는다. */
export const markWithoutAi = (
  fields: { _id: string; type: string; permission?: string }[],
  data: Record<string, any>
) => {
  const closed = fields.filter(
    (field) => isAiChatFieldType(field.type) && field.permission === "respondent" && !parseAiChatSummary(data[field._id]) && !isExpiredAiChat(data[field._id])
  );
  return closed.length ? { ...data, ...Object.fromEntries(closed.map((field) => [field._id, WITHOUT_AI])) } : data;
};

export const isAiChatRequiredMet = (value: unknown) => {
  if (isExpiredAiChat(value)) return true;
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
  if (isWithoutAiAnswer(value)) return i18n.t("forms:aiChat.withoutAi");
  if (isExpiredAiChat(value)) return i18n.t("forms:aiChat.expired");
  const summary = parseAiChatSummary(value);
  if (!summary) return "";
  const n = summary.studentMessageCount || 0;
  const preview = (summary.lastMessagePreview || "").trim();
  const label = n > 0 ? i18n.t(n === 1 ? "forms:aiChat.turnsOne" : "forms:aiChat.turnsMany", { n }) : i18n.t("forms:misc.noChat");
  return preview ? `${label} · ${preview}` : label;
};
