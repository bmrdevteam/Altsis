/**
 * Alter 보내기 실패를 말풍선 문구로 바꾸고, 입력 길이 한도를 안내한다.
 *
 * 100건 테스트(1·2차 UI)에서 403·500·네트워크 실패가 나도 대화창에 아무 표시가 없었다.
 * 실패는 말풍선으로 남기고 「다시 시도」를 붙인다. 길이 한도는 서버(alterTurnInput.js)와 같다.
 */
import { friendlyAlterError } from "./sse";

/** 한 번에 보낼 수 있는 질문 길이. 서버 MAX_ALTER_MESSAGE_CHARS와 같은 값. */
export const MAX_ALTER_MESSAGE_CHARS = 8000;

/** 이 길이부터 글자 수를 보여 준다. */
const SHOW_COUNT_FROM = 6000;

/** 스트리밍 응답이 첫 바이트를 보내기까지 기다리는 시간. 그 뒤로는 무응답 시간 기준으로 끊는다. */
export const FIRST_RESPONSE_TIMEOUT_MS = 30_000;

const NETWORK_ERROR = /failed to fetch|networkerror|load failed|network request failed/i;

const formatCount = (n: number) => n.toLocaleString("ko-KR");

/** 입력창 아래 글자 수 안내. 짧은 글에는 아무것도 보이지 않는다. */
export const messageLengthNote = (
  length: number
): { text: string; over: boolean } | null => {
  if (length < SHOW_COUNT_FROM) return null;
  const over = length > MAX_ALTER_MESSAGE_CHARS;
  const text = over
    ? `${formatCount(length)} / ${formatCount(MAX_ALTER_MESSAGE_CHARS)}자 — 한도를 넘었습니다. 나눠서 보내 주세요.`
    : `${formatCount(length)} / ${formatCount(MAX_ALTER_MESSAGE_CHARS)}자`;
  return { text, over };
};

/** 보내기 전에 막을 길이 오류. 문제가 없으면 빈 문자열. */
export const messageLengthError = (text: string) =>
  text.length > MAX_ALTER_MESSAGE_CHARS
    ? `질문은 ${formatCount(MAX_ALTER_MESSAGE_CHARS)}자까지 보낼 수 있습니다. 지금 ${formatCount(text.length)}자입니다. 나눠서 보내 주세요.`
    : "";

/**
 * 실패 원인을 사용자 문구로 바꾼다.
 * @param err fetch·읽기에서 던진 오류
 * @param opts.timedOut 시간 초과로 끊었는지
 * @param opts.timeoutMs 끊은 기준 시간
 */
export const describeSendFailure = (
  err: { name?: string; message?: string } | null | undefined,
  opts: { timedOut?: boolean; timeoutMs?: number; streamCut?: boolean } = {}
) => {
  // 연결이 열린 뒤 끊겼으면 모델이 느린 것이 아니다. 서버는 연결 유지 줄을 계속 보낸다(#736).
  if (opts.streamCut) {
    return "서버와의 연결이 끊겨 답을 받지 못했습니다. 서버가 다시 시작되는 중이었을 수 있습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (opts.timedOut) {
    const seconds = Math.round((opts.timeoutMs || FIRST_RESPONSE_TIMEOUT_MS) / 1000);
    return `${seconds}초 동안 응답이 없어 요청을 중단했습니다. 잠시 후 다시 시도해 주세요.`;
  }
  const message = String(err?.message || "");
  if (err?.name === "TypeError" && NETWORK_ERROR.test(message)) {
    return "네트워크에 연결할 수 없습니다. 연결을 확인한 뒤 다시 시도해 주세요.";
  }
  if (NETWORK_ERROR.test(message)) {
    return "네트워크에 연결할 수 없습니다. 연결을 확인한 뒤 다시 시도해 주세요.";
  }
  return friendlyAlterError({ message }, "AI 처리에 실패했습니다. 다시 시도해 주세요.");
};

/** HTTP 상태만 있고 본문이 없을 때의 문구. 401은 세션 만료로 본다. */
export const statusFailureText = (status: number) => {
  if (status === 401) return "로그인이 필요합니다. 다시 로그인해 주세요.";
  if (status === 403) return "권한이 없습니다.";
  if (status === 404) return "요청한 기능을 찾을 수 없습니다.";
  if (status === 429) return "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  if (status === 502 || status === 503 || status === 504)
    return "서버가 잠시 다시 시작되는 중이라 요청을 받지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (status >= 500) return "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.";
  return "AI 요청에 실패했습니다.";
};

/** 다시 보내기 전에 기다리는 시간. 서버가 다시 뜨는 데 보통 몇 초 걸린다. */
export const GATEWAY_RETRY_MS = 4000;

/**
 * 앞단 실패 뒤 다시 보내기 전에 기다리는 시간들(모두 약 1분).
 * #722는 4초 뒤 한 번만 다시 보냈는데, 2026-12-13 #902에서는 배포 재시작이 길어 2분 가까이 504가 이어졌다.
 * 앞단 실패는 턴이 서버에 닿지 않은 것이라 여러 번 다시 보내도 같은 일이 두 번 실행되지 않는다.
 */
export const GATEWAY_RETRY_DELAYS_MS = [GATEWAY_RETRY_MS, 8000, 16000, 30000];

/**
 * 다시 보내기 전 진행 단계 문구. attempt는 1부터.
 * 첫 번째(4초) 다시 보내기는 거의 늘 바로 성공해 문구 없이 조용히 한다(#902 24·25라운드: 한 번에 복구됐는데 재시작 안내가 그대로 보임).
 * 두 번째부터는 재시작이 길어진 것이라 몇 초 뒤 몇 번째인지 알린다. 빈 글자면 단계를 더하지 않는다.
 */
export const gatewayRetryStep = (attempt: number, delayMs: number) =>
  attempt <= 1
    ? ""
    : `서버가 다시 시작되는 중이라 ${Math.round(delayMs / 1000)}초 뒤 다시 보냅니다(${attempt}/${GATEWAY_RETRY_DELAYS_MS.length}).`;

/**
 * 앞단(로드밸런서)이 서버 대신 답한 실패인가. 본문이 JSON이면 서버가 직접 답한 오류라 다시 보내지 않는다.
 * 이 경우 턴은 서버에 닿지 않았으므로 한 번 다시 보내도 같은 일이 두 번 실행되지 않는다.
 */
export const isGatewayRestart = (status: number, contentType?: string | null) =>
  (status === 502 || status === 503 || status === 504) &&
  !String(contentType || "").includes("application/json");
