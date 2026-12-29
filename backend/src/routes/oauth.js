import express from "express";
import { isLoggedIn } from "../middleware/auth.js";
import * as oauth from "./alterOAuthHandlers.js";

const router = express.Router();

//=================================
//   외부 AI 앱 연결(MCP OAuth 2.1)
//=================================
// 발급자(issuer)는 {URL}/api/oauth. 화면 주소 아래 /.well-known은 app.js가 따로 단다.

// 메타데이터. 발급자 경로 뒤에 붙인 모양(OIDC 방식)도 받는다.
router.get("/protected-resource", oauth.protectedResource);
router.get("/.well-known/oauth-authorization-server", oauth.serverMetadata);
router.get("/.well-known/openid-configuration", oauth.serverMetadata);

// 앱이 부르는 곳(세션 없이)
router.post("/register", oauth.register);
router.get("/authorize", oauth.authorize);
router.post("/token", oauth.token);
router.post("/revoke", oauth.revoke);

// Altsis 동의 화면이 부르는 곳(로그인한 사람)
router.get("/consent", isLoggedIn, oauth.consentInfo);
router.post("/consent", isLoggedIn, oauth.consentDecision);

/** 화면 주소 아래 /.well-known. 인프라가 이 경로를 백엔드로 보낼 때 쓴다(app.js가 단다). */
const wellKnownRouter = express.Router();
wellKnownRouter.get(
  ["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/api/ai/mcp"],
  oauth.protectedResource
);
wellKnownRouter.get(
  ["/.well-known/oauth-authorization-server/api/oauth", "/.well-known/openid-configuration/api/oauth"],
  oauth.serverMetadata
);

export { router, wellKnownRouter };
