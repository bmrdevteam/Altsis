import {
  ALL_FEATURE_FLAGS,
  SCRIPTED_DEMO_KEY,
  describeDemoAi,
  hasEnvKey,
  isLocalMongoUrl,
  mongoHosts,
  parseSeedOptions,
  pickDemoAi,
} from "../../scripts/lib/demoSeedPlan.js";
import { academySchema } from "../../src/models/Academy.js";
import { AI_PROVIDERS } from "../../src/services/aiProvider.js";

const REAL_KEY = "demo-test-key-not-real";

describe("demoSeedPlan: 이 컴퓨터의 DB인지", () => {
  test.each([
    "mongodb://127.0.0.1:27017",
    "mongodb://localhost:27017/altsis",
    "mongodb://user:pw@localhost:27017/?authSource=admin",
    "mongodb://[::1]:27017",
    "mongodb://localhost:27017,127.0.0.1:27018",
  ])("%s 는 로컬이다", (url) => {
    expect(isLocalMongoUrl(url)).toBe(true);
  });

  test.each([
    "",
    "localhost:27017",
    "mongodb+srv://cluster0.example.net/altsis",
    "mongodb://db.example.com:27017",
    "mongodb://localhost:27017,db.example.com:27017",
    // 계정 자리에 localhost를 적어도 실제 호스트는 뒤쪽이다.
    "mongodb://localhost:27017@db.example.com:27017",
  ])("%s 는 로컬이 아니다", (url) => {
    expect(isLocalMongoUrl(url)).toBe(false);
  });

  test("호스트만 뽑고 포트와 계정은 버린다", () => {
    expect(mongoHosts("mongodb://user:pw@LocalHost:27017,10.0.0.5:27018/db")).toEqual([
      "localhost",
      "10.0.0.5",
    ]);
  });
});

describe("demoSeedPlan: 실행 옵션", () => {
  test("옵션이 없으면 기본 데모만 만든다", () => {
    expect(parseSeedOptions([], {})).toEqual({ allFeatures: false, aiFrom: "", scripted: false });
  });

  test("--scripted 나 환경 변수로 스크립트 응답으로 되돌린다", () => {
    expect(parseSeedOptions(["--all-features", "--scripted"], {}).scripted).toBe(true);
    expect(parseSeedOptions([], { ALTER_DEMO_AI_SCRIPTED: "1" }).scripted).toBe(true);
    expect(parseSeedOptions([], { ALTER_DEMO_AI_SCRIPTED: "yes" }).scripted).toBe(false);
  });

  test("--all-features 나 환경 변수로 전체 기능을 켠다", () => {
    expect(parseSeedOptions(["--all-features"], {}).allFeatures).toBe(true);
    expect(parseSeedOptions([], { ALTER_DEMO_ALL_FEATURES: "1" }).allFeatures).toBe(true);
    expect(parseSeedOptions([], { ALTER_DEMO_ALL_FEATURES: "0" }).allFeatures).toBe(false);
  });

  test("키를 가져올 학원 id는 앞뒤 공백을 뗀다", () => {
    expect(parseSeedOptions([], { ALTER_DEMO_AI_FROM: "  myschool " }).aiFrom).toBe("myschool");
  });

  test("켜는 스위치는 모두 학원 모델에 있는 필드다", () => {
    for (const flag of ALL_FEATURE_FLAGS) {
      expect(academySchema.path(flag)).toBeDefined();
    }
    expect(new Set(ALL_FEATURE_FLAGS).size).toBe(ALL_FEATURE_FLAGS.length);
  });
});

