import {
  canReplaceAcademy,
  checkPassword,
  checkTarget,
  dbHostsOf,
  parseDaySeedOptions,
} from "../../scripts/lib/dayEvalSeedGuards.js";

describe("하루평가 시드 안전 판단", () => {
  test("주소에서 호스트만 뽑는다(아이디·비밀번호·포트 제외)", () => {
    expect(
      dbHostsOf("mongodb://u:p@db1.example.com:27017,db2.example.com:27017/x"),
    ).toEqual(["db1.example.com", "db2.example.com"]);
    expect(
      dbHostsOf("mongodb+srv://u:p@Cluster0.abc.mongodb.net/?retryWrites=true"),
    ).toEqual(["cluster0.abc.mongodb.net"]);
    expect(dbHostsOf("postgres://x")).toEqual([]);
  });

  test("이 컴퓨터의 DB는 바로 된다", () => {
    expect(
      checkTarget({ dbUrl: "mongodb://127.0.0.1:27017", env: {} }),
    ).toEqual({ ok: true, local: true, host: "127.0.0.1" });
  });

  test("원격 DB는 호스트를 직접 적어야 한다", () => {
    const url = "mongodb+srv://u:p@test-cluster.abc.mongodb.net";
    const blocked = checkTarget({ dbUrl: url, env: {} });
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain(
      "DAYEVAL_SEED_DB_HOST=test-cluster.abc.mongodb.net",
    );
    expect(blocked.reason).not.toContain("u:p");
    expect(
      checkTarget({
        dbUrl: url,
        env: { DAYEVAL_SEED_DB_HOST: "other.mongodb.net" },
      }).ok,
    ).toBe(false);
    expect(
      checkTarget({
        dbUrl: url,
        env: { DAYEVAL_SEED_DB_HOST: "TEST-cluster.abc.mongodb.net" },
      }),
    ).toEqual({
      ok: true,
      local: false,
      host: "test-cluster.abc.mongodb.net",
    });
  });

  test("비밀번호는 Altsis 규칙을 따르고, 거절 문장에 값을 담지 않는다", () => {
    expect(checkPassword("").ok).toBe(false);
    const weak = checkPassword("abcdefgh");
    expect(weak.ok).toBe(false);
    expect(weak.reason).not.toContain("abcdefgh");
    expect(checkPassword("Dayeval1!").ok).toBe(true);
  });

  test("이 시드가 만든 학원만 바꾼다", () => {
    const marker = "dayeval-seed@example.com";
    expect(canReplaceAcademy(null, marker)).toEqual({
      ok: true,
      replace: false,
    });
    expect(
      canReplaceAcademy(
        { academyId: "dayeval", email: "DAYEVAL-SEED@example.com" },
        marker,
      ),
    ).toEqual({ ok: true, replace: true });
    const other = canReplaceAcademy(
      { academyId: "dayeval", email: "office@school.kr" },
      marker,
    );
    expect(other.ok).toBe(false);
  });

  test("옵션", () => {
    expect(
      parseDaySeedOptions(["--dry-run"], {
        DAYEVAL_BASE_MONDAY: " 2026-12-14 ",
        DAYEVAL_AI_FROM: "bmr",
      }),
    ).toEqual({
      dryRun: true,
      baseMonday: "2026-12-14",
      aiFrom: "bmr",
      scripted: false,
    });
  });
});
