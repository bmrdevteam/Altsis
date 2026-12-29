import httpMocks from "node-mocks-http";

jest.mock("../../src/models/index.js", () => ({
  Academy: { findOne: jest.fn() },
  User: jest.fn(),
}));
jest.mock("../../src/log/logger.js", () => ({ logger: { error: jest.fn() } }));

import { Academy, User } from "../../src/models/index.js";
import { updateAcademyLanguage, updateMyLocale } from "../../src/controllers/language.js";
import { DEFAULT_LOCALE, isSupportedLocale, resolveLocale } from "../../src/utils/locale.js";

describe("resolveLocale: 누구에게 어떤 언어로 보일지", () => {
  test("스위치가 꺼진 학원은 저장된 값과 상관없이 한국어", () => {
    expect(resolveLocale({ user: { locale: "en" }, academy: { i18nEnabled: false, defaultLocale: "en" } })).toBe("ko");
    expect(resolveLocale({ user: { locale: "en" }, academy: null })).toBe("ko");
    expect(resolveLocale()).toBe(DEFAULT_LOCALE);
  });

  test("스위치가 켜지면 사용자 설정 → 학원 기본값 → 한국어 순", () => {
    const academy = { i18nEnabled: true, defaultLocale: "en" };
    expect(resolveLocale({ user: { locale: "ko" }, academy })).toBe("ko");
    expect(resolveLocale({ user: {}, academy })).toBe("en");
    expect(resolveLocale({ user: { locale: "fr" }, academy })).toBe("en");
    expect(resolveLocale({ user: {}, academy: { i18nEnabled: true } })).toBe("ko");
  });

  test("지원 언어만 받는다", () => {
    expect(isSupportedLocale("ko")).toBe(true);
    expect(isSupportedLocale("en")).toBe(true);
    expect(isSupportedLocale("EN")).toBe(false);
    expect(isSupportedLocale(undefined)).toBe(false);
    expect(isSupportedLocale({ $ne: null })).toBe(false);
  });
});

describe("updateMyLocale: 내 화면 언어 바꾸기", () => {
  const request = (locale) =>
    httpMocks.createRequest({
      method: "PUT",
      body: { locale },
      user: { _id: "u1", academyId: "acad" },
    });

  test("지원하지 않는 언어는 400", async () => {
    const res = httpMocks.createResponse();
    await updateMyLocale(request("fr"), res);
    expect(res.statusCode).toBe(400);
    expect(res._getData()).toEqual({ message: "LOCALE_INVALID" });
    expect(Academy.findOne).not.toHaveBeenCalled();
  });

  test("스위치가 꺼진 학원은 403이고 저장하지 않는다", async () => {
    Academy.findOne.mockResolvedValue({ i18nEnabled: false });
    const res = httpMocks.createResponse();
    await updateMyLocale(request("en"), res);
    expect(res.statusCode).toBe(403);
    expect(User).not.toHaveBeenCalled();
  });

  test("스위치가 켜진 학원은 내 계정에만 저장한다", async () => {
    Academy.findOne.mockResolvedValue({ i18nEnabled: true });
    const updateOne = jest.fn().mockResolvedValue({});
    User.mockReturnValue({ updateOne });
    const res = httpMocks.createResponse();
    await updateMyLocale(request("en"), res);
    expect(res.statusCode).toBe(200);
    expect(res._getData()).toEqual({ locale: "en" });
    expect(User).toHaveBeenCalledWith("acad");
    expect(updateOne).toHaveBeenCalledWith({ _id: "u1" }, { $set: { locale: "en" } });
  });
});

describe("updateAcademyLanguage: 학원 스위치와 기본 언어", () => {
  const request = (body) =>
    httpMocks.createRequest({ method: "PUT", params: { academyId: "acad" }, body });

  test("형식이 틀리면 400이고 학원을 읽지 않는다", async () => {
    for (const body of [{ i18nEnabled: "yes" }, { defaultLocale: "jp" }]) {
      const res = httpMocks.createResponse();
      await updateAcademyLanguage(request(body), res);
      expect(res.statusCode).toBe(400);
    }
    expect(Academy.findOne).not.toHaveBeenCalled();
  });

  test("없는 학원은 404", async () => {
    Academy.findOne.mockResolvedValue(null);
    const res = httpMocks.createResponse();
    await updateAcademyLanguage(request({ i18nEnabled: true }), res);
    expect(res.statusCode).toBe(404);
  });

  test("보낸 항목만 바꾼다", async () => {
    const academy = { i18nEnabled: false, defaultLocale: "ko", save: jest.fn().mockResolvedValue() };
    Academy.findOne.mockResolvedValue(academy);
    const res = httpMocks.createResponse();
    await updateAcademyLanguage(request({ i18nEnabled: true }), res);
    expect(res.statusCode).toBe(200);
    expect(academy.i18nEnabled).toBe(true);
    expect(academy.defaultLocale).toBe("ko");
    expect(academy.save).toHaveBeenCalledTimes(1);
  });
});
