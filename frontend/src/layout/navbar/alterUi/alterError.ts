/**
 * Alter 패널이 서버 오류를 화면 글로 바꾸는 한 통로.
 *
 * 서버는 오류에 한국어 문장(`message`)과 코드(`code`, 있으면 `params`)를 준다. 서버 글은 바꾸지 않고 그리는 자리에서만 바꾼다.
 * - 한국어 화면: 지금까지와 같은 글자(서버 문장 그대로, 없으면 자리별 문구).
 * - 다른 언어 화면: 한국어 문장을 그대로 보이지 않는다. 코드의 사전 글(확인 카드 `alter:confirm.error.*` →
 *   `alter:error.*` → `common:err.*`·`common:srv.*`), 없으면 무엇을 하다 실패했는지 드러나는 자리별 문구(fallback).
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { messageFromBody } from "hooks/_message";

const ERROR_CODES = [
  "AI_NOT_ENABLED",
  "AI_NOT_ENABLED_FOR_SEASON",
  "AI_API_KEY_NOT_SET",
  "AI_NOT_AVAILABLE",
  "AI_EMPTY_RESPONSE",
  "AI_INVALID_JSON",
  "AI_MODEL_NOT_FOUND",
  "AI_INVALID_API_KEY",
  "AI_GENERATION_FAILED",
  "AI_REQUEST_REJECTED",
  "AI_RATE_LIMITED",
  "AI_PROVIDER_DOWN",
  "AI_CONTENT_BLOCKED",
  "AI_PERMISSION_DENIED",
  "AI_USAGE_LIMIT_EXCEEDED",
  "AI_TIMEOUT",
  "PERMISSION_DENIED",
  "LOGIN_REQUIRED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "SEASON_NOT_FOUND",
  "SEASON_REQUIRED",
  "REGISTRATION_NOT_FOUND",
  "FILE_REQUIRED",
  "LIMIT_REACHED",
  "PROVIDER_ERROR",
  "TOOL_ERROR",
  "INVALID_INPUT",
  "PLAN_CTRL_REQUIRED",
  "PLAN_SHIFT_REQUIRED",
  "ACADEMY_NOT_FOUND",
  "ACADEMY_TOKEN_LIMIT",
  "PLATFORM_KEY_LIMIT_REQUIRED",
] as const;
const errorText = (code: string) => {
  const known = ERROR_CODES.find((c) => c === code);
  return known ? i18n.t(`alter:error.${known}`) : "";
};

/** 확인 카드를 누른 응답의 코드(backend/src/alter/core/confirmation.js·skills/dispatch.js). 같은 코드라도 카드의 말로 알린다. */
const CONFIRM_CODES = ["NOT_FOUND", "FORBIDDEN", "CONSUMED", "EXPIRED", "STAGE", "INVALID"] as const;
const confirmText = (code: string) => {
  const known = CONFIRM_CODES.find((c) => c === code);
  return known ? i18n.t(`alter:confirm.error.${known}`) : "";
};

const HANGUL = /[\uAC00-\uD7A3]/;
const CODE_SHAPE = /^[A-Z0-9_.]+$/;
const korean = () => i18n.language === DEFAULT_LOCALE;

export type TAlterErrorBody = { code?: unknown; message?: unknown; params?: unknown } | null | undefined;
const textOf = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** 다른 언어 화면의 글. 한국어 문장은 돌려주지 않는다. */
const translated = (data: TAlterErrorBody, fallback: string, scope?: "confirm"): string => {
  const message = textOf(data?.message);
  const code = textOf(data?.code);
  const known = (scope === "confirm" && confirmText(code)) || errorText(message) || errorText(code);
  if (known) return known;
  // 서버·브라우저가 준 글이 한국어가 아니면(네트워크 오류 등) 그대로 둔다.
  if (message && !HANGUL.test(message) && !CODE_SHAPE.test(message)) return message;
  return messageFromBody({ message: message || undefined, code: data?.code, params: data?.params }, fallback);
};

/**
 * `data.message || 자리별 문구` 꼴이던 자리의 통로. 한국어 화면은 그 꼴 그대로다.
 * @param fallback 무엇을 하다 실패했는지 드러나는 자리별 문구(화면 언어)
 * @param scope 확인 카드를 누른 응답이면 "confirm"
 */
export const alterErrorText = (data: TAlterErrorBody, fallback: string, scope?: "confirm"): string =>
  korean() ? textOf(data?.message) || fallback : translated(data, fallback, scope);

/**
 * 스트림·턴 오류. 한국어 화면은 서버 문장을 그대로 쓰고, 문장이 없으면 코드의 사전 문구를 쓴다.
 * 다른 언어 화면은 코드의 사전 문구, 없으면 fallback(한국어 문장은 보이지 않는다).
 */
export const friendlyAlterError = (data?: { code?: string; message?: string; params?: unknown } | null, fallback = i18n.t("alter:error.generic")) => {
  if (!korean()) return translated(data, fallback);
  const message = String(data?.message || "").trim();
  if (HANGUL.test(message)) return message;
  return errorText(message) || errorText(String(data?.code || "").trim()) || message || fallback;
};
