/** 찾은 그림의 보관(Redis). 보관하지 못해도 찾기는 된다. */
import { logger } from "../../log/logger.js";

const redis = async () => {
  const { client, isConnected } = await import("../../_database/redis/index.js");
  return isConnected ? client.v4 : null;
};

const quietly = async (work) => {
  try {
    const client = await redis();
    return client ? await work(client) : null;
  } catch (err) {
    logger.warn?.(`pictures store: ${err?.message}`);
    return null;
  }
};

export const pictureStore = {
  get: (key) => quietly(async (client) => JSON.parse((await client.get(key)) || "null")),
  set: (key, value, seconds) => quietly((client) => client.set(key, JSON.stringify(value), { EX: seconds })),
};
