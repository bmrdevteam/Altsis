/**
 * 모델 호출이 잠깐 실패했을 때 한 번 더 부른다(#1489).
 * 리마인더 도구가 결과(「내 리마인더 1건」)를 낸 뒤 답을 쓰는 모델 호출이 한 번 실패해 턴 전체가
 * 「AI 생성에 실패했습니다」로 끝났고, 사용자가 「다시 시도」를 눌러야 같은 답이 나왔다. 모델 호출은 저장하지 않으므로
 * 다시 불러도 안전하다. 키·모델 이름 오류(4xx)와 사용자가 멈춘 요청은 다시 부르지 않는다. 도메인을 import하지 않는다.
 */

const RETRY_STATUS = new Set([408, 425, 429, 500, 502, 503, 504, 529]);
const RETRY_CODES = new Set(["ETIMEDOUT", "ECONNRESET", "ECONNREFUSED", "EAI_AGAIN", "EPIPE", "UND_ERR_SOCKET", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT"]);
const RETRY_WORDS = ["overloaded", "timeout", "timed out", "socket hang up", "fetch failed", "temporarily", "unavailable", "rate limit"];

/** 잠깐의 실패로 보이는가. 상태 코드가 있으면 그것으로만 본다. */
export const isTransientModelError = (err) => {
  if (!err || err.name === "AbortError" || err.aborted) return false;
  const status = Number(err.status || err.statusCode || err.response?.status);
  if (Number.isFinite(status) && status > 0) return RETRY_STATUS.has(status);
  const code = String(err.code || err.cause?.code || "");
  if (RETRY_CODES.has(code)) return true;
  const text = String(err.message || "").toLowerCase();
  return RETRY_WORDS.some((word) => text.includes(word));
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * call을 부르고, 잠깐의 실패면 delayMs 뒤에 한 번만 더 부른다. 두 번째 실패는 그대로 던진다.
 * @template T
 * @param {() => Promise<T>} call
 * @param {{ delayMs?: number, onRetry?: (err: Error) => void }} [opts]
 * @returns {Promise<T>}
 */
export const withModelRetry = async (call, { delayMs = 1500, onRetry } = {}) => {
  try {
    return await call();
  } catch (err) {
    if (!isTransientModelError(err)) throw err;
    if (typeof onRetry === "function") onRetry(err);
    await wait(delayMs);
    return call();
  }
};
