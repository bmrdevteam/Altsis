import i18n from "i18n";

type TErrKey = "common:err.UNKNOWN";
/** 사전 키: 서버 오류 코드의 점은 밑줄로 적는다(SNSID.GOOGLE_IN_USE → err.SNSID_GOOGLE_IN_USE). */
const errKey = (code: string) => `common:err.${code.replace(/\./g, "_")}` as TErrKey;

/**
 * 서버 오류 코드 → 화면 문구. 문구는 사전 common:err에 있고, 찾을 때의 화면 언어를 따른다.
 * 사전에 없는 코드는 undefined(예전 Map과 같은 쓰임: MESSAGE.get(code)).
 */
export const MESSAGE = {
  get: (code: string): string | undefined =>
    typeof code === "string" && /^[A-Z0-9_.]+$/.test(code) && i18n.exists(errKey(code)) ? i18n.t(errKey(code)) : undefined,
};

/** 일괄 등록 잠금 안내. holderName이 있으면 그 이름을 넣는다. */
export function archiveBulkLockHeldMessage(holderName?: string) {
  const name = holderName?.trim();
  return name ? i18n.t("common:lock.heldBy", { name }) : i18n.t("common:lock.heldByOther");
}

function holderNameFrom(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const name = (err as { response?: { data?: { holderName?: unknown } } })
    .response?.data?.holderName;
  return typeof name === "string" ? name : undefined;
}

const unknownMessage = () => i18n.t("common:err.UNKNOWN");

/* ── 서버 응답 → 알림창 글 (한 통로) ─────────────────────────────────────────
 * 서버는 message에 코드(SEASON_NOT_FOUND) 또는 한국어 문장을 보내고, 문장에는 code(+params)를 덧붙인다
 * (backend/src/messages/sentences.js). 한국어 화면은 전과 같은 글자를 그대로 보이고,
 * 영어 화면에서만 사전으로 옮긴다. 한국어 원문은 영어 화면에 붙이지 않는다. */

/** 서버와 글자로 맞춘 값(backend/src/messages/sentences.js의 serverError). 화면 문구가 아니라 판별 값이다. */
const SERVER_ERROR_SENTENCE = "\uC11C\uBC84 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4.";
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
const isCodeShape = (text: string) => /^[A-Z0-9_.]+$/.test(text);
/** 영어 화면인가. 그 밖(한국어·모르는 값)은 한국어 화면으로 본다. */
const isEnglishScreen = () => i18n.language === "en";

type TResponse = { status?: number; message?: unknown; code?: unknown; sentence?: unknown; params?: unknown };
/** 응답 본문 하나(`{ message, code, params }`)를 읽는다. 일괄 처리 결과의 실패 항목도 같은 꼴이다. */
function bodyOf(body: unknown, status?: number): TResponse {
  const data = body && typeof body === "object" ? (body as TResponse) : {};
  return { status, message: data.message, code: data.code, sentence: data.sentence, params: data.params };
}
function responseOf(err: unknown): TResponse {
  if (!err || typeof err !== "object") return {};
  const res = (err as { response?: { status?: number; data?: TResponse } }).response;
  return bodyOf(res?.data, res?.status);
}
const textOf = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

const GENERIC_BY_SUFFIX = [
  ["NOT_FOUND", "common:errKind.notFound"],
  ["REQUIRED", "common:errKind.required"],
  ["INVALID", "common:errKind.invalid"],
  ["IN_USE", "common:errKind.inUse"],
] as const;

type TLooseKey = "common:errKind.request";
const lookup = (key: string, params?: unknown): string | undefined =>
  i18n.exists(key) ? i18n.t(key as TLooseKey, (params && typeof params === "object" ? params : {}) as Record<string, never>) : undefined;

/** 영어 화면: 코드의 글. 사전(err) → 영어 화면용 덧사전(errMore) → 접미사 일반 문구. 없으면 undefined. */
function englishForCode(code: string): { text: string; exact: boolean } | undefined {
  const key = code.replace(/\./g, "_");
  const exact = lookup(`common:err.${key}`) ?? lookup(`common:errMore.${key}`);
  if (exact) return { text: exact, exact: true };
  const kind = GENERIC_BY_SUFFIX.find(([suffix]) => key === suffix || key.endsWith(`_${suffix}`));
  return kind ? { text: i18n.t(kind[1]), exact: false } : undefined;
}

const srvText = (value: unknown, params: unknown) => {
  const code = textOf(value);
  return code && isCodeShape(code) ? lookup(`common:srv.${code.replace(/\./g, "_")}`, params) : undefined;
};

/**
 * 영어 화면: 문장의 글. 500대·서버 오류 문장은 일반 문구. 문장 종류(sentence, 없으면 code)가 사전(srv)에 있으면 그 글.
 * code가 여러 문장이 함께 쓰는 묶음 코드(INVALID_INPUT·NOT_FOUND 등)면 그 코드의 글(err·errMore·접미사). 없으면 undefined.
 */
