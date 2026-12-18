/**
 * 로그인하지 않은 채 외부 AI 앱 연결 동의 화면에 오면, 요청을 잠시 기억했다가
 * 로그인 뒤 동의 화면으로 돌아간다. 요청은 서버가 서명한 10분짜리 값이라 비밀이 아니다.
 */
const KEY = "altsis.oauthConsent";
const MAX_AGE_MS = 10 * 60 * 1000;

export const rememberConsent = (request: string, now = Date.now()) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ request, at: now }));
  } catch {
    // 저장소를 못 쓰면 로그인 뒤 앱에서 다시 시작하면 된다.
  }
};

export const forgetConsent = () => {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // 무시
  }
};

/** 기억한 요청이 있으면 동의 화면 주소. 없거나 10분이 지났으면 "". */
export const pendingConsentPath = (now = Date.now()) => {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return "";
    const { request, at } = JSON.parse(raw);
    if (typeof request !== "string" || !request || now - Number(at) > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY);
      return "";
    }
    return `/oauth/consent?request=${encodeURIComponent(request)}`;
  } catch {
    return "";
  }
};
