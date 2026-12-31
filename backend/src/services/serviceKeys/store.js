/**
 * 소유자가 저장한 외부 서비스 키(구글 연결, Pixabay). 루트 DB의 PlatformSetting에 감싸 두고, 서버는 풀어서 메모리에 든다.
 *
 * - 쓰는 쪽(googleOAuthConfig, picturesEnabled…)은 기다리지 않고 읽으므로, 켤 때 읽어 두고 30초마다 새로 읽는다.
 *   DB를 같이 쓰는 다른 서버에도 30초 안에 들어간다. 배포하지 않아도 된다.
 * - 저장한 값이 없으면 환경 변수를 그대로 쓴다.
 * - 감싸는 키는 utils/connectionBox.js와 같다. 감쌀 키가 없는 서버에서는 저장하지 않는다(평문으로 두지 않는다).
 */
import { logger } from "../../log/logger.js";
import { PlatformSetting, PLATFORM_SETTING_KEY } from "../../models/PlatformSetting.js";
import { openConnectionSecret, sealConnectionSecret } from "../../utils/connectionBox.js";
import { SERVICE_KEY_NAMES } from "./catalog.js";

export const REFRESH_MS = 30_000;

/** 푼 값. 이름마다 하나 */
let saved = {};
/** 서비스마다 바꿀 날 "YYYY-MM-DD" */
let dates = {};

/** 저장한 키가 환경 변수를 덮은 것. 구글 로그인은 이것이 아니라 process.env를 본다(로그인과 연결의 프로젝트가 달라도 된다). */
export const serviceEnv = (env = process.env) => ({ ...env, ...saved });

export const savedServiceKeys = () => saved;
export const serviceKeyDates = () => dates;

const open = (name, sealed) => {
  const value = openConnectionSecret(sealed);
  if (!value) logger.error(`service key ${name} could not be opened; using the environment value`);
  return value;
};

export const loadServiceKeys = async () => {
  const doc = await PlatformSetting.findOne({ key: PLATFORM_SETTING_KEY }).select("+serviceKeys").lean();
  const next = {};
  for (const name of SERVICE_KEY_NAMES) {
    const sealed = doc?.serviceKeys?.[name];
    const value = sealed ? open(name, sealed) : "";
    if (value) next[name] = value;
  }
  saved = next;
  dates = Object.fromEntries(Object.entries(doc?.serviceKeyDates || {}).flatMap(([id, row]) => (row?.changeOn ? [[id, row.changeOn]] : [])));
};

const write = async (update) => {
  await PlatformSetting.updateOne({ key: PLATFORM_SETTING_KEY }, { ...update, $setOnInsert: { key: PLATFORM_SETTING_KEY } }, { upsert: true });
  await loadServiceKeys();
};

/** @param {Record<string, string>} values 환경 변수 이름: 새 값 */
export const saveServiceKeys = (values) =>
  write({ $set: Object.fromEntries(Object.entries(values).map(([name, value]) => [`serviceKeys.${name}`, sealConnectionSecret(value)])) });

/** @param {string|null} changeOn "YYYY-MM-DD", 비우면 지운다 */
export const saveServiceKeyDate = (id, changeOn) =>
  write(changeOn ? { $set: { [`serviceKeyDates.${id}`]: { changeOn } } } : { $unset: { [`serviceKeyDates.${id}`]: 1 } });

/**
 * 이 알림을 보낼 차례인지. DB를 같이 쓰는 서버가 여럿이어도 하나만 참이다.
 * @param {string} mark 바꿀 날과 단계. 바꿀 날을 고치면 다시 알린다
 */
export const claimServiceKeyNotice = async (id, mark) => {
  const result = await PlatformSetting.updateOne(
    { key: PLATFORM_SETTING_KEY, [`serviceKeyDates.${id}.changeOn`]: { $exists: true }, [`serviceKeyDates.${id}.noticed`]: { $ne: mark } },
    { $set: { [`serviceKeyDates.${id}.noticed`]: mark } }
  );
  return result.modifiedCount === 1;
};

/** 서버를 켤 때. 읽지 못해도 서버는 켜지고 환경 변수를 쓰며, 다음 차례에 다시 읽는다. */
export const startServiceKeys = async () => {
  const refresh = () => loadServiceKeys().catch((err) => logger.error(`service keys refresh failed: ${err.message}`));
  await refresh();
  setInterval(refresh, REFRESH_MS).unref();
};