function englishForSentence(res: TResponse, sentence: string): string | undefined {
  if ((res.status ?? 0) >= 500 || sentence === SERVER_ERROR_SENTENCE) return i18n.t("common:errKind.server");
  const known = srvText(res.sentence, res.params) ?? srvText(res.code, res.params);
  if (known) return known;
  if (!HANGUL.test(sentence)) return sentence;
  const family = textOf(res.code);
  return family && isCodeShape(family) ? englishForCode(family)?.text : undefined;
}

function englishFor(res: TResponse, message: string, fallback?: string): string {
  if (isCodeShape(message)) return englishForCode(message)?.text ?? fallback ?? unknownMessage();
  return englishForSentence(res, message) ?? fallback ?? i18n.t("common:errKind.request");
}

function textFor(res: TResponse, fallback?: string): string {
  const message = textOf(res.message);
  if (!message) return fallback ?? unknownMessage();
  return isEnglishScreen() ? englishFor(res, message, fallback) : message;
}

/**
 * 서버가 보낸 글을 알림창에 그대로 띄우던 자리의 통로.
 * 한국어 화면: 응답의 message 그대로(없으면 fallback, 그것도 없으면 「알 수 없는 에러」).
 * 영어 화면: 코드는 사전·일반 문구로, 문장은 code의 사전 글로. 없으면 fallback 또는 영어 일반 문구.
 */
export function messageFromResponse(err: unknown, fallback?: string): string {
  return textFor(responseOf(err), fallback);
}

/**
 * 응답 본문 하나를 화면 글로. 성공 응답 안의 실패 항목(`failed[]`의 `{ message, code, params }`)이나
 * fetch로 받은 오류 본문처럼 axios 오류 꼴이 아닌 자리에서 쓴다. 규칙은 messageFromResponse와 같다.
 */
export function messageFromBody(body: unknown, fallback?: string, status?: number): string {
  return textFor(bodyOf(body, status), fallback);
}

/** `응답의 message || err.message || fallback` 꼴이던 도우미의 통로. 응답에 글이 없으면 err.message를 본다. */
export function messageFromResponseOrError(err: unknown, fallback: string): string {
  if (textOf(responseOf(err).message)) return messageFromResponse(err, fallback);
  const own = textOf((err as { message?: unknown } | null | undefined)?.message);
  if (!own) return fallback;
  return isEnglishScreen() && HANGUL.test(own) ? fallback : own;
}

/**
 * ALERT_ERROR(useAPIv2)의 글. 한국어 화면은 예전 그대로다
 * (아는 코드는 사전 글, 그 밖은 「알 수 없는 에러 + status + message」).
 * 영어 화면에서는 한국어 문장을 붙이지 않는다.
 */
export function alertErrorText(err: any): string {
  const data = err?.response?.data;
  if (data?.message === "ARCHIVE_BULK_LOCK_HELD") return archiveBulkLockHeldMessage(data.holderName);
  if (!data?.message) return unknownMessage();
  const known = MESSAGE.get(data.message);
  if (known) return known;
  const tail = `\n\nstatus: ${err.response.status}\nmessage: ${data.message}`;
  if (!isEnglishScreen() || typeof data.message !== "string") return unknownMessage() + tail;
  if (isCodeShape(data.message)) {
    const found = englishForCode(data.message);
    if (!found) return unknownMessage() + tail;
    return found.exact ? found.text : found.text + tail;
  }
  return englishForSentence(responseOf(err), data.message) ?? i18n.t("common:errKind.request");
}

/**
 * 서버가 까닭을 한국어 문장으로 보냈으면 그 문장만 보인다(「알 수 없는 에러 + status」를 앞에 붙이지 않는다).
 * 코드이거나 까닭이 없으면 alertErrorText와 같다. 양식 화면이 쓴다.
 */
export function alertReason(err: unknown): void {
  const message = textOf(responseOf(err).message);
  alert(message && !isEnglishScreen() && HANGUL.test(message) ? message : alertErrorText(err));
}

function errorCodeFrom(err: unknown): string | undefined {
  if (typeof err === "string" && err) return err;
  if (!err || typeof err !== "object") return undefined;
  const fromBody = (err as { response?: { data?: { message?: unknown } } })
    .response?.data?.message;
  if (typeof fromBody === "string" && fromBody) return fromBody;
  return undefined;
}

/** API 에러 코드(또는 axios 응답)를 사용자용 한글로 바꾼다. */
export function messageFromError(err: unknown): string {
  const code = errorCodeFrom(err);
  if (code === "ARCHIVE_BULK_LOCK_HELD") {
    return archiveBulkLockHeldMessage(holderNameFrom(err));
  }
  if (!code) return unknownMessage();
  return MESSAGE.get(code) ?? unknownMessage();
}
