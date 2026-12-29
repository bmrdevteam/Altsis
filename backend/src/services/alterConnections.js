/** AI 앱 연결의 두 길(앱에서 로그인, 개인 접근 토큰)을 한꺼번에 다룬다. */
import { revokeAllAccessTokens } from "./alterAccessTokens.js";
import { disconnectAllOAuthApps } from "./alterOAuthGrants.js";

/** 이 사람의 AI 앱 연결을 모두 끊는다. */
export const endAiAppConnections = (academyId, user) =>
  Promise.all([revokeAllAccessTokens({ academyId, user }), disconnectAllOAuthApps({ academyId, user })]);
