/** 로그인 실패 수와 쓰던 기기의 저장소(Redis). 규칙은 services/loginAttempts.js에 있다. */
import { client } from "../_database/redis/index.js";
import { logger } from "../log/logger.js";
import { createLoginAttempts } from "./loginAttempts.js";

/** 세면서, 처음 센 때부터의 기한을 단다. 나누어 부르면 그 사이 서버가 꺼졌을 때 기한 없는 잠금이 남는다. */
const COUNT = `local n = redis.call("hincrby", KEYS[1], ARGV[1], 1)
if redis.call("ttl", KEYS[1]) < 0 then redis.call("expire", KEYS[1], ARGV[2]) end
return n`;

export const loginAttemptStore = {
  count: async (key, field, ttlSeconds) =>
    Number(await client.v4.eval(COUNT, { keys: [key], arguments: [field, String(ttlSeconds)] })),
  forget: async (key, field) => {
    await (field ? client.v4.hDel(key, field) : client.v4.del(key));
  },
  isMarked: async (key) => (await client.v4.exists(key)) === 1,
  mark: async (key, ttlSeconds) => {
    await client.v4.set(key, "1", { EX: ttlSeconds });
  },
};

export const loginAttempts = createLoginAttempts({
  store: loginAttemptStore,
  onError: (err) => logger.error(`login attempts: ${err.message}`),
});
