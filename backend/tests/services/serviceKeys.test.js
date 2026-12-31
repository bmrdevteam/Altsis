/** 소유자 「키 관리」: 감싸 저장하기, 환경 변수보다 먼저 쓰기, 거절된 키, 바꿀 날과 알림, 요청 기록에 남지 않기. 밖으로 요청하지 않는다. */
const mockDoc = { value: null };
const mockUpdate = jest.fn();
jest.mock("../../src/models/PlatformSetting.js", () => ({
  PLATFORM_SETTING_KEY: "default",
  PlatformSetting: {
    findOne: () => ({ select: () => ({ lean: async () => mockDoc.value }) }),
    updateOne: (...args) => mockUpdate(...args),
  },
}));
jest.mock("../../src/_database/index.js", () => ({ redisClient: {} }));
const mockSend = jest.fn();
jest.mock("../../src/services/notifications.js", () => ({ sendAutoNotification: (args) => mockSend(args) }));
jest.mock("../../src/models/index.js", () => ({
  User: () => ({ find: () => ({ select: () => ({ lean: async () => [{ _id: "o1", userId: "owner", userName: "소유자" }] }) }) }),
}));

import { googleOAuthConfig } from "../../src/services/alterGoogleOAuth.js";
import { googlePickerConfig } from "../../src/services/alterGoogleDrive.js";
import { picturesEnabled } from "../../src/services/pictures/pixabay.js";
import { checkGoogle, checkPixabay, stateOf } from "../../src/services/serviceKeys/check.js";
import { dueOf, nextChangeOn, notifyDueKeys, stageOf } from "../../src/services/serviceKeys/due.js";
import { changeServiceKeyDay, changeServiceKeys, listServiceKeys } from "../../src/services/serviceKeys/index.js";
import { loadServiceKeys, serviceEnv } from "../../src/services/serviceKeys/store.js";
import { clearPlatformSettingsCache } from "../../src/services/platformSettings.js";
import { sealConnectionSecret } from "../../src/utils/connectionBox.js";
import { isSealed } from "../../src/utils/secretBox.js";
import { sanitizeLogBody } from "../../src/utils/sanitizeLogBody.js";

const NAMES = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GOOGLE_CALENDAR_REDIRECT_URI", "GOOGLE_PICKER_API_KEY", "GOOGLE_CLOUD_PROJECT_NUMBER", "PIXABAY_API_KEY", "session_key", "ENCKEY_S"];
const before = Object.fromEntries(NAMES.map((name) => [name, process.env[name]]));
const restore = (values) =>
  Object.entries(values).forEach(([name, value]) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  });
const ID = "123-new.apps.googleusercontent.com";
const SECRET = "GOCSPX-new-secret";

/** updateOne을 메모리의 문서 하나에 적용한다("a.b" 자리와 $unset만). */
const apply = (filter, update) => {
  const doc = (mockDoc.value ||= {});
  const at = (path, set) => {
    const parts = path.split(".");
    const last = parts.pop();
    set(parts.reduce((row, part) => (row[part] ||= {}), doc), last);
  };
  Object.entries(update.$set || {}).forEach(([path, value]) => at(path, (row, last) => (row[last] = value)));
  Object.keys(update.$unset || {}).forEach((path) => at(path, (row, last) => delete row[last]));
  return { modifiedCount: 1 };
};

const realFetch = global.fetch;
const answer = (body, status = 200) => (global.fetch = jest.fn(async () => new Response(JSON.stringify(body), { status })));

beforeEach(async () => {
  restore(Object.fromEntries(NAMES.map((name) => [name, undefined])));
  process.env.session_key = "session-secret";
  mockDoc.value = null;
  mockUpdate.mockImplementation(async (filter, update) => apply(filter, update));
  mockSend.mockResolvedValue([]);
  clearPlatformSettingsCache();
  await loadServiceKeys();
});
afterAll(() => {
  restore(before);
  global.fetch = realFetch;
});

