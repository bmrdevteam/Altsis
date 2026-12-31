/** 소유자 「키 관리」: 보기, 바꾸기, 바꿀 날. 비밀 값은 돌려주지 않는다. */
import { addDays } from "../../utils/schoolTime.js";
import { getPlatformSettings } from "../platformSettings.js";
import { DATED_SERVICES, SERVICE_KEYS } from "./catalog.js";
import { awsRotatesItself, checkNewKeys } from "./check.js";
import { dueOf, nextChangeOn, today } from "./due.js";
import { saveServiceKeyDate, saveServiceKeys, serviceEnv, serviceKeyDates } from "./store.js";

export class ServiceKeyError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

const valueOf = (env, name) => String(env[name] || "").trim();

export const listServiceKeys = async () => {
  const env = serviceEnv();
  const [day, platform] = await Promise.all([today(), getPlatformSettings()]);
  const dated = (id) => ({ changeOn: serviceKeyDates()[id] || null, due: dueOf(serviceKeyDates()[id], day) });
  return {
    services: Object.fromEntries([
      ...Object.entries(SERVICE_KEYS).map(([id, { fields }]) => [
        id,
        {
          ...dated(id),
          on: fields.every(({ name, need }) => !need || valueOf(env, name)),
          fields: fields.map(({ name, secret }) => ({ name, secret, saved: !!valueOf(env, name), ...(secret ? {} : { value: valueOf(env, name) }) })),
        },
      ]),
      ["ai", { ...dated("ai"), on: !!platform.aiApiKey, provider: platform.aiProvider }],
    ]),
    // 구글 OAuth 클라이언트에 등록할 주소. 비밀이 아니다
    googleRedirectUri: valueOf(env, "GOOGLE_CALENDAR_REDIRECT_URI"),
    awsRotatesItself: awsRotatesItself(),
  };
};

/** 키를 바꾼 뒤: 다가온 날은 한 해 뒤로 민다 */
export const moveChangeDay = async (id) => {
  const changeOn = serviceKeyDates()[id];
  const next = changeOn && nextChangeOn(changeOn, await today());
  if (next && next !== changeOn) await saveServiceKeyDate(id, next);
};

/** 적어 넣은 칸만. 모르는 칸은 버리지 않고 거절한다 */
const readValues = (fields, raw) => {
  const values = {};
  for (const [name, value] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
    const field = fields.find((row) => row.name === name);
    if (!field || typeof value !== "string") throw new ServiceKeyError("KEY_FIELD_INVALID");
    const text = value.trim();
    if (!text) continue;
    if (!field.shape.test(text)) throw new ServiceKeyError("KEY_FIELD_INVALID");
    values[name] = text;
  }
  if (!Object.keys(values).length) throw new ServiceKeyError("KEY_REQUIRED");
  return values;
};

/** 그 회사가 거절한 키는 저장하지 않는다. 답을 듣지 못했으면 저장하고 그렇게 알린다. */
export const changeServiceKeys = async (id, raw) => {
  const service = Object.hasOwn(SERVICE_KEYS, id) ? SERVICE_KEYS[id] : null;
  if (!service) throw new ServiceKeyError("KEY_SERVICE_UNKNOWN", 404);
  const values = readValues(service.fields, raw);
  const env = { ...serviceEnv(), ...values };
  if (service.fields.some(({ name, need }) => need && !valueOf(env, name))) throw new ServiceKeyError("KEY_REQUIRED");
  const state = await checkNewKeys(id, values);
  if (state === "bad") throw new ServiceKeyError("KEY_REFUSED");
  await saveServiceKeys(values);
  await moveChangeDay(id);
  return state;
};

export const changeServiceKeyDay = async (id, changeOn) => {
  if (!DATED_SERVICES.includes(id)) throw new ServiceKeyError("KEY_SERVICE_UNKNOWN", 404);
  if (changeOn !== null && !(typeof changeOn === "string" && addDays(changeOn, 0) === changeOn)) throw new ServiceKeyError("KEY_DATE_INVALID");
  await saveServiceKeyDate(id, changeOn);
};
