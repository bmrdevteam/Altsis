import i18n from "i18n";
import { alertErrorText, messageFromError, messageFromResponse, messageFromResponseOrError } from "./_message";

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

describe("messageFromResponse — 서버 응답을 알림창 글로", () => {
  const res = (status: number, data: Record<string, unknown>) => ({ response: { status, data } });
  const SERVER = "서버 오류가 발생했습니다.";
  const TOO_LARGE = { message: "파일 크기는 10MB를 초과할 수 없습니다.", code: "FILE_TOO_LARGE", params: { mb: 10 } };
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  describe("한국어 화면 — 서버가 보낸 글 그대로", () => {
    beforeEach(async () => {
      await i18n.changeLanguage("ko");
    });
    test("문장은 글자 그대로(code·params가 있어도)", () => {
      expect(messageFromResponse(res(500, { message: SERVER }))).toBe(SERVER);
      expect(messageFromResponse(res(500, { message: SERVER, code: "SERVER_ERROR" }))).toBe(SERVER);
      expect(messageFromResponse(res(400, TOO_LARGE))).toBe("파일 크기는 10MB를 초과할 수 없습니다.");
      expect(messageFromResponse(res(400, { message: "학기가 필요합니다." }), "기본 글")).toBe("학기가 필요합니다.");
    });
    test("코드도 전과 같이 그대로 보인다(이 자리들은 사전을 거치지 않았다)", () => {
      expect(messageFromResponse(res(404, { message: "SEASON_NOT_FOUND" }))).toBe("SEASON_NOT_FOUND");
    });
    test("글이 없으면 기본 글, 그것도 없으면 「알 수 없는 에러」", () => {
      expect(messageFromResponse(res(400, {}), "기본 글")).toBe("기본 글");
      expect(messageFromResponse(new Error("x"))).toBe("알 수 없는 에러가 발생했습니다.");
    });
    test("도우미 꼴: 응답 글 → err.message → 기본 글", () => {
      expect(messageFromResponseOrError(res(400, { message: "이미 있는 이름입니다." }), "기본 글")).toBe("이미 있는 이름입니다.");
      expect(messageFromResponseOrError(new Error("Network Error"), "기본 글")).toBe("Network Error");
      expect(messageFromResponseOrError({}, "기본 글")).toBe("기본 글");
    });
  });

  describe("영어 화면 — 한국어 문장을 보이지 않는다", () => {
    beforeEach(async () => {
      await i18n.changeLanguage("en");
    });
    const noHangul = (text: string) => expect(text).not.toMatch(/[ㄱ-ㆎ가-힣]/);

    test("코드: 사전(err) → 덧사전(errMore) → 접미사 일반 문구", () => {
      expect(messageFromResponse(res(404, { message: "USER_NOT_FOUND" }))).toBe(i18n.t("common:err.USER_NOT_FOUND"));
      expect(messageFromResponse(res(403, { message: "BOARD_NOT_ENABLED" }))).toBe("Boards are not turned on for this academy.");
      expect(messageFromResponse(res(404, { message: "WIDGET_NOT_FOUND" }))).toBe("The item could not be found.");
      expect(messageFromResponse(res(400, { message: "WIDGET_REQUIRED" }))).toBe("A required value is missing.");
      expect(messageFromResponse(res(400, { message: "WIDGET_INVALID" }))).toBe("A value is not valid.");
      expect(messageFromResponse(res(409, { message: "WIDGET_IN_USE" }))).toBe("That value is already in use.");
      expect(messageFromResponse(res(400, { message: "SOMETHING_ODD" }))).toBe("An unknown error occurred.");
      expect(messageFromResponse(res(400, { message: "SOMETHING_ODD" }), "Could not save.")).toBe("Could not save.");
    });
    test("문장 + code 있음: 사전(srv)의 글, 값도 끼운다", () => {
      expect(messageFromResponse(res(400, TOO_LARGE))).toBe("Files cannot be larger than 10 MB.");
    });
    test("문장 + code 없음(또는 사전에 없는 code): 영어 일반 문구만", () => {
      expect(messageFromResponse(res(400, { message: "학기가 필요합니다." }))).toBe("The request could not be completed.");
      expect(messageFromResponse(res(400, { message: "학기가 필요합니다.", code: "NOT_IN_DICTIONARY" }))).toBe(
        "The request could not be completed."
      );
      expect(messageFromResponse(res(400, { message: "학기가 필요합니다." }), "Could not save.")).toBe("Could not save.");
    });
    test("500대이거나 「서버 오류」 문장이면 서버 오류 일반 문구", () => {
      const text = "A server error occurred. Please try again shortly.";
      expect(messageFromResponse(res(500, { message: SERVER }))).toBe(text);
      expect(messageFromResponse(res(500, { message: SERVER, code: "SERVER_ERROR" }))).toBe(text);
      expect(messageFromResponse(res(400, { message: SERVER }))).toBe(text);
      expect(messageFromResponse(res(502, { message: "저장소에 닿지 못했습니다." }), "Could not save.")).toBe(text);
    });
    test("한글이 없는 문장은 그대로", () => {
      expect(messageFromResponse(res(400, { message: "Invalid redirect URI" }))).toBe("Invalid redirect URI");
    });
    test("도우미 꼴: err.message가 한국어면 기본 글", () => {
      expect(messageFromResponseOrError(new Error("Network Error"), "Could not save.")).toBe("Network Error");
      expect(messageFromResponseOrError(new Error("저장하지 못했습니다."), "Could not save.")).toBe("Could not save.");
      expect(messageFromResponseOrError(res(400, { message: "이미 있는 이름입니다." }), "Could not save.")).toBe("Could not save.");
    });
    test("ALERT_ERROR의 글: 아는 코드는 사전, 모르는 코드는 일반 문구 + 코드, 문장은 영어만", () => {
      expect(alertErrorText(res(404, { message: "USER_NOT_FOUND" }))).toBe(i18n.t("common:err.USER_NOT_FOUND"));
      expect(alertErrorText(res(503, { message: "WEB_PUSH_NOT_CONFIGURED" }))).toBe("Push notifications are not set up.");
      expect(alertErrorText(res(404, { message: "WIDGET_NOT_FOUND" }))).toBe(
        "The item could not be found.\n\nstatus: 404\nmessage: WIDGET_NOT_FOUND"
      );
      expect(alertErrorText(res(400, { message: "SOMETHING_ODD" }))).toBe(
        "An unknown error occurred.\n\nstatus: 400\nmessage: SOMETHING_ODD"
      );
      expect(alertErrorText(res(400, TOO_LARGE))).toBe("Files cannot be larger than 10 MB.");
      for (const data of [{ message: SERVER }, { message: "학기가 필요합니다." }, { message: "학기가 필요합니다.", code: "X_Y" }]) {
        noHangul(alertErrorText(res(400, data)));
        noHangul(alertErrorText(res(500, data)));
      }
      expect(alertErrorText(res(400, { message: "학기가 필요합니다." }))).toBe("The request could not be completed.");
      expect(alertErrorText(res(500, { message: SERVER }))).toBe("A server error occurred. Please try again shortly.");
    });
  });
});
