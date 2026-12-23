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
