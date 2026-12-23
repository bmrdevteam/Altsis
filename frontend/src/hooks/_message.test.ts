import { messageFromError } from "./_message";

describe("messageFromError", () => {
  test("maps axios response codes such as ACTIVE_USER_LIMIT", () => {
    const err = {
      response: { data: { message: "ACTIVE_USER_LIMIT" } },
    };
    expect(messageFromError(err)).toBe(
      "활성 사용자 수가 ALT 한도에 도달했습니다. 졸업·퇴직한 사용자를 비활성화하거나 소유자에게 한도 상향을 요청하세요."
    );
  });

  test("maps USER_INACTIVATED for deactivated accounts", () => {
    expect(
      messageFromError({ response: { data: { message: "USER_INACTIVATED" } } })
    ).toBe("비활성화된 계정입니다. 학교 관리자에게 문의하세요.");
  });

  test("does not treat the error object itself as a message key", () => {
    expect(messageFromError({ message: "Request failed with status code 403" })).toBe(
      "알 수 없는 에러가 발생했습니다."
    );
  });

  test("falls back for missing or unknown codes", () => {
    expect(messageFromError(undefined)).toBe("알 수 없는 에러가 발생했습니다.");
    expect(
      messageFromError({ response: { data: { message: "NOT_A_REAL_CODE" } } })
    ).toBe("알 수 없는 에러가 발생했습니다.");
  });
});
