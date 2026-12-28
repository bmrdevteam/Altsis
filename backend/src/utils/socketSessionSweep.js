/**
 * 세션이 끝났거나 그 세션의 계정·학원이 더 접속할 수 없는데도 열려 있는 소켓을 정리한다.
 * 세션 저장소나 DB를 읽지 못하면(예: Redis 장애) 아무것도 끊지 않는다.
 */
/** 기본 5분. SOCKET_SESSION_SWEEP_MS로 바꿀 수 있고 10초보다 짧게는 하지 않는다. */
export const socketSessionSweepMs = (env = process.env) => {
  const value = Number(env.SOCKET_SESSION_SWEEP_MS);
  return Number.isFinite(value) && value >= 10000 ? value : 5 * 60 * 1000;
};

/**
 * 저장소의 세션이 살아 있고 그 로그인으로 지금도 접속할 수 있는지. 읽기 오류는 null(판단 보류).
 * @param {(stamp: object) => Promise<unknown>} restoreAccount 세션에 적힌 값으로 계정을 되살린다. 못 하면 null
 */
export const sessionAlive = (store, sessionId, restoreAccount) =>
  new Promise((resolve) => {
    if (!store || typeof store.get !== "function" || !sessionId) return resolve(null);
    try {
      store.get(sessionId, (err, session) => {
        if (err) return resolve(null);
        const stamp = session?.passport?.user;
        if (!stamp) return resolve(false);
        restoreAccount(stamp).then((user) => resolve(Boolean(user)), () => resolve(null));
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
