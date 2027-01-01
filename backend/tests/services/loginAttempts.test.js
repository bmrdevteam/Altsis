/** 비밀번호를 잇달아 틀리면 잠시 막되, 남의 아이디로 일부러 틀려도 쓰던 기기의 주인은 들어온다. */
import httpMocks from "node-mocks-http";
import { loginDevice } from "../../src/middleware/loginDevice.js";
import { createLocalLogin } from "../../src/services/localLogin.js";
import { createLoginAttempts, MAX_FAILURES, WINDOW_SECONDS } from "../../src/services/loginAttempts.js";

const memoryStore = () => {
  let now = 0;
  const counts = new Map();
  const marks = new Map();
  return {
    pass: (seconds) => { now += seconds; },
    count: async (key, field, ttl) => {
      if (!counts.has(key) || counts.get(key).until <= now) counts.set(key, { until: now + ttl, fields: new Map() });
      const { fields } = counts.get(key);
      fields.set(field, (fields.get(field) || 0) + 1);
      return fields.get(field);
    },
    forget: async (key, field) => void (field ? counts.get(key)?.fields.delete(field) : counts.delete(key)),
    isMarked: async (key) => (marks.get(key) || 0) > now,
    mark: async (key, ttl) => void marks.set(key, now + ttl),
  };
};

const setup = (store = memoryStore(), onError) => {
  const attempts = createLoginAttempts({ store, onError });
  const verify = jest.fn(async (plain) => plain === "right");
  const login = createLocalLogin({
    findAcademy: async () => ({ isActivated: true }),
    hasAcademyDb: () => true,
    findUserWithPassword: async (_academyId, userId) => (userId === "none" ? null : { userId, password: "hash" }),
    attempts,
    verify,
  });
  const outcome = (password, device, userId = "tea") =>
    login({ academyId: "acad", userId, password }, { device }).then(() => "ok", (err) => err.message);
  return { store, attempts, verify, outcome, wrong: async (times, device, userId) => { for (let i = 0; i < times; i += 1) await outcome("wrong", device, userId); } };
};

test("한도까지 틀리면 맞는 비밀번호도 보지 않고 막고, 시간이 지나면 풀린다", async () => {
  const { store, verify, outcome, wrong } = setup();
  await wrong(MAX_FAILURES, "a");
  verify.mockClear();
  expect(await outcome("right", "b")).toBe("LOGIN_RATE_LIMITED");
  expect(verify).not.toHaveBeenCalled();
  store.pass(WINDOW_SECONDS);
  expect(await outcome("right", "b")).toBe("ok");
});

test("몇 번 틀리다 맞히면 처음부터 다시 센다", async () => {
  const { outcome, wrong } = setup();
  for (let round = 0; round < 3; round += 1) {
    await wrong(MAX_FAILURES - 1, "a");
    expect(await outcome("right", "a")).toBe("ok");
  }
});

test("쓰던 기기는 남이 틀린 수에 막히지 않고, 제 몫은 따로 센다", async () => {
  const { outcome, wrong } = setup();
  expect(await outcome("right", "mine")).toBe("ok");
  await wrong(MAX_FAILURES * 3, "other");
  expect(await outcome("right", "other")).toBe("LOGIN_RATE_LIMITED");
  expect(await outcome("right", "mine")).toBe("ok");
  await wrong(MAX_FAILURES, "mine");
  expect(await outcome("right", "mine")).toBe("LOGIN_RATE_LIMITED");
});

test("다른 계정에서 로그인한 기기는 이 계정의 쓰던 기기가 아니고, 다른 계정은 함께 막히지 않는다", async () => {
  const { outcome, wrong } = setup();
  expect(await outcome("right", "other", "stu")).toBe("ok");
  await wrong(MAX_FAILURES, "other");
  expect(await outcome("right", "other")).toBe("LOGIN_RATE_LIMITED");
  expect(await outcome("right", "other", "stu")).toBe("ok");
});

test("없는 아이디도 똑같이 막혀, 막힌 것으로 아이디가 있는지 알 수 없다", async () => {
  const { outcome, wrong } = setup();
  await wrong(MAX_FAILURES, "a", "none");
  expect(await outcome("wrong", "a", "none")).toBe("LOGIN_RATE_LIMITED");
});

test("한꺼번에 보내도 한도만큼만 비밀번호를 본다", async () => {
  const { outcome, verify } = setup();
  await Promise.all(Array.from({ length: 50 }, () => outcome("wrong", "a")));
  expect(verify).toHaveBeenCalledTimes(MAX_FAILURES);
});

test("비밀번호를 새로 정하면 바로 로그인한다", async () => {
  const { attempts, outcome, wrong } = setup();
  await wrong(MAX_FAILURES, "a");
  await attempts.clear({ academyId: "acad", userId: "tea" });
  expect(await outcome("right", "a")).toBe("ok");
});

test("저장소가 멈추면 알리고 로그인은 이어 간다", async () => {
  const broken = async () => { throw new Error("redis"); };
  const onError = jest.fn();
  const { outcome } = setup({ count: broken, forget: broken, isMarked: broken, mark: broken }, onError);
  expect([await outcome("right", "a"), await outcome("wrong", "a")]).toEqual(["ok", "PASSWORD_INCORRECT"]);
  expect(onError).toHaveBeenCalled();
});

describe("기기 표시", () => {
  const visit = (cookies) => {
    const req = httpMocks.createRequest({ cookies });
    const res = httpMocks.createResponse();
    loginDevice(req, res, () => {});
    return { device: req.loginDevice, cookie: res.cookies["altsis-device"] };
  };
  test("없거나 모양이 틀리면 새로 만들고, 있으면 그대로 쓴다", () => {
    const first = visit({});
    expect(first.device).toMatch(/^[0-9a-f]{32}$/);
    expect(first.cookie.options).toMatchObject({ httpOnly: true, sameSite: "strict" });
    expect(visit({ "altsis-device": first.device }).device).toBe(first.device);
    for (const bad of ["x", ["a"], { $ne: "" }]) expect(visit({ "altsis-device": bad }).device).toMatch(/^[0-9a-f]{32}$/);
  });
});
