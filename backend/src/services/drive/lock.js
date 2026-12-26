/**
 * 한 자리의 폴더 모양을 바꾸는 일(이동·복원·영구 삭제)을 한 번에 하나만 하게 한다.
 * 두 폴더를 동시에 서로의 안으로 옮기면 둘 다 어디에도 없는 고리가 되기 때문이다.
 */
import { randomUUID } from "crypto";
import { client } from "../../_database/redis/index.js";
import { logger } from "../../log/logger.js";
import { DriveError } from "./limits.js";

const TTL_MS = 120 * 1000;
const WAIT_MS = 150;
const MAX_WAITS = 40;
/** 내가 잡은 잠금만 푼다. 시간이 지나 다른 요청이 잡은 것은 두어야 한다. */
const RELEASE = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const withSpaceLock = async (academyId, space, work) => {
  const key = `drive-tree:${academyId}:${space.type}:${space.id}`;
  const token = randomUUID();
  for (let waits = 0; !(await client.v4.set(key, token, { NX: true, PX: TTL_MS })); waits += 1) {
    if (waits >= MAX_WAITS) throw new DriveError(409, "DRIVE_BUSY");
    await sleep(WAIT_MS);
  }
  try {
    return await work();
  } finally {
    // 풀지 못해도 일은 끝났다. 여기서 던지면 끝난 일이 실패로 보인다. 잠금은 시간이 지나면 풀린다.
    await client.v4.eval(RELEASE, { keys: [key], arguments: [token] }).catch((err) => logger.error(`drive unlock failed: ${err.message}`));
  }
};
