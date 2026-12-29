import { describe, expect, it } from "@jest/globals";
import { connectionKey, openConnectionSecret, sealConnectionSecret } from "../../src/utils/connectionBox.js";
import { isSealed, openSecret, secretKey } from "../../src/utils/secretBox.js";

const session = { session_key: " session-secret " };
const both = { ...session, ENCKEY_S: Buffer.alloc(32, 7).toString("base64") };

describe("외부 연결 토큰 감싸기", () => {
  it("ENCKEY_S가 없어도 session_key에서 뗀 키로 감싸고 푼다", () => {
    const sealed = sealConnectionSecret("refresh-1", session);
    expect(isSealed(sealed)).toBe(true);
    expect(openConnectionSecret(sealed, session)).toBe("refresh-1");
    expect(openConnectionSecret(sealed, { session_key: "session-secret" })).toBe("refresh-1");
    expect(openConnectionSecret(sealed, { session_key: "other" })).toBe("");
  });

  it("ENCKEY_S가 있으면 그 키로 감싸고, 나중에 더해도 앞서 감싼 값이 풀린다", () => {
    expect(openSecret(sealConnectionSecret("refresh-2", both), secretKey(both))).toBe("refresh-2");
    expect(openConnectionSecret(sealConnectionSecret("refresh-3", session), both)).toBe("refresh-3");
  });

  it("연결 키는 학원 비밀값 키로 쓰이지 않는다(ENCKEY_S가 없으면 학원 값은 전과 같다)", () => {
    expect(connectionKey(session)).toHaveLength(32);
    expect(secretKey(session)).toBeNull();
  });

  it("키가 하나도 없으면 평문으로 두지 않고 멈춘다", () => {
    expect(connectionKey({})).toBeNull();
    expect(() => sealConnectionSecret("refresh-4", {})).toThrow();
    expect(openConnectionSecret("plain", {})).toBe("plain");
  });
});
