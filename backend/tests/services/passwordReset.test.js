/**
 * 이메일 비밀번호 재설정(#2363): 아이디가 있는지 드러내지 않고, 링크는 한 번만·30분만 쓴다.
 */
import {
  RESET_COOLDOWN_SECONDS,
  RESET_LINK_INVALID,
  RESET_TTL_SECONDS,
  buildResetEmail,
  confirmPasswordReset,
  cooldownKey,
  newResetToken,
  requestPasswordReset,
  resetKey,
  resetLink,
} from "../../src/services/passwordReset.js";

const TOKEN = "a".repeat(64);
const GOOD_PASSWORD = "newpass!234";

const memoryStore = () => {
  const data = new Map();
  return {
    data,
    putIfAbsent: async (key, value, ttl) => {
      if (data.has(key)) return false;
      data.set(key, { value, ttl });
      return true;
    },
    put: async (key, value, ttl) => {
      data.set(key, { value, ttl });
    },
    take: async (key) => {
      const hit = data.get(key);
      data.delete(key);
      return hit ? hit.value : null;
    },
  };
};

const request = (over = {}) => {
  const sent = [];
  const store = over.store ?? memoryStore();
  const args = {
    academyId: "acad",
    userId: "ys.kim",
    origin: "https://altsis.example/",
    findUser: async () => ({ _id: "u1", userName: "김영수", email: "ys@example.com" }),
    findMailer: async () => ({ academyName: "별무리", send: async (mail) => sent.push(mail) }),
    store,
    makeToken: () => TOKEN,
    ...over,
  };
  return requestPasswordReset(args).then((result) => ({ result, sent, store }));
};

describe("재설정 메일 요청", () => {
  test("메일을 보내고, 저장소에는 토큰 해시 키로 사용자와 만료 시간을 둔다", async () => {
    const { result, sent, store } = await request();
    expect(result).toEqual({ sent: true });
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe("ys@example.com");
    expect(sent[0].text).toContain(`https://altsis.example/acad/reset-password?token=${TOKEN}`);
    expect(store.data.get(resetKey("acad", TOKEN))).toEqual({ value: "u1", ttl: RESET_TTL_SECONDS });
    expect([...store.data.keys()].join(" ")).not.toContain(TOKEN);
    expect(store.data.get(cooldownKey("acad", "u1")).ttl).toBe(RESET_COOLDOWN_SECONDS);
  });

  test.each([
    ["없는 아이디", { findUser: async () => null }, "NO_USER"],
    ["비활성 계정", { findUser: async () => ({ _id: "u1", email: "a@b.c", isActive: false }) }, "INACTIVE"],
    ["이메일 없는 계정", { findUser: async () => ({ _id: "u1" }) }, "NO_EMAIL"],
    ["메일 서버 없음", { findMailer: async () => null }, "NO_MAILER"],
    ["화면 주소 없음", { origin: null }, "NO_ORIGIN"],
    ["문자열이 아닌 아이디", { userId: { $ne: null } }, "BAD_INPUT"],
  ])("%s: 보내지 않고 토큰도 만들지 않는다", async (_name, over, reason) => {
    const { result, sent, store } = await request(over);
    expect(result).toEqual({ sent: false, reason });
    expect(sent).toHaveLength(0);
    expect([...store.data.keys()].some((key) => key.startsWith("pwreset/"))).toBe(false);
  });

  test("같은 계정에 잇따라 요청하면 두 번째는 보내지 않는다", async () => {
    const store = memoryStore();
    await request({ store });
    const { result, sent } = await request({ store });
    expect(result).toEqual({ sent: false, reason: "COOLDOWN" });
    expect(sent).toHaveLength(0);
  });

  test("토큰은 64자리 16진수이고 매번 다르다", () => {
    const a = newResetToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(newResetToken()).not.toBe(a);
  });

  test("링크와 메일 본문: 주소 끝 빗금을 정리하고, 이름의 꺾쇠는 그대로 읽히지 않게 한다", () => {
    expect(resetLink("https://a.b/", "ac ad", TOKEN)).toBe(`https://a.b/ac%20ad/reset-password?token=${TOKEN}`);
    const mail = buildResetEmail({ academyName: "별무리", userName: "<b>x</b>", link: "https://a.b/x" });
    expect(mail.subject).toBe("[별무리] 비밀번호 다시 정하기");
    expect(mail.html).not.toContain("<b>x</b>");
    expect(mail.html).toContain("&lt;b&gt;");
  });
});

describe("새 비밀번호 정하기", () => {
  const user = () => {
    const record = { _id: "u1", authVersion: 2, saved: 0 };
    record.save = async () => {
      record.saved += 1;
    };
    return record;
  };
  const confirm = (over = {}) => {
    const store = over.store ?? memoryStore();
    if (!over.store) store.data.set(resetKey("acad", TOKEN), { value: "u1", ttl: RESET_TTL_SECONDS });
    const record = over.user ?? user();
    const ended = [];
    return confirmPasswordReset({
      academyId: "acad",
      token: TOKEN,
      password: GOOD_PASSWORD,
      store,
      findUserWithPassword: async () => record,
      endConnections: async (one) => ended.push(one._id),
      ...over.args,
    }).then((result) => ({ result, record, store, ended }));
  };

  test("비밀번호를 바꾸고 인증 버전을 올리며 토큰을 없앤다", async () => {
    const { result, record, store, ended } = await confirm();
    expect(result).toEqual({ ok: true });
    expect(ended).toEqual(["u1"]);
    expect(record.password).toBe(GOOD_PASSWORD);
    expect(record.authVersion).toBe(3);
    expect(record.saved).toBe(1);
    expect(store.data.has(resetKey("acad", TOKEN))).toBe(false);
  });

  test("같은 링크는 두 번 쓰지 못한다", async () => {
    const first = await confirm();
    const second = await confirm({ store: first.store });
    expect(second.result).toEqual({ ok: false, status: 400, message: RESET_LINK_INVALID });
    expect(second.record.saved).toBe(0);
    expect(second.ended).toEqual([]);
  });

  test("다른 아카데미의 토큰으로는 바꾸지 못한다", async () => {
    const { result } = await confirm({ args: { academyId: "other" } });
    expect(result.message).toBe(RESET_LINK_INVALID);
  });

  test.each([[undefined], [""], ["zz"], [{ $ne: null }], ["A".repeat(64)]])("모양이 틀린 토큰 %p", async (token) => {
    const { result, record } = await confirm({ args: { token } });
    expect(result.message).toBe(RESET_LINK_INVALID);
    expect(record.saved).toBe(0);
  });

  test("비밀번호 형식이 틀리면 토큰을 쓰지 않는다(고쳐서 다시 낼 수 있다)", async () => {
    const { result, store } = await confirm({ args: { password: "short" } });
    expect(result.status).toBe(400);
    expect(result.message).not.toBe(RESET_LINK_INVALID);
    expect(store.data.has(resetKey("acad", TOKEN))).toBe(true);
  });

  test("그 사이 비활성화된 계정은 바꾸지 못한다", async () => {
    const record = { ...user(), isActive: false };
    const { result } = await confirm({ user: record });
    expect(result.message).toBe(RESET_LINK_INVALID);
  });
});
