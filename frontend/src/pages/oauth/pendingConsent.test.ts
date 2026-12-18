import { forgetConsent, pendingConsentPath, rememberConsent } from "./pendingConsent";

beforeEach(() => sessionStorage.clear());

it("로그인 뒤 동의 화면으로 돌아갈 주소를 기억한다", () => {
  rememberConsent("abc.def", 1000);
  expect(pendingConsentPath(2000)).toBe("/oauth/consent?request=abc.def");
});

it("10분이 지나면 잊는다", () => {
  rememberConsent("abc.def", 0);
  expect(pendingConsentPath(11 * 60 * 1000)).toBe("");
  expect(sessionStorage.length).toBe(0);
});

it("동의 화면에 오면 지운다", () => {
  rememberConsent("abc.def");
  forgetConsent();
  expect(pendingConsentPath()).toBe("");
});
