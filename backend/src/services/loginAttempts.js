/**
 * 계정마다 비밀번호를 잇달아 틀린 수를 세어, 많이 틀리면 잠시 막는다.
 *
 * 주소(IP)마다 세는 한도(routes/users.js)는 학교가 주소 하나를 함께 써서 넓게 잡혀 있다. 한 계정의 비밀번호를
 * 천천히, 여러 곳에서 맞혀 보는 일은 그 한도에 걸리지 않는다.
 *
 * 계정만 보고 잠그면 남의 아이디로 일부러 틀려 그 사람을 못 들어오게 할 수 있다. 그래서 전에 그 계정으로 로그인한 적이
 * 있는 기기는 따로 센다: 처음 보는 기기들이 함께 쓰는 몫이 다 차도, 쓰던 기기에서는 그대로 로그인한다.
 *
 * 구글 로그인은 비밀번호를 맞히는 길이 아니라 세지 않는다. 비밀번호를 새로 정하면 센 것을 지운다(passwordAccount.js).
 */
import { createHash } from "crypto";

export const MAX_FAILURES = 10;
export const WINDOW_SECONDS = 15 * 60;
const KNOWN_SECONDS = 180 * 24 * 60 * 60;
const NEW_DEVICES = "new";

const digest = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const failureKey = (academyId, userId) => `login-fail/${digest(academyId, userId)}`;
const knownKey = (academyId, userId, device) => `login-known/${digest(academyId, userId, device)}`;

/**
 * @param {{
 *   store: {
 *     count: (key: string, field: string, ttlSeconds: number) => Promise<number>,
 *     forget: (key: string, field?: string) => Promise<void>,
 *     isMarked: (key: string) => Promise<boolean>,
 *     mark: (key: string, ttlSeconds: number) => Promise<void>,
 *   },
 *   onError?: (err: Error) => void,
 * }} deps store: loginAttemptStore.js. 저장소에 문제가 있으면 세지 않고 로그인을 이어 간다.
 */
export const createLoginAttempts = ({ store, onError = () => {} }) => {
  const safely = async (work, fallback) => {
    try {
      return await work();
    } catch (err) {
      onError(err);
      return fallback;
    }
  };

  return {
    /**
     * 한 번의 시도를 시작한다. 함께 온 시도들이 한도를 넘지 않도록 비밀번호를 보기 전에 먼저 센다.
     * @returns {Promise<{ allowed: boolean, succeed: () => Promise<void> }>}
     */
    begin: async ({ academyId, userId, device }) => {
      const key = failureKey(academyId, userId);
      const known = device ? knownKey(academyId, userId, device) : null;
      const field = known && (await safely(() => store.isMarked(known), false)) ? digest(device) : NEW_DEVICES;
      const tried = await safely(() => store.count(key, field, WINDOW_SECONDS), 0);
      return {
        allowed: tried <= MAX_FAILURES,
        succeed: () =>
          safely(async () => {
            await store.forget(key, field);
            if (known) await store.mark(known, KNOWN_SECONDS);
          }),
      };
    },

    /** 이 계정에 대해 센 것을 모두 지운다. */
    clear: ({ academyId, userId }) => safely(() => store.forget(failureKey(academyId, userId))),
  };
};
