/**
 * 도는 Alter 턴을 멈춘다.
 *
 * 화면의 「멈추기」는 연결만 끊었고, 연결이 끊겨도 서버는 답을 끝내 저장하게 되어 있어(끊긴 화면이 답을 찾아가는 길)
 * 멈춘 턴도 끝까지 돌며 사용량을 쓰고, 다시 열면 멈춘 답이 와 있었다. 그래서 「끊김」과 「멈춤」을 가른다:
 * 화면이 턴마다 id를 붙여 보내고, 멈출 때 그 id로 따로 부탁한다. 끊기기만 한 턴은 전과 같이 끝까지 돈다.
 *
 * 모델 호출은 모두 aiProvider를 지나므로, 도는 턴의 멈춤 신호를 거기서 본다(AsyncLocalStorage: 스킬마다 넘기지 않는다).
 */
import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage();
/** 도는 턴. `사용자:턴` → { controller, onStop } */
const running = new Map();

const TURN_ID = /^[\w-]{8,64}$/;
const keyOf = (userId, turnId) => `${userId}:${turnId}`;

export const TURN_STOPPED = "TURN_STOPPED";

const stoppedError = () => Object.assign(new Error("turn stopped by the user"), { code: TURN_STOPPED, status: 499 });

/** 지금 도는 턴의 멈춤 신호. 멈출 수 없는 호출이면 undefined */
export const turnSignal = () => scope.getStore()?.controller.signal;

export const isTurnStopped = () => turnSignal()?.aborted === true;

/** 멈춘 턴이면 여기서 끝낸다 */
export const throwIfStopped = () => {
  if (isTurnStopped()) throw stoppedError();
};

/** 멈췄을 때 바로 할 일(대화를 「진행 중」에서 푸는 것). 이미 멈췄으면 지금 한다. */
export const onTurnStop = (fn) => {
  const turn = scope.getStore();
  if (!turn) return;
  turn.onStop = fn;
  if (turn.controller.signal.aborted) fn();
};

/** 이 턴을 멈출 수 있게 등록하고 돌린다. id가 없거나 이상하면 그냥 돌린다. */
export const runStoppable = async ({ userId, turnId }, run) => {
  if (typeof turnId !== "string" || !TURN_ID.test(turnId)) return run();
  const key = keyOf(userId, turnId);
  const turn = { controller: new AbortController(), onStop: null };
  running.set(key, turn);
  try {
    return await scope.run(turn, run);
  } finally {
    if (running.get(key) === turn) running.delete(key);
  }
};

/** 본인의 턴을 멈춘다. 도는 턴이 있었으면 true */
export const stopTurn = async ({ userId, turnId }) => {
  const turn = running.get(keyOf(userId, turnId));
  if (!turn) return false;
  turn.controller.abort();
  await turn.onStop?.();
  return true;
};
