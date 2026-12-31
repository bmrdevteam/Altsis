/**
 * 구글 연결의 서버 설정(캘린더와 드라이브가 같이 쓴다).
 * GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET은 소유자의 「키 관리」가 먼저이고, 비어 있으면 서버 설정을 쓴다.
 */
import { serviceEnv } from "./serviceKeys/store.js";

/** 서버 설정. 하나라도 없으면 null. */
export const googleOAuthConfig = (env = serviceEnv()) => {
  const clientId = String(env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || "").trim();
  const redirectUri = String(env.GOOGLE_CALENDAR_REDIRECT_URI || "").trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
};
