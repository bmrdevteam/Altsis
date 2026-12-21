/**
 * 비밀번호 재설정 토큰 저장소(Redis). 규칙은 services/passwordReset.js에 있다.
 */
import { client } from "../_database/redis/index.js";

export const passwordResetStore = {
  /** 키가 없을 때만 넣는다. 넣었으면 true */
  putIfAbsent: async (key, value, ttlSeconds) =>
    (await client.v4.set(key, value, { NX: true, EX: ttlSeconds })) === "OK",

  put: async (key, value, ttlSeconds) => {
    await client.v4.set(key, value, { EX: ttlSeconds });
  },

  /** 읽고 지운다. 지운 쪽만 값을 받으므로 같은 토큰을 동시에 두 번 써도 한 번만 통한다. */
  take: async (key) => {
    const value = await client.v4.get(key);
    if (!value) return null;
    return (await client.v4.del(key)) === 1 ? value : null;
  },
};
