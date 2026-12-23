import i18n from "i18n";
import { messageFromBody } from "hooks/_message";

/**
 * 키 테스트가 200 응답에 실어 주는 진단 글(backend controllers/ai.js의 keyTestFailure).
 * 서버가 원인별 글(키 오류·모델·요청 형식·제공자 오류)을 준다. 모든 실패를 키 문제로 단정하지 않는다.
 * 한국어 화면은 서버 글 그대로다. 영어 화면은 종류(errorKind)의 글로 바꾸고,
 * AI 제공자가 준 원문(첫 줄 뒤에 붙는다)은 그대로 덧붙인다.
 */
const KIND_KEYS = {
  auth: "owner:ai.test.kind.auth",
  model: "owner:ai.test.kind.model",
  request: "owner:ai.test.kind.request",
  rateLimit: "owner:ai.test.kind.rateLimit",
  unknown: "owner:ai.test.kind.unknown",
} as const;
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;

export function keyTestErrorText(error?: string, errorKind?: string): string | undefined {
  if (!error || i18n.language !== "en" || !HANGUL.test(error)) return error;
  const key = KIND_KEYS[(errorKind || "unknown") as keyof typeof KIND_KEYS] ?? KIND_KEYS.unknown;
  const detail = error.split("\n").slice(1).join("\n").trim();
  return detail && !HANGUL.test(detail) ? `${i18n.t(key)}\n${detail}` : i18n.t(key);
}

/** 모델 목록 요청이 200 응답에 실어 주는 오류 글({ error, code }). 한국어 화면은 서버 글 그대로, 영어 화면은 code의 사전 글. */
export const modelListErrorText = (error: string, code?: string) => messageFromBody({ message: error, code });
