import {
  MAX_ALTER_MESSAGE_CHARS,
  describeSendFailure,
  messageLengthError,
  messageLengthNote,
  statusFailureText,
  isGatewayRestart,
} from "./sendFailure";

describe("describeSendFailure", () => {
  it("names a timeout with its seconds", () => {
    expect(describeSendFailure({ name: "AbortError" }, { timedOut: true, timeoutMs: 30_000 })).toContain("30초");
  });

  it("turns browser network errors into a Korean network message", () => {
    for (const message of ["Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed"]) {
      expect(describeSendFailure({ name: "TypeError", message })).toContain("네트워크");
    }
  });

  it("keeps a Korean server message and maps a stable code", () => {
    expect(describeSendFailure({ message: "질문을 입력해 주세요." })).toBe("질문을 입력해 주세요.");
    expect(describeSendFailure({ message: "LOGIN_REQUIRED" })).toContain("로그인");
  });
});

describe("statusFailureText", () => {
  it("separates 401 from 403", () => {
    expect(statusFailureText(401)).toContain("로그인");
    expect(statusFailureText(403)).toBe("권한이 없습니다.");
    expect(statusFailureText(500)).toContain("서버 오류");
  });
});

describe("message length", () => {
  it("shows nothing for short text", () => {
    expect(messageLengthNote(100)).toBeNull();
    expect(messageLengthError("짧은 질문")).toBe("");
  });

  it("counts near the limit and flags going over", () => {
    expect(messageLengthNote(6500)).toEqual({ text: "6,500 / 8,000자", over: false });
    expect(messageLengthNote(MAX_ALTER_MESSAGE_CHARS + 1)?.over).toBe(true);
    expect(messageLengthError("가".repeat(MAX_ALTER_MESSAGE_CHARS + 1))).toContain("8,001자");
  });
});

describe("isGatewayRestart (#722)", () => {
  it("본문 없는 502·503·504만 다시 보낸다", () => {
    expect(isGatewayRestart(502, "text/html")).toBe(true);
    expect(isGatewayRestart(504, null)).toBe(true);
    expect(isGatewayRestart(502, "application/json; charset=utf-8")).toBe(false);
    expect(isGatewayRestart(500, "text/html")).toBe(false);
  });
});
