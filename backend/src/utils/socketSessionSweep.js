/**
 * 세션이 만료되거나 지워진 뒤에도 열려 있는 채팅·알림 소켓을 정리한다.
 * 세션 저장소를 읽지 못하면(예: Redis 장애) 아무것도 끊지 않는다.
 */
/** 기본 5분. SOCKET_SESSION_SWEEP_MS로 바꿀 수 있고 10초보다 짧게는 하지 않는다. */
export const socketSessionSweepMs = (env = process.env) => {
  const value = Number(env.SOCKET_SESSION_SWEEP_MS);
  return Number.isFinite(value) && value >= 10000 ? value : 5 * 60 * 1000;
};

/** 저장소의 세션이 살아 있고 로그인 사용자가 있는지. 읽기 오류는 null(판단 보류). */
export const sessionAlive = (store, sessionId) =>
  new Promise((resolve) => {
    if (!store || typeof store.get !== "function" || !sessionId) return resolve(null);
    try {
      store.get(sessionId, (err, session) => {
        if (err) return resolve(null);
        resolve(Boolean(session?.passport?.user));
      });
    } catch {
      resolve(null);
    }
  });

/**
 * sockets: { sessionId, disconnect(close) }의 목록. 같은 세션은 한 번만 확인한다.
 * 돌려주는 값은 끊은 소켓 수.
 */
export const sweepExpiredSockets = async (sockets, isAlive) => {
  const verdicts = new Map();
  let closed = 0;
  for (const socket of sockets) {
    const sid = socket?.sessionId;
    if (!sid) continue;
    if (!verdicts.has(sid)) verdicts.set(sid, await isAlive(sid));
    if (verdicts.get(sid) === false) {
      socket.disconnect(true);
      closed += 1;
    }
  }
  return closed;
};
