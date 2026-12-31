/**
 * 외부 서비스에 지금 키로 들어가지는지 물어본다. 자료를 만들거나 바꾸지 않는다.
 * ok: 들어가진다 · bad: 키를 거절했다 · off: 키가 없다 · unknown: 답이 없거나 다른 까닭
 */
import aws from "aws-sdk";
import { awsAuth, usesAwsRole } from "../../_s3/awsAuth.js";
import { fileBucket, fileS3 } from "../../_s3/fileBucket.js";
import { redisClient } from "../../_database/index.js";
import { root } from "../../_database/mongodb/root.js";
import { logger } from "../../log/logger.js";
import { listProviderModels } from "../aiProvider.js";
import { getPlatformSettings } from "../platformSettings.js";
import { serviceEnv } from "./store.js";

const TIMEOUT_MS = 10_000;
const AWS_REFUSED = new Set(["InvalidClientTokenId", "SignatureDoesNotMatch", "InvalidAccessKeyId", "ExpiredToken"]);

/** 있을 수 없는 코드를 바꿔 달라고 한다. 클라이언트가 맞으면 코드가 틀렸다고(invalid_grant), 아니면 클라이언트가 틀렸다고 답한다. */
export const checkGoogle = async (env, fetchImpl = fetch) => {
  const [id, secret] = [env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET].map((value) => String(value || "").trim());
  if (!id || !secret) return "off";
  const response = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: id,
      client_secret: secret,
      code: "altsis-key-check",
      grant_type: "authorization_code",
      redirect_uri: String(env.GOOGLE_CALENDAR_REDIRECT_URI || "").trim(),
    }).toString(),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const { error } = await response.json();
  if (error === "invalid_grant") return "ok";
  return ["invalid_client", "unauthorized_client"].includes(error) ? "bad" : "unknown";
};

export const checkPixabay = async (env, fetchImpl = fetch) => {
  const key = String(env.PIXABAY_API_KEY || "").trim();
  if (!key) return "off";
  const query = new URLSearchParams({ key, q: "school", per_page: "3" });
  const response = await fetchImpl(`https://pixabay.com/api/?${query}`, { redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.ok) return "ok";
  return [400, 401, 403].includes(response.status) ? "bad" : "unknown";
};

const checkAi = async () => {
  const { aiProvider: provider, aiApiKey: apiKey } = await getPlatformSettings();
  if (!apiKey) return "off";
  try {
    await listProviderModels({ provider, apiKey });
    return "ok";
  } catch (err) {
    if (err?.status === 401 || err?.status === 403) return "bad";
    throw err;
  }
};

/** 버킷 권한은 키마다 달라서 누구인지만 묻는다. 다른 저장소(MinIO)에는 그런 물음이 없어 버킷을 두드린다. */
const askAws = (env) => {
  if (String(env.s3_endpoint2 || "").trim()) return fileS3.headBucket({ Bucket: fileBucket }).promise();
  const pairs = [
    [env.s3_accessKeyId, env.s3_secretAccessKey],
    [env.s3_accessKeyId2, env.s3_secretAccessKey2],
  ];
  return Promise.all(
    pairs.map((pair) => new aws.STS({ ...awsAuth(...pair), region: env.s3_region.trim(), httpOptions: { timeout: TIMEOUT_MS }, maxRetries: 1 }).getCallerIdentity().promise())
  );
};

const checkAws = async (env = process.env) => {
  try {
    await askAws(env);
    return "ok";
  } catch (err) {
    if (AWS_REFUSED.has(err?.code)) return "bad";
    throw err;
  }
};

const CHECKS = {
  google: () => checkGoogle(serviceEnv()),
  pixabay: () => checkPixabay(serviceEnv()),
  ai: checkAi,
  aws: () => checkAws(),
  mongodb: async () => ((await root.db.admin().ping()).ok === 1 ? "ok" : "unknown"),
  redis: async () => ((await redisClient.v4.ping()) === "PONG" ? "ok" : "unknown"),
};

/** 확인하다 난 오류는 까닭만 적는다. 주소에 키가 실리는 곳(Pixabay)이 있어 오류 글은 남기지 않는다. */
export const stateOf = async (id, ask) => {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(resolve, TIMEOUT_MS, "unknown");
  });
  try {
    return await Promise.race([ask(), late]);
  } catch (err) {
    logger.error(`service key check failed (${id}): ${err?.code || err?.name}`);
    return "unknown";
  } finally {
    clearTimeout(timer);
  }
};

/** @returns {Promise<Record<string, "ok"|"bad"|"off"|"unknown">>} */
export const checkAllServices = async () =>
  Object.fromEntries(await Promise.all(Object.entries(CHECKS).map(async ([id, ask]) => [id, await stateOf(id, ask)])));

/** 새 값이 맞는지 저장하기 전에 본다. */
export const checkNewKeys = (id, values) => {
  const env = { ...serviceEnv(), ...values };
  return stateOf(id, () => ({ google: checkGoogle, pixabay: checkPixabay })[id](env));
};

export const awsRotatesItself = usesAwsRole;
