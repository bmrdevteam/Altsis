import { forgetConsent, pendingConsentPath, pendingDraftPath, rememberConsent, rememberDraft } from "./pendingConsent";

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

describe("밖의 AI 앱이 만든 초안 열기", () => {
  it("로그인 뒤 그 대화를 한 번 열고, 10분이 지나면 잊는다", () => {
    rememberDraft("conv1", 1000);
    expect(pendingDraftPath(2000)).toBe("/alter/open/conv1");
    expect(pendingDraftPath(3000)).toBe("");
    rememberDraft("conv2", 0);
    expect(pendingDraftPath(11 * 60 * 1000)).toBe("");
  });
});