describe("demoSeedPlan: 데모 학원의 모델 설정", () => {
  test("아무것도 없으면 가짜 키를 쓴다", () => {
    const ai = pickDemoAi({});
    expect(ai).toMatchObject({ apiKey: SCRIPTED_DEMO_KEY, scripted: true, origin: "scripted" });
    expect(ai.model).toBe(AI_PROVIDERS[ai.provider].defaultModel);
  });

  test("환경 변수의 키가 가장 먼저다", () => {
    const ai = pickDemoAi({
      env: { ALTER_DEMO_AI_KEY: ` ${REAL_KEY} `, ALTER_DEMO_AI_PROVIDER: "Anthropic" },
      source: { aiApiKey: "from-academy", aiProvider: "openai", aiModel: "m" },
      previous: { aiApiKey: "kept", aiProvider: "openai", aiModel: "m" },
    });
    expect(ai).toEqual({
      provider: "anthropic",
      model: AI_PROVIDERS.anthropic.defaultModel,
      apiKey: REAL_KEY,
      scripted: false,
      origin: "env",
    });
  });

  test("모르는 제공자 이름이면 기본 제공자와 그 기본 모델을 쓴다", () => {
    const ai = pickDemoAi({ env: { ALTER_DEMO_AI_KEY: REAL_KEY, ALTER_DEMO_AI_PROVIDER: "unknown" } });
    expect(ai.provider).toBe("openai");
    expect(ai.model).toBe(AI_PROVIDERS.openai.defaultModel);
  });

  test("모델을 적으면 그 모델을 쓴다", () => {
    const ai = pickDemoAi({
      env: { ALTER_DEMO_AI_KEY: REAL_KEY, ALTER_DEMO_AI_PROVIDER: "openai", ALTER_DEMO_AI_MODEL: " my-model " },
    });
    expect(ai.model).toBe("my-model");
  });

  test("다른 학원의 설정을 그대로 가져온다", () => {
    const ai = pickDemoAi({
      source: { aiApiKey: REAL_KEY, aiProvider: "gemini", aiModel: "some-model" },
      previous: { aiApiKey: "kept", aiProvider: "openai", aiModel: "m" },
    });
    expect(ai).toMatchObject({ provider: "gemini", model: "some-model", apiKey: REAL_KEY, origin: "academy" });
  });

  test("다시 시드해도 전에 넣은 실제 키를 잃지 않는다", () => {
    const ai = pickDemoAi({ previous: { aiApiKey: REAL_KEY, aiProvider: "openai", aiModel: "kept-model" } });
    expect(ai).toMatchObject({ apiKey: REAL_KEY, model: "kept-model", scripted: false, origin: "kept" });
  });

  test("되돌리기를 고르면 환경 변수·다른 학원·전에 넣은 키가 있어도 스크립트 응답을 쓴다", () => {
    const real = { aiApiKey: REAL_KEY, aiProvider: "anthropic", aiModel: "m" };
    const ai = pickDemoAi({
      env: { ALTER_DEMO_AI_KEY: REAL_KEY },
      source: real,
      previous: real,
      forceScripted: true,
    });
    expect(ai).toMatchObject({ apiKey: SCRIPTED_DEMO_KEY, scripted: true, origin: "scripted" });
    expect(ai.model).toBe(AI_PROVIDERS[ai.provider].defaultModel);
  });

  test("환경 변수의 키는 실제 키일 때만 있다고 본다", () => {
    expect(hasEnvKey({ ALTER_DEMO_AI_KEY: REAL_KEY })).toBe(true);
    expect(hasEnvKey({ ALTER_DEMO_AI_KEY: SCRIPTED_DEMO_KEY })).toBe(false);
    expect(hasEnvKey({ ALTER_DEMO_AI_KEY: "  " })).toBe(false);
    expect(hasEnvKey({})).toBe(false);
    expect(hasEnvKey()).toBe(false);
  });

  test("가짜 키는 실제 키로 치지 않는다", () => {
    const fake = { aiApiKey: SCRIPTED_DEMO_KEY, aiProvider: "openai", aiModel: "m" };
    expect(pickDemoAi({ env: { ALTER_DEMO_AI_KEY: SCRIPTED_DEMO_KEY }, source: fake, previous: fake }).scripted).toBe(
      true
    );
  });

  test("화면에 찍는 설명에는 키가 들어가지 않는다", () => {
    for (const input of [
      { env: { ALTER_DEMO_AI_KEY: REAL_KEY } },
      { source: { aiApiKey: REAL_KEY, aiProvider: "openai" } },
      { previous: { aiApiKey: REAL_KEY, aiProvider: "openai" } },
    ]) {
      const line = describeDemoAi(pickDemoAi(input));
      expect(line).not.toContain(REAL_KEY);
      expect(line).toContain("실제 모델");
    }
    expect(describeDemoAi(pickDemoAi({}))).toContain("스크립트 응답");
  });
});