describe("저장한 키를 쓰기", () => {
  test("저장한 값이 환경 변수보다 먼저이고, 없는 칸은 환경 변수를 쓴다. 로그인이 보는 환경 변수는 그대로다", async () => {
    Object.assign(process.env, { GOOGLE_CLIENT_ID: "login.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "old-secret", GOOGLE_CALENDAR_REDIRECT_URI: "https://a.test/cb" });
    expect(googleOAuthConfig()).toMatchObject({ clientId: "login.apps.googleusercontent.com", clientSecret: "old-secret" });
    mockDoc.value = { serviceKeys: { GOOGLE_CLIENT_ID: sealConnectionSecret(ID) } };
    await loadServiceKeys();
    expect(googleOAuthConfig()).toEqual({ clientId: ID, clientSecret: "old-secret", redirectUri: "https://a.test/cb" });
    expect(process.env.GOOGLE_CLIENT_ID).toBe("login.apps.googleusercontent.com");
  });

  test("파일 고르기 창과 그림 찾기도 저장한 값으로 켜진다", async () => {
    expect([googlePickerConfig(), picturesEnabled()]).toEqual([null, false]);
    mockDoc.value = {
      serviceKeys: Object.fromEntries(
        Object.entries({ GOOGLE_PICKER_API_KEY: "AIza-picker", GOOGLE_CLOUD_PROJECT_NUMBER: "12345", PIXABAY_API_KEY: "pix" }).map(([name, value]) => [name, sealConnectionSecret(value)])
      ),
    };
    await loadServiceKeys();
    expect(googlePickerConfig()).toEqual({ apiKey: "AIza-picker", appId: "12345" });
    expect(picturesEnabled()).toBe(true);
  });

  test("풀 수 없는 값은 쓰지 않고 환경 변수로 돌아간다", async () => {
    process.env.PIXABAY_API_KEY = "from-env";
    mockDoc.value = { serviceKeys: { PIXABAY_API_KEY: sealConnectionSecret("x", { session_key: "other" }) } };
    await loadServiceKeys();
    expect(serviceEnv().PIXABAY_API_KEY).toBe("from-env");
  });
});

describe("바꾸기", () => {
  test("맞는 키만 감싸서 저장하고 바로 쓴다. 화면에는 비밀 값을 보내지 않는다", async () => {
    answer({ error: "invalid_grant" }, 400);
    await expect(changeServiceKeys("google", { GOOGLE_CLIENT_ID: ` ${ID} `, GOOGLE_CLIENT_SECRET: SECRET, GOOGLE_PICKER_API_KEY: "" })).resolves.toBe("ok");
    expect(Object.keys(mockDoc.value.serviceKeys)).toEqual(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
    expect(Object.values(mockDoc.value.serviceKeys).every(isSealed)).toBe(true);
    expect(serviceEnv()).toMatchObject({ GOOGLE_CLIENT_ID: ID, GOOGLE_CLIENT_SECRET: SECRET });

    const view = await listServiceKeys();
    expect(JSON.stringify(view)).not.toContain(SECRET);
    expect(view.services.google.on).toBe(true);
    expect(view.services.google.fields.slice(0, 2)).toEqual([
      { name: "GOOGLE_CLIENT_ID", secret: false, saved: true, value: ID },
      { name: "GOOGLE_CLIENT_SECRET", secret: true, saved: true },
    ]);
  });

  test("회사가 거절한 키는 저장하지 않고, 쓰던 키가 그대로 남는다", async () => {
    process.env.PIXABAY_API_KEY = "from-env";
    answer("[ERROR 400] Invalid or missing API key", 400);
    await expect(changeServiceKeys("pixabay", { PIXABAY_API_KEY: "wrong-key-123" })).rejects.toMatchObject({ code: "KEY_REFUSED", status: 400 });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(serviceEnv().PIXABAY_API_KEY).toBe("from-env");
  });

  test("답을 듣지 못했으면 저장하고 그렇게 알린다", async () => {
    global.fetch = jest.fn(async () => { throw new Error("network"); });
    await expect(changeServiceKeys("pixabay", { PIXABAY_API_KEY: "good-key-123" })).resolves.toBe("unknown");
    expect(serviceEnv().PIXABAY_API_KEY).toBe("good-key-123");
  });

  test.each([
    ["없는 서비스", "aws", { PIXABAY_API_KEY: "good-key-123" }, "KEY_SERVICE_UNKNOWN"],
    ["객체에 딸린 이름", "constructor", {}, "KEY_SERVICE_UNKNOWN"],
    ["다른 환경 변수", "pixabay", { DB_URL: "mongodb://x" }, "KEY_FIELD_INVALID"],
    ["글이 아닌 값", "pixabay", { PIXABAY_API_KEY: { $ne: "" } }, "KEY_FIELD_INVALID"],
    ["빈칸이 든 값", "pixabay", { PIXABAY_API_KEY: "good key 123" }, "KEY_FIELD_INVALID"],
    ["빈 값", "pixabay", { PIXABAY_API_KEY: "  " }, "KEY_REQUIRED"],
    ["짝이 없는 클라이언트", "google", { GOOGLE_CLIENT_ID: ID }, "KEY_REQUIRED"],
  ])("%s은 받지 않는다", async (_, service, values, code) => {
    global.fetch = jest.fn();
    await expect(changeServiceKeys(service, values)).rejects.toMatchObject({ code });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  test("새 값을 담는 칸은 요청 기록에서 가려진다", () => {
    expect(JSON.stringify(sanitizeLogBody({ secret: { GOOGLE_CLIENT_SECRET: SECRET, PIXABAY_API_KEY: "good-key-123" } }))).toBe('{"secret":"[REDACTED]"}');
  });
});

describe("되는지 묻기", () => {
  const env = { GOOGLE_CLIENT_ID: ID, GOOGLE_CLIENT_SECRET: SECRET, PIXABAY_API_KEY: "k" };
  test.each([["invalid_grant", "ok"], ["invalid_client", "bad"], ["server_error", "unknown"]])("구글이 %s라고 하면 %s", async (error, state) => {
    expect(await checkGoogle(env, answer({ error }, 400))).toBe(state);
  });
  test.each([[200, "ok"], [400, "bad"], [429, "unknown"], [500, "unknown"]])("Pixabay가 %s이면 %s", async (status, state) => {
    expect(await checkPixabay(env, answer({}, status))).toBe(state);
  });
  test("키가 없으면 묻지 않는다. 묻다가 실패하면 모름이다", async () => {
    const ask = jest.fn();
    expect([await checkGoogle({}, ask), await checkPixabay({}, ask)]).toEqual(["off", "off"]);
    expect(ask).not.toHaveBeenCalled();
    expect(await stateOf("x", async () => { throw new Error("no"); })).toBe("unknown");
  });
});

describe("바꿀 날", () => {
  test("그날부터 바꿀 때, 한 달 안이면 곧", () => {
    expect(["2026-12-30", "2026-12-31", "2027-01-30", "2027-01-31"].map((day) => dueOf(day, "2026-12-31"))).toEqual(["due", "due", "soon", null]);
    expect(dueOf(null, "2026-12-31")).toBeNull();
    expect(["2026-12-31", "2027-01-07", "2027-01-30", "2027-01-31"].map((day) => stageOf(day, "2026-12-31"))).toEqual([0, 7, 30, null]);
  });

  test("키를 바꾸면 다가온 날만 한 해 뒤로 민다", async () => {
    expect(nextChangeOn("2027-01-10", "2026-12-31")).toBe("2027-12-31");
    expect(nextChangeOn("2027-06-01", "2026-12-31")).toBe("2027-06-01");
    await changeServiceKeyDay("pixabay", "2020-01-01");
    answer({});
    await changeServiceKeys("pixabay", { PIXABAY_API_KEY: "good-key-123" });
    expect((await listServiceKeys()).services.pixabay).toMatchObject({ due: null, on: true });
  });

  test("날짜를 고치고 지운다. 틀린 날짜는 받지 않는다", async () => {
    await changeServiceKeyDay("ai", "2027-03-01");
    expect((await listServiceKeys()).services.ai.changeOn).toBe("2027-03-01");
    await changeServiceKeyDay("ai", null);
    expect((await listServiceKeys()).services.ai.changeOn).toBeNull();
    await expect(changeServiceKeyDay("ai", "2027-02-30")).rejects.toMatchObject({ code: "KEY_DATE_INVALID" });
    await expect(changeServiceKeyDay("aws", "2027-03-01")).rejects.toMatchObject({ code: "KEY_SERVICE_UNKNOWN" });
  });

  test("단계마다 한 번만, 차례를 얻은 서버만 소유자에게 알린다", async () => {
    mockDoc.value = { serviceKeyDates: { google: { changeOn: "2027-01-07" }, pixabay: { changeOn: "2027-12-01" } } };
    const noon = new Date("2026-12-31T03:00:00Z");
    await notifyDueKeys(noon);
    expect(mockUpdate.mock.calls[0][0]).toMatchObject({ "serviceKeyDates.google.noticed": { $ne: "2027-01-07:7" } });
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend.mock.calls[0][0]).toMatchObject({ academyId: "root", toUserList: [{ userId: "owner" }], title: "Google 키를 바꿀 때입니다", description: "바꿀 날: 2027-01-07" });
    mockUpdate.mockResolvedValue({ modifiedCount: 0 });
    await notifyDueKeys(noon);
    expect(mockSend).toHaveBeenCalledTimes(1);
  });
});
