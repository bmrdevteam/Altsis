import i18n from "i18n";
import { keyTestErrorText, modelListErrorText } from "./keyTestText";

const AUTH = "API 키가 유효하지 않거나 권한이 없습니다.";

describe("키 테스트 진단 글", () => {
  afterEach(async () => {
    await i18n.changeLanguage("ko");
  });

  test("한국어 화면은 서버 글 그대로", () => {
    expect(keyTestErrorText(AUTH, "auth")).toBe(AUTH);
    expect(keyTestErrorText(`${AUTH}\nAPI key not valid.`, "auth")).toBe(`${AUTH}\nAPI key not valid.`);
    expect(keyTestErrorText(undefined, "auth")).toBeUndefined();
    expect(modelListErrorText("API 키가 유효하지 않습니다.", "AI_KEY_INVALID")).toBe("API 키가 유효하지 않습니다.");
  });

  test("ko 사전의 종류 글은 서버 글과 같은 글자다", () => {
    expect(i18n.t("owner:ai.test.kind.auth")).toBe(AUTH);
    expect(i18n.t("owner:ai.test.kind.rateLimit")).toBe("API 키는 유효하지만 요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.");
  });

  test("영어 화면은 종류의 글, 제공자 원문은 덧붙인다", async () => {
    await i18n.changeLanguage("en");
    expect(keyTestErrorText(AUTH, "auth")).toBe("The API key is not valid or lacks permission.");
    expect(keyTestErrorText(`${AUTH}\nAPI key not valid.`, "auth")).toBe("The API key is not valid or lacks permission.\nAPI key not valid.");
    expect(keyTestErrorText("API 키는 유효하지만 요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.", "rateLimit")).toBe(
      "The API key is valid, but the request limit was exceeded. Please try again shortly."
    );
    expect(keyTestErrorText("알 수 없는 글", undefined)).toBe("The AI provider returned an error. Please try again shortly.");
    expect(keyTestErrorText("Quota exceeded", "unknown")).toBe("Quota exceeded");
    expect(modelListErrorText("API 키가 유효하지 않습니다.", "AI_KEY_INVALID")).toBe("The API key is not valid.");
  });
});
