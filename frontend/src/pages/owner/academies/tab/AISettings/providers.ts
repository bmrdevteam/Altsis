/**
 * AI 제공자 안내 (소유자 기본 모델·아카데미 자체 키 화면 공용)
 */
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
    keyUrlLabel: "OpenAI Platform에서 API 키 발급받기",
    // 키 저장 전 임시값. 저장/로드 시 해당 키의 실제 목록으로 교체됨
    defaultModel: "gpt-4o-mini",
    meta: "운영 권장",
  },
  anthropic: {
    label: "Anthropic (Claude)",
    shortLabel: "Anthropic",
    keyUrl: "https://console.anthropic.com/settings/keys",
    keyUrlLabel: "Anthropic Console에서 API 키 발급받기",
    // 키 저장 전 임시값. 저장/로드 시 해당 키의 실제 목록으로 교체됨
    defaultModel: "claude-sonnet-5-5",
    meta: "운영 권장",
  },
  gemini: {
    label: "Google Gemini (테스트용)",
    shortLabel: "Google Gemini",
    keyUrl: "https://aistudio.google.com/app/apikey",
    keyUrlLabel: "Google AI Studio에서 API 키 발급받기",
    defaultModel: "gemini-3.6-flash",
    meta: "개발·테스트 전용",
    testOnly: true,
    note: "Google 약관상 미성년자가 접근하는 서비스에는 Gemini API를 사용할 수 없습니다. 테스트 용도로만 사용해주세요.",
  },
};
