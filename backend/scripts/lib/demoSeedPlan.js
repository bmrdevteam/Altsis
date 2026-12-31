/**
 * 로컬 데모 시드의 판단만 모은 곳. DB에 닿지 않아 테스트에서 그대로 부른다.
 * - 이 DB가 이 컴퓨터의 MongoDB인가
 * - 어떤 옵션으로 실행했는가
 * - 데모 학원이 어떤 모델 설정을 쓸 것인가(키는 돌려주기만 하고 찍지 않는다)
 */

import { SCRIPTED_AGENT_API_KEY } from "../../src/alter/providers/scripted.js";
import { AI_PROVIDERS, isValidProvider } from "../../src/services/aiProvider.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** 데모 학원의 가짜 키. 비밀값이 아니다. 이 값이면 실제 모델을 부르지 않는다. */
export const SCRIPTED_DEMO_KEY = SCRIPTED_AGENT_API_KEY;

/** 제공자를 적지 않았거나 모르는 이름일 때 쓰는 제공자. 모델 기본값은 앱의 제공자 목록을 따른다. */
const DEFAULT_PROVIDER = "openai";

/** `--all-features`가 켜는 학원 스위치. 운영에서는 소유자가 하나씩 켜는 것들이다. */
export const ALL_FEATURE_FLAGS = [
  "chatEnabled",
  "alterSchedulesEnabled",
  "alterEventTriggersEnabled",
  "alterMcpEnabled",
  "alterStudentModeEnabled",
  "alterDmEnabled",
  "alterDmReadEnabled",
  "alterGoogleCalendarEnabled",
  "alterExternalMcpEnabled",
  "alterGoogleDriveEnabled",
  "webSearchEnabled",
  "imageGenEnabled",
];

export const mongoHosts = (url) => {
  const match = /^mongodb:\/\/(?:[^@/]*@)?([^/?]+)/i.exec(String(url || "").trim());
  if (!match) return [];
  return match[1].split(",").map((entry) => entry.replace(/:\d+$/, "").toLowerCase());
};

/** 모든 호스트가 이 컴퓨터일 때만 참. `mongodb+srv://`는 언제나 거짓이다. */
export const isLocalMongoUrl = (url) => {
  const hosts = mongoHosts(url);
  return hosts.length > 0 && hosts.every((host) => LOCAL_HOSTS.has(host));
};

/**
 * @param {string[]} argv - process.argv.slice(2)
 * @param {object} env - process.env
 * @returns {{ allFeatures: boolean, aiFrom: string, scripted: boolean }}
 */
export const parseSeedOptions = (argv = [], env = {}) => ({
  allFeatures: argv.includes("--all-features") || String(env.ALTER_DEMO_ALL_FEATURES || "").trim() === "1",
  aiFrom: String(env.ALTER_DEMO_AI_FROM || "").trim(),
  // 실제 키를 넣어 본 뒤 다시 스크립트 응답으로 돌아갈 때 쓴다.
  scripted: argv.includes("--scripted") || String(env.ALTER_DEMO_AI_SCRIPTED || "").trim() === "1",
});

/** 환경 변수에 실제 모델 키가 들어 있는가. */
export const hasEnvKey = (env = {}) => isRealKey(env.ALTER_DEMO_AI_KEY);

const isRealKey = (key) => {
  const value = String(key || "").trim();
  return Boolean(value) && value !== SCRIPTED_DEMO_KEY;
};

const knownProvider = (value) => {
  const provider = String(value || "").trim().toLowerCase();
  return isValidProvider(provider) ? provider : "";
};

const withModel = (provider, model, key, origin) => {
  const picked = knownProvider(provider) || DEFAULT_PROVIDER;
  return {
    provider: picked,
    model: String(model || "").trim() || AI_PROVIDERS[picked].defaultModel,
    apiKey: String(key).trim(),
    scripted: false,
    origin,
  };
};

const scriptedAi = () => ({
  provider: DEFAULT_PROVIDER,
  model: AI_PROVIDERS[DEFAULT_PROVIDER].defaultModel,
  apiKey: SCRIPTED_DEMO_KEY,
  scripted: true,
  origin: "scripted",
});

/**
 * 데모 학원의 모델 설정을 고른다. 먼저 맞는 것을 쓴다.
 * 1. 환경 변수 ALTER_DEMO_AI_KEY (+ ALTER_DEMO_AI_PROVIDER, ALTER_DEMO_AI_MODEL)
 * 2. ALTER_DEMO_AI_FROM으로 고른 다른 학원의 설정(source)
 * 3. 시드 전에 데모 학원에 있던 실제 키(previous). 다시 시드해도 키를 잃지 않는다.
 * 4. 가짜 키(스크립트 응답)
 * forceScripted면 위 셋을 보지 않고 가짜 키로 되돌린다.
 * @param {{ env?: object, source?: object|null, previous?: object|null, forceScripted?: boolean }} input
 * @returns {{ provider: string, model: string, apiKey: string, scripted: boolean, origin: string }}
 */
export const pickDemoAi = ({ env = {}, source = null, previous = null, forceScripted = false } = {}) => {
  if (forceScripted) return scriptedAi();
  if (isRealKey(env.ALTER_DEMO_AI_KEY)) {
    return withModel(env.ALTER_DEMO_AI_PROVIDER, env.ALTER_DEMO_AI_MODEL, env.ALTER_DEMO_AI_KEY, "env");
  }
  if (source && isRealKey(source.aiApiKey)) {
    return withModel(source.aiProvider, source.aiModel, source.aiApiKey, "academy");
  }
  if (previous && isRealKey(previous.aiApiKey)) {
    return withModel(previous.aiProvider, previous.aiModel, previous.aiApiKey, "kept");
  }
  return scriptedAi();
};

const ORIGIN_LABEL = {
  env: "환경 변수의 키",
  academy: "다른 학원에서 가져온 키",
  kept: "전에 넣어 둔 키를 그대로 둠",
};

/** 화면에 찍는 한 줄. 키 값은 넣지 않는다. */
export const describeDemoAi = (ai) =>
  ai?.scripted
    ? "스크립트 응답 (모델 키 없음, 정해진 문장과 `도구 <이름>` 명령만 답함)"
    : `실제 모델 ${ai.provider} / ${ai.model} (${ORIGIN_LABEL[ai.origin] || ai.origin})`;
