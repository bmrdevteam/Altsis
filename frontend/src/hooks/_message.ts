export const MESSAGE = new Map<string, string>([
  ["UNKNOWN", "알 수 없는 에러가 발생했습니다."],
  ["ACADEMYID_INVALID", "아카데미 ID가 형식에 맞지 않습니다."],
  ["ACADEMYNAME_INVALID", "아카데미 이름이 형식에 맞지 않습니다."],
  ["ADMINID_INVALID", "관리자  ID가 형식에 맞지 않습니다."],
  ["ADMINNAME_INVALID", "관리자 이름이 형식에 맞지 않습니다."],
  ["EMAIL_INVALID", "이메일이 형식에 맞지 않습니다."],
  ["TEL_INVALID", "전화번호가 형식에 맞지 않습니다."],
  ["ACADEMYID_IN_USE", "사용 중인 아카데미 ID입니다."],
  ["ACADEMY_NOT_FOUND", "아카데미를 찾을 수 없습니다."],
  ["ACADEMY_INACTIVATED", "이 아카데미에 로그인 할 수 없습니다."],
  ["USER_NOT_FOUND", "사용자를 찾을 수 없습니다."],
  ["PASSWORD_INCORRECT", "비밀번호가 틀렸습니다."],
  ["RESET_LINK_INVALID", "링크가 만료되었거나 이미 사용되었습니다."],
  [
    "USER_INACTIVATED",
    "비활성화된 계정입니다. 학교 관리자에게 문의하세요.",
  ],
  ["EMAIL_CONNECTED_ALREADY", "이메일이 이미 연결되어있습니다."],
  ["EMAIL_IN_USE", "사용 중인 이메일입니다."],
  ["SCHOOL_CONNECTED_ALREADY", "이미 등록된 학교입니다."],
  ["SCHOOL_DISCONNECTED_ALREADY", "등록되지 않은 학교입니다."],
  ["USERID_IN_USE", "사용 중인 아이디입니다."],
  ["SNSID.GOOGLE_IN_USE", "사용 중인 구글 로그인 이메일입니다."],
  ["LIMIT_FILE_SIZE", "파일 사이즈가 커서 업로드할 수 없습니다."],
  ["INVALID_FILE_TYPE", "파일 형식이 맞지 않아 업로드할 수 없습니다."],
  ["EMOJI_INVALID", "사용할 수 없는 이모지입니다."],
  [
    "SITE_FILE_LIMIT",
    "공개 웹사이트 파일 개수 한도를 초과했습니다.",
  ],
  [
    "SITE_SIZE_LIMIT",
    "공개 웹사이트 총 용량 한도를 초과했습니다.",
  ],
  ["YEAR_TERM_IN_USE", `해당 학년도에 동일한 이름의 학기가 존재합니다.`],
  [
    "SEASON_ALREADY_ACTIVATED_FIRST",
    `한 번 활성화된 학기의 양식을 변경할 수 없습니다.`,
  ],
  [
    "SEASON_FORM_HAS_DATA",
    "입력된 데이터가 있어 해당 양식을 변경할 수 없습니다.",
  ],
  ["FORM_LABEL_DUPLICATED", "양식에 중복된 항목이 있습니다."],
  ["REGISTRATION_IN_USE", "이미 등록되었습니다."],
  ["CLASSROOM_IN_USE", "해당 시간에 강의실이 사용 중입니다."],
  [
    "SYLLABUS_CONFIRMED_ALREADY",
    "승인이 완료된 강의계획서는 수정할 수 없습니다.",
  ],
  [
    "SYLLABUS_ENROLLED_ALREADY",
    "수강생이 있는 강의계획서(또는 강의실, 시간 및 승인 상태)는 수정(삭제)할 수 없습니다.",
  ],
  ["SYLLABUS_COUNT_EXCEEDS_LIMIT", "수강생 수가 수강정원을 초과합니다."],
  ["SYLLABUS_NOT_FOUND", "강의계획서를 찾을 수 없습니다."],
  ["ENROLLMENT_IN_USE", "이미 신청한 수업입니다."],
  ["STUDENTS_FULL", "수강정원이 다 찼습니다."],
  ["CREDIT_LIMIT_EXCEEDED", "최대 신청 학점을 초과했습니다."],
  ["TIME_DUPLICATED", "시간표가 중복되었습니다."],
  ["SYLLABUS_NOT_CONFIRMED", "승인되지 않은 수업입니다."],
  ["SEASON_NOT_ACTIVATED", "닫힌 학기에는 수강신청할 수 없습니다."],
  ["REGISTRATION_SEASON_MISMATCH", "이 수업과 같은 학기·학교의 등록이 아닙니다."],
  ["PERMISSION_DENIED", "권한이 없습니다."],
  ["LOGIN_REQUIRED", "로그인이 필요합니다. 다시 로그인해 주세요."],
  ["BOARD_CONNECTED_ALREADY", "이미 보드가 연결된 수업입니다."],
  ["SYLLABUS_CONNECTED_ALREADY", "이미 다른 수업에 연결된 보드입니다."],
  ["BOARD_NOT_FOUND", "보드를 찾을 수 없습니다."],
  ["BOARD_REQUIRED", "보드를 선택해주세요."],
  ["TITLE_IN_USE", "제목이 중복됩니다."],
  ["CHAT_NOT_ENABLED", "이 아카데미에서 채팅 기능이 비활성화되어 있습니다."],
  ["PLAN_SHIFT_REQUIRED", "SHIFT 플랜이 꺼져 있어 이 기능을 사용할 수 없습니다."],
  ["PLAN_CTRL_REQUIRED", "CTRL 플랜이 꺼져 있어 AI를 사용할 수 없습니다."],
  [
    "ACTIVE_USER_LIMIT",
    "활성 사용자 수가 ALT 한도에 도달했습니다. 졸업·퇴직한 사용자를 비활성화하거나 소유자에게 한도 상향을 요청하세요.",
  ],
  [
    "STORAGE_LIMIT",
    "아카데미 파일 보관량이 SHIFT 한도에 도달했습니다. 파일을 정리하거나 한도를 늘려 주세요.",
  ],
  [
    "ACADEMY_TOKEN_LIMIT",
    "아카데미 이번 달 AI 토큰 한도에 도달했습니다. 소유자에게 한도 상향을 요청하세요.",
  ],
  [
    "PLATFORM_KEY_LIMIT_REQUIRED",
    "이 아카데미의 월 AI 한도가 정해지지 않아 AI를 쓸 수 없습니다. 소유자에게 한도 설정을 요청하세요.",
  ],
  ["ROOM_NOT_FOUND", "채팅방을 찾을 수 없습니다."],
  ["AI_NOT_ENABLED", "AI 기능이 활성화되지 않았습니다."],
  ["AI_NOT_ENABLED_FOR_SEASON", "이 학기에서 AI 기능이 활성화되지 않았습니다."],
  ["AI_API_KEY_NOT_SET", "AI API 키가 설정되지 않았습니다."],
  ["AI_NOT_AVAILABLE", "AI 기능을 사용할 수 없습니다."],
  [
    "AI_EMPTY_RESPONSE",
    "AI가 빈 응답을 반환했습니다. 모델 설정을 확인하거나 다시 시도해주세요.",
  ],
  [
    "AI_INVALID_JSON",
    "AI 응답 형식이 올바르지 않습니다. 다시 생성해주세요.",
  ],
  ["AI_MODEL_NOT_FOUND", "AI 모델을 찾을 수 없습니다. 모델 설정을 확인해주세요."],
  [
    "AI_INVALID_API_KEY",
    "AI API 키가 유효하지 않습니다. 설정을 확인해주세요.",
  ],
  ["AI_GENERATION_FAILED", "AI 생성 중 오류가 발생했습니다."],
  ["AI_CONTENT_BLOCKED", "안전 정책에 의해 응답이 차단되었습니다."],
  ["AI_PERMISSION_DENIED", "AI 사용 권한이 없습니다."],
  [
    "AI_USAGE_LIMIT_EXCEEDED",
    "오늘 AI 사용량(Alt) 한도를 초과했습니다. 관리자에게 문의해 주세요.",
  ],
  [
    "ARCHIVE_BULK_LOCK_HELD",
    "다른 사용자가 이 양식을 일괄 등록 중입니다. 끝난 뒤에 저장할 수 있습니다.",
  ],
  [
    "ARCHIVE_BULK_LOCK_UNAVAILABLE",
    "일괄 등록 잠금을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  ],
]);

/** 일괄 등록 잠금 안내. holderName이 있으면 그 이름을 넣는다. */
export function archiveBulkLockHeldMessage(holderName?: string) {
  const name = holderName?.trim() || "다른 사용자";
  return `${name}님이 이 양식을 일괄 등록 중입니다. 끝난 뒤에 저장할 수 있습니다.`;
}

function holderNameFrom(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const name = (err as { response?: { data?: { holderName?: unknown } } })
    .response?.data?.holderName;
  return typeof name === "string" ? name : undefined;
}

const UNKNOWN_MESSAGE = MESSAGE.get("UNKNOWN") ?? "알 수 없는 에러가 발생했습니다.";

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

type TResponse = { status?: number; message?: unknown; code?: unknown; params?: unknown };
function responseOf(err: unknown): TResponse {
  if (!err || typeof err !== "object") return {};
  const res = (err as { response?: { status?: number; data?: TResponse } }).response;
  return { status: res?.status, message: res?.data?.message, code: res?.data?.code, params: res?.data?.params };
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

/** 영어 화면: 문장의 글. 500대·서버 오류 문장은 일반 문구, code가 사전(srv)에 있으면 그 글. 없으면 undefined. */
function englishForSentence(res: TResponse, sentence: string): string | undefined {
  if ((res.status ?? 0) >= 500 || sentence === SERVER_ERROR_SENTENCE) return i18n.t("common:errKind.server");
  const code = textOf(res.code);
  const known = code && isCodeShape(code) ? lookup(`common:srv.${code.replace(/\./g, "_")}`, res.params) : undefined;
  if (known) return known;
  return HANGUL.test(sentence) ? undefined : sentence;
}

function englishFor(res: TResponse, message: string, fallback?: string): string {
  if (isCodeShape(message)) return englishForCode(message)?.text ?? fallback ?? unknownMessage();
  return englishForSentence(res, message) ?? fallback ?? i18n.t("common:errKind.request");
}

/**
 * 서버가 보낸 글을 알림창에 그대로 띄우던 자리의 통로.
 * 한국어 화면: 응답의 message 그대로(없으면 fallback, 그것도 없으면 「알 수 없는 에러」).
 * 영어 화면: 코드는 사전·일반 문구로, 문장은 code의 사전 글로. 없으면 fallback 또는 영어 일반 문구.
 */
export function messageFromResponse(err: unknown, fallback?: string): string {
  const res = responseOf(err);
  const message = textOf(res.message);
  if (!message) return fallback ?? unknownMessage();
  return isEnglishScreen() ? englishFor(res, message, fallback) : message;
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
  if (!code) return UNKNOWN_MESSAGE;
  return MESSAGE.get(code) ?? UNKNOWN_MESSAGE;
}
