/**
 * AI 제공자 안내 (소유자 기본 모델·아카데미 자체 키 화면 공용)
 */
import i18n from "i18n";

export type TProvider = "openai" | "anthropic" | "gemini";

export const PROVIDER_INFO: Record<
  TProvider,
  {
    label: string;
    shortLabel: string;
    keyUrl: string;
    keyUrlLabel: string;
    defaultModel: string;
    meta: string;
    note?: string;
    testOnly?: boolean;
  }
> = {
  openai: {
    label: "OpenAI",
    shortLabel: "OpenAI",
    keyUrl: "https://platform.openai.com/api-keys",
    get keyUrlLabel() {
      return i18n.t("owner:ai.provider.openaiKeyUrl");
    },
    // 키 저장 전 임시값. 저장/로드 시 해당 키의 실제 목록으로 교체됨
    defaultModel: "gpt-4o-mini",
    get meta() {
      return i18n.t("owner:ai.provider.recommended");
    },
  },
  anthropic: {
    label: "Anthropic (Claude)",
    shortLabel: "Anthropic",
    keyUrl: "https://console.anthropic.com/settings/keys",
    get keyUrlLabel() {
      return i18n.t("owner:ai.provider.anthropicKeyUrl");
    },
    // 키 저장 전 임시값. 저장/로드 시 해당 키의 실제 목록으로 교체됨
    defaultModel: "claude-sonnet-5-5",
    get meta() {
      return i18n.t("owner:ai.provider.recommended");
    },
  },
  gemini: {
    get label() {
      return i18n.t("owner:ai.provider.geminiLabel");
    },
    shortLabel: "Google Gemini",
    keyUrl: "https://aistudio.google.com/app/apikey",
    get keyUrlLabel() {
      return i18n.t("owner:ai.provider.geminiKeyUrl");
    },
    defaultModel: "gemini-3.6-flash",
    get meta() {
      return i18n.t("owner:ai.provider.testOnly");
    },
    testOnly: true,
    get note() {
      return i18n.t("owner:ai.provider.geminiNote");
    },
  },
};
