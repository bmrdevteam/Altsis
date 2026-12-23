import i18n, { NAMESPACES, resources } from "./index";
import { DEFAULT_LOCALE, isSupportedLocale, resolveLocale, resolveScreenLocale } from "./locale";

describe("resolveLocale: 누구에게 어떤 언어로 보일지", () => {
  test("스위치가 꺼진 학원은 저장된 값과 상관없이 한국어", () => {
    expect(resolveLocale({ userLocale: "en", i18nEnabled: false, defaultLocale: "en" })).toBe("ko");
    expect(resolveLocale({ userLocale: "en" })).toBe("ko");
    expect(resolveLocale()).toBe(DEFAULT_LOCALE);
  });

  test("스위치가 켜지면 사용자 설정 → 학원 기본값 → 한국어 순", () => {
    expect(resolveLocale({ userLocale: "ko", i18nEnabled: true, defaultLocale: "en" })).toBe("ko");
    expect(resolveLocale({ i18nEnabled: true, defaultLocale: "en" })).toBe("en");
    expect(resolveLocale({ userLocale: "fr", i18nEnabled: true, defaultLocale: "en" })).toBe("en");
    expect(resolveLocale({ i18nEnabled: true })).toBe("ko");
  });

  test("지원 언어만 받는다", () => {
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("EN")).toBe(false);
    expect(isSupportedLocale(null)).toBe(false);
  });
});

describe("resolveScreenLocale: 로그인 전에는 고른 학원의 기본 언어", () => {
  const english = { i18nEnabled: true, defaultLocale: "en" };

  test("학원을 고르기 전에는 한국어", () => {
    expect(resolveScreenLocale()).toBe("ko");
    expect(resolveScreenLocale({ user: null, guestAcademy: null })).toBe("ko");
  });

  test("고른 학원의 스위치가 켜져 있으면 그 학원의 기본 언어", () => {
    expect(resolveScreenLocale({ guestAcademy: english })).toBe("en");
    expect(resolveScreenLocale({ guestAcademy: { i18nEnabled: true, defaultLocale: "ko" } })).toBe("ko");
    expect(resolveScreenLocale({ guestAcademy: { i18nEnabled: true, defaultLocale: "fr" } })).toBe("ko");
  });

  test("스위치가 꺼진 학원은 기본 언어가 영어여도 한국어", () => {
    expect(resolveScreenLocale({ guestAcademy: { i18nEnabled: false, defaultLocale: "en" } })).toBe("ko");
    expect(resolveScreenLocale({ guestAcademy: { defaultLocale: "en" } })).toBe("ko");
  });

  test("로그인하면 사용자 언어가 먼저이고, 로그인 전 학원은 보지 않는다", () => {
    expect(resolveScreenLocale({ user: { locale: "ko" }, academy: english, guestAcademy: english })).toBe("ko");
    expect(resolveScreenLocale({ user: {}, academy: english })).toBe("en");
    expect(resolveScreenLocale({ user: { locale: "en" }, academy: { i18nEnabled: false }, guestAcademy: english })).toBe("ko");
    expect(resolveScreenLocale({ user: { locale: "en" }, guestAcademy: english })).toBe("ko");
  });
});

describe("사전", () => {
  afterEach(async () => {
    await i18n.changeLanguage(DEFAULT_LOCALE);
  });

  test("처음 언어는 한국어이고 기존 문구가 그대로 나온다", () => {
    expect(i18n.language).toBe("ko");
    expect(i18n.t("settings:section.user")).toBe("사용자 정보");
    expect(i18n.t("settings:title")).toBe("설정");
  });

  test("영어로 바꾸면 영어 문구가 나온다", async () => {
    await i18n.changeLanguage("en");
    expect(i18n.t("settings:section.user")).toBe("Profile");
  });

  test("영어 사전에 없는 키는 키 이름이 아니라 한국어 문구로 나온다", async () => {
    i18n.addResource("ko", "common", "__onlyKorean", "한국어만 있는 문구");
    await i18n.changeLanguage("en");
    expect(i18n.t("common:__onlyKorean")).toBe("한국어만 있는 문구");
  });

  test("영역 목록과 사전이 맞는다", () => {
    for (const locale of ["ko", "en"] as const) {
      expect(Object.keys(resources[locale]).sort()).toEqual([...NAMESPACES].sort());
    }
  });
});
