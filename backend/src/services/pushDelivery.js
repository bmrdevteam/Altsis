/**
 * 푸시 한 건을 알림 서버(FCM·Apple)에 넘기는 규칙: 기다리는 시간, 다시 보낼 실패, 다시 보내는 간격.
 * 알림 서버가 잠깐 바빠 받지 못한 것까지 버리면 그 알림은 휴대폰에 영영 뜨지 않는다.
 * 네트워크·DB를 모르는 순수 함수만 둔다(services/webPushSend.js가 쓴다).
 * @namespace Services.PushDelivery
 */

/** 알림 서버의 답을 기다리는 시간. 없으면 멈춘 연결 하나가 발송 차례를 계속 붙잡는다. */
export const PUSH_TIMEOUT_MS = 10 * 1000;

/** 다시 보내기까지 쉬는 시간 (횟수 = 길이) */
export const RETRY_DELAYS_MS = [2 * 1000, 10 * 1000, 30 * 1000];

/** 알림 서버가 Retry-After로 더 오래 쉬라고 해도 이만큼까지만 따른다. */
const MAX_RETRY_AFTER_MS = 60 * 1000;

/** 알림 서버가 받지 않았다고 답한 것: 바쁨(429)과 서버 쪽 문제(500, 503). */
const REFUSED_STATUS = new Set([429, 500, 503]);
/** 연결을 맺지도 못한 것. 보내던 중에 끊긴 것(ECONNRESET 등)은 이미 받았을 수 있어 뺀다. */
const NEVER_CONNECTED = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ENETUNREACH", "EHOSTUNREACH"]);

/**
 * 받지 않은 것이 분명할 때만 다시 보낸다. 답을 못 들은 것까지 다시 보내면 같은 알림이 두 번 울린다.
 * @param {*} err web-push가 던진 오류
 * @returns {"gone"|"retry"|"drop"} gone=구독이 끝남, retry=다시 보내도 됨, drop=다시 보내지 않음
 */
export const pushFailureKind = (err) => {
  const status = err?.statusCode;
  if (status === 404 || status === 410) return "gone";
  return REFUSED_STATUS.has(status) || NEVER_CONNECTED.has(err?.code) ? "retry" : "drop";
};

/** attempt번째(0부터) 다시 보내기 전에 쉴 시간 */
export const retryDelayMs = (err, attempt) => {
  const base = RETRY_DELAYS_MS[attempt];
  const seconds = Number(err?.headers?.["retry-after"]);
  if (!(seconds > 0)) return base;
  return Math.max(base, Math.min(seconds * 1000, MAX_RETRY_AFTER_MS));
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 첫 발송이 firstError로 실패한 뒤 이어서 다시 보낸다.
 * @param {() => Promise<*>} send
 * @param {*} firstError
 * @param {(ms: number) => Promise<*>} [wait]
 * @returns {Promise<{ ok: boolean, retries: number, error?: * }>}
 */
export const retryPush = async (send, firstError, wait = sleep) => {
  let error = firstError;
  let retries = 0;
  while (retries < RETRY_DELAYS_MS.length && pushFailureKind(error) === "retry") {
    await wait(retryDelayMs(error, retries));
    retries += 1;
    try {
      await send();
      return { ok: true, retries };
    } catch (err) {
      error = err;
    }
  }
  return { ok: false, retries, error };
};

/**
 * 보낸 시각을 담는다. 휴대폰(sw.js)이 알림의 시각으로 써서, 늦게 닿은 알림이 「몇 분 전」으로 보인다.
 * 다시 보내도 처음 보낸 시각이 그대로 간다.
 * @param {string} payload JSON 글자
 * @param {number} [now]
 */
export const withSentAt = (payload, now = Date.now()) =>
  JSON.stringify({ ...JSON.parse(payload), sentAt: now });
