import bcrypt from "bcrypt";
import {
  MAX_CREDENTIAL_LENGTH,
  isCredentialString,
  verifyPassword,
} from "../../src/utils/password.js";

describe("verifyPassword: 실패는 언제나 false", () => {
  let hash;
  beforeAll(async () => {
    hash = await bcrypt.hash("Correct!pw1", 4);
  });

  test("맞는 비밀번호만 true", async () => {
    expect(await verifyPassword("Correct!pw1", hash)).toBe(true);
    expect(await verifyPassword("Wrong!pw1", hash)).toBe(false);
  });

  test.each([
    ["undefined", undefined],
    ["null", null],
    ["빈 문자열", ""],
    ["숫자", 12345],
    ["불리언", true],
    ["배열", ["Correct!pw1"]],
    ["객체", { $ne: null }],
    ["너무 긴 문자열", "a".repeat(MAX_CREDENTIAL_LENGTH + 1)],
  ])("입력이 %s면 false", async (_label, input) => {
    expect(await verifyPassword(input, hash)).toBe(false);
  });

  test.each([
    ["undefined", undefined],
    ["null", null],
    ["빈 문자열", ""],
    ["해시가 아닌 값", 123],
  ])("저장된 해시가 %s면 false (구글 전용 계정 등)", async (_label, stored) => {
    expect(await verifyPassword("Correct!pw1", stored)).toBe(false);
  });

  test("비교 함수가 예외를 던지면 false", async () => {
    const compare = jest.fn().mockRejectedValue(new Error("data and hash arguments required"));
    expect(await verifyPassword("Correct!pw1", hash, compare)).toBe(false);
  });

  test("비교 결과가 정확히 true가 아니면 false (예: 오류 객체)", async () => {
    const compare = jest.fn().mockResolvedValue(new Error("boom"));
    expect(await verifyPassword("Correct!pw1", hash, compare)).toBe(false);
  });
});

describe("isCredentialString", () => {
  test("비어 있지 않은 문자열만 통과", () => {
    expect(isCredentialString("abc")).toBe(true);
    expect(isCredentialString("")).toBe(false);
    expect(isCredentialString(null)).toBe(false);
    expect(isCredentialString({ $gt: "" })).toBe(false);
    expect(isCredentialString(["a"])).toBe(false);
  });
});
