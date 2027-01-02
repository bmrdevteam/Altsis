/**
 * 세고 나서 저장하는 신청을 한 번에 하나씩 하게 한다.
 *
 * 「카운터」의 정원과 「한 사람 한 번」은 저장된 응답을 세어 정한다. 여러 요청이 함께 세면 모두 자리가 있다고 보고 들어온다.
 * 수를 따로 적어 두지 않고 세는 동안만 막으므로, 응답을 어느 화면에서 지우거나 더해도 정원이 어긋나지 않는다.
 * 잠금은 AltFormDupCounter의 유일 색인(form, key)을 빌려 쓰고, 끝나면 지운다. 서버가 멈춰 남은 잠금은 시간이 지나면 넘겨받는다.
 */
import { randomUUID } from "crypto";
import { logger } from "../log/logger.js";

/** 잡은 채 서버가 멈췄을 때 다른 요청이 넘겨받기까지 */
const LEASE_MS = 30 * 1000;
const MAX_WAIT_MS = 10 * 1000;
const FIRST_PAUSE_MS = 20;
const MAX_PAUSE_MS = 200;

export const CAPACITY_LOCK = "#lock:capacity";
export const respondentLock = (userId) => `#lock:respondent:${String(userId)}`;

/** 함께 기다리던 요청이 같은 때에 몰리지 않게 조금씩 어긋나게 쉰다. */
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms * (0.5 + Math.random() / 2)));

/** 기다려도 잡지 못했다. 부르는 쪽이 「잠시 후 다시」로 알린다. */
export class SubmitBusyError extends Error {
  constructor() {
    super("submit lock timed out");
    this.name = "SubmitBusyError";
  }
}

/**
 * 한 요청이 쥐는 잠금 묶음. 여러 개를 잡을 때는 늘 respondentLock → CAPACITY_LOCK 차례로 잡는다(서로 기다리지 않게).
 * @param {import("mongoose").Model} Counter AltFormDupCounter
 * @param {import("mongoose").Types.ObjectId} formId
 * @param {{ maxWaitMs?: number }} [options]
 */
export const submitLocks = (Counter, formId, { maxWaitMs = MAX_WAIT_MS } = {}) => {
  const owner = randomUUID();
  let held = [];

  const tryHold = async (key) => {
    const now = Date.now();
    try {
      await Counter.updateOne(
        { form: formId, key, lockedUntil: { $lt: new Date(now) } },
        { $set: { lockedUntil: new Date(now + LEASE_MS), lockedBy: owner } },
        { upsert: true }
      );
      return true;
    } catch (err) {
      if (err.code !== 11000) throw err; // 남이 쥐고 있으면 upsert가 유일 색인에 부딪힌다
      return false;
    }
  };

  return {
    /** 잡을 때까지 기다린다. 너무 오래 걸리면 SubmitBusyError. */
    hold: async (key) => {
      const giveUpAt = Date.now() + maxWaitMs;
      let pauseMs = FIRST_PAUSE_MS;
      while (!(await tryHold(key))) {
        if (Date.now() >= giveUpAt) throw new SubmitBusyError();
        await pause(pauseMs);
        pauseMs = Math.min(pauseMs * 2, MAX_PAUSE_MS);
      }
      held.push(key);
    },
    /** 쥔 것을 모두 놓는다. 여러 번 불러도 된다. 놓지 못해도 신청은 끝났으므로 던지지 않는다. */
    release: async () => {
      const keys = held;
      held = [];
      if (!keys.length) return;
      await Counter.deleteMany({ form: formId, key: { $in: keys }, lockedBy: owner }).catch((err) =>
        logger.error(`submit unlock failed: ${err.message}`)
      );
    },
  };
};
