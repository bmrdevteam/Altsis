import { ALERT_ERROR } from "./useAPIv2";

/** ALERT_ERROR(약 540곳에서 쓴다)의 한국어 화면 글은 글자 하나 달라지면 안 된다. 통로를 바꾸기 전 출력을 그대로 고정했다. */
describe("ALERT_ERROR — 한국어 화면 출력 불변", () => {
  let shown: string[];
  beforeEach(() => {
    shown = [];
    jest.spyOn(window, "alert").mockImplementation((text?: unknown) => void shown.push(String(text)));
  });
  afterEach(() => jest.restoreAllMocks());

  const fire = (status: number, data: unknown) => {
    ALERT_ERROR({ response: { status, data } });
    return shown[shown.length - 1];
  };

  test("사전에 있는 코드는 사전 글", () => {
    expect(fire(404, { message: "USER_NOT_FOUND" })).toBe("사용자를 찾을 수 없습니다.");
    expect(fire(403, { message: "ACADEMY_INACTIVATED" })).toBe("이 아카데미에 로그인 할 수 없습니다.");
  });

  test("사전에 없는 코드는 「알 수 없는 에러 + status + message」", () => {
    expect(fire(403, { message: "BOARD_NOT_ENABLED" })).toBe(
      "알 수 없는 에러가 발생했습니다.\n\nstatus: 403\nmessage: BOARD_NOT_ENABLED"
    );
    expect(fire(404, { message: "SEASON_NOT_FOUND_X" })).toBe(
      "알 수 없는 에러가 발생했습니다.\n\nstatus: 404\nmessage: SEASON_NOT_FOUND_X"
    );
  });

  test("한국어 문장은 같은 꼴로 원문을 붙인다(code·params가 덧붙어도 같다)", () => {
    const expected = "알 수 없는 에러가 발생했습니다.\n\nstatus: 500\nmessage: 서버 오류가 발생했습니다.";
    expect(fire(500, { message: "서버 오류가 발생했습니다." })).toBe(expected);
    expect(fire(500, { message: "서버 오류가 발생했습니다.", code: "SERVER_ERROR" })).toBe(expected);
    expect(fire(400, { message: "파일 크기는 10MB를 초과할 수 없습니다.", code: "FILE_TOO_LARGE", params: { mb: 10 } })).toBe(
      "알 수 없는 에러가 발생했습니다.\n\nstatus: 400\nmessage: 파일 크기는 10MB를 초과할 수 없습니다."
    );
  });

  test("message가 없으면 「알 수 없는 에러」만", () => {
    expect(fire(500, {})).toBe("알 수 없는 에러가 발생했습니다.");
    expect(fire(500, undefined)).toBe("알 수 없는 에러가 발생했습니다.");
    ALERT_ERROR({ message: "Network Error" });
    expect(shown[shown.length - 1]).toBe("알 수 없는 에러가 발생했습니다.");
  });

  test("일괄 등록 잠금은 잡은 사람 이름을 넣는다", () => {
    const withName = fire(409, { message: "ARCHIVE_BULK_LOCK_HELD", holderName: "김교사" });
    expect(withName).toBe("김교사님이 이 양식을 일괄 등록 중입니다. 끝난 뒤에 저장할 수 있습니다.");
    expect(fire(409, { message: "ARCHIVE_BULK_LOCK_HELD" })).toBe(
      "다른 사용자님이 이 양식을 일괄 등록 중입니다. 끝난 뒤에 저장할 수 있습니다."
    );
  });
});
