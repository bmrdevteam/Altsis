/**
 * 외부 AI 앱 연결(MCP OAuth 2.1) HTTP. 업무 로직은 services/alterOAuth*.js에 있다.
 *
 * - 메타데이터(RFC 9728·8414), 앱 등록(RFC 7591), 인가(PKCE S256), 토큰, 폐기(RFC 7009).
 * - 동의는 Altsis 화면(/oauth/consent)이 로그인한 사람의 세션으로 POST /api/oauth/consent를 부른다.
 * - 코드·토큰·비밀값은 응답에만 있고 로그에 남기지 않는다(app.js가 /api/oauth 본문을 로그에서 뺀다).
 */
import { toPublicAlterError } from "../alter/core/errors.js";
import { listMcpTools } from "../alter/mcp/server.js";
import { actorFromAlterCtx } from "../alter/policy/skillGate.js";
import { logger } from "../log/logger.js";
import { Academy } from "../models/index.js";
import { recordAlterAudit } from "../services/alterAudit.js";
import { OAuthError, authenticateClient, registerClient } from "../services/alterOAuthClients.js";
import { authorizationServerMetadata, protectedResourceMetadata } from "../services/alterOAuthCore.js";
import {
  exchangeAuthorizationCode,
  issueAuthorizationCode,
  refreshAccessToken,
  revokeByToken,
} from "../services/alterOAuthGrants.js";
import {
  checkAuthorizeRequest,
  consentRedirect,
  consentView,
  readConsentRequest,
} from "../services/alterOAuthRequests.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { takeMcpSlot } from "./alterMcpHandler.js";

/**
 * 등록·토큰은 접속 주소마다 1분에 이만큼. Claude·ChatGPT는 여러 사람의 요청을 같은 서버 주소에서 보내므로
 * MCP 요청(주소마다 300)과 같은 정도로 넉넉히 둔다.
 */
export const OAUTH_REGISTER_PER_MINUTE = 60;
export const OAUTH_TOKEN_PER_MINUTE = 300;

const noStore = (res) => res.set({ "Cache-Control": "no-store", Pragma: "no-cache" });

/** RFC 6749 5.2 모양의 오류. invalid_client는 401. */
const sendOAuthError = (res, err, fallback = "invalid_request") => {
  noStore(res);
  if (err instanceof OAuthError) {
    const status = err.oauthError === "invalid_client" ? 401 : err.status || 400;
    return res.status(status).send({ error: err.oauthError, error_description: err.message });
  }
  const pub = toPublicAlterError(err);
  if (pub.status >= 500) {
    logger.error(`oauth: ${err?.message || err}`);
    return res.status(500).send({ error: "server_error", error_description: pub.message });
  }
  return res.status(400).send({ error: fallback, error_description: pub.message });
};

const limited = (req, res, kind, limit) => {
  if (takeMcpSlot(`oauth-${kind}:${req.ip || ""}`, Date.now(), limit)) return false;
  res.status(429).set("Retry-After", "60");
  noStore(res).send({ error: "slow_down", error_description: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." });
  return true;
};

const pick = (value) => (Array.isArray(value) ? undefined : value);

/** @route GET /.well-known/oauth-protected-resource[/api/ai/mcp], /api/oauth/protected-resource */
export const protectedResource = (req, res) =>
  res.set("Cache-Control", "public, max-age=3600").status(200).send(protectedResourceMetadata());

/** @route GET /.well-known/oauth-authorization-server/api/oauth 외(openid-configuration 형태 포함) */
export const serverMetadata = (req, res) =>
  res.set("Cache-Control", "public, max-age=3600").status(200).send(authorizationServerMetadata());

/** @route POST /api/oauth/register — 동적 클라이언트 등록. 저장하지 않고 서명된 client_id를 준다. */
export const register = (req, res) => {
  if (limited(req, res, "register", OAUTH_REGISTER_PER_MINUTE)) return undefined;
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    return noStore(res).status(201).send(registerClient(body));
  } catch (err) {
    return sendOAuthError(res, err, "invalid_client_metadata");
  }
};

const errorPage = (res, message) =>
  res
    .status(400)
    .type("html")
    .send(
      `<!doctype html><meta charset="utf-8"><title>Altsis 연결 오류</title>` +
        `<p style="font-family:sans-serif;max-width:32rem;margin:4rem auto">${message
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")}</p>`
    );

/** @route GET /api/oauth/authorize — 검사한 뒤 Altsis 동의 화면이나 앱(오류)으로 보낸다. */
export const authorize = (req, res) => {
  const result = checkAuthorizeRequest(req.query || {});
  noStore(res);
  if (result.kind === "fatal") return errorPage(res, result.message);
  return res.redirect(302, result.url);
};

/** @route POST /api/oauth/token — authorization_code, refresh_token. */
export const token = async (req, res) => {
  if (limited(req, res, "token", OAUTH_TOKEN_PER_MINUTE)) return undefined;
  const body = req.body && typeof req.body === "object" ? req.body : {};
  try {
    const auth = authenticateClient({ authorization: req.headers?.authorization, body });
    if (!auth) {
      res.set("WWW-Authenticate", 'Basic realm="altsis-oauth"');
      throw new OAuthError("invalid_client", "앱 인증이 맞지 않습니다.", 401);
    }
    const grantType = pick(body.grant_type);
    let result;
    if (grantType === "authorization_code") {
      result = await exchangeAuthorizationCode({
        code: pick(body.code),
        client: auth.client,
        redirectUri: pick(body.redirect_uri),
        codeVerifier: pick(body.code_verifier),
        resource: pick(body.resource),
      });
    } else if (grantType === "refresh_token") {
      result = await refreshAccessToken({
        refreshToken: pick(body.refresh_token),
        client: auth.client,
        resource: pick(body.resource),
      });
    } else {
      throw new OAuthError("unsupported_grant_type", "authorization_code와 refresh_token만 받습니다.");
    }
    return noStore(res).status(200).send(result);
  } catch (err) {
    return sendOAuthError(res, err);
  }
};

/** @route POST /api/oauth/revoke — RFC 7009. 모르는 토큰도 200. */
export const revoke = async (req, res) => {
  if (limited(req, res, "token", OAUTH_TOKEN_PER_MINUTE)) return undefined;
  const body = req.body && typeof req.body === "object" ? req.body : {};
  try {
    const auth = authenticateClient({ authorization: req.headers?.authorization, body });
    if (!auth) throw new OAuthError("invalid_client", "앱 인증이 맞지 않습니다.", 401);
    await revokeByToken({ token: pick(body.token), client: auth.client });
    return noStore(res).status(200).send({});
  } catch (err) {
    return sendOAuthError(res, err);
  }
};

const expired = (res) =>
  res.status(400).send({
    code: "REQUEST_EXPIRED",
    message: "연결 요청이 끝났습니다(10분). 앱에서 연결을 처음부터 다시 시작해 주세요.",
  });

/** @route GET /api/oauth/consent?request=… (로그인) — 동의 화면에 보일 것. */
export const consentInfo = async (req, res) => {
  const request = readConsentRequest(pick(req.query?.request));
  if (!request) return expired(res);
  try {
    const academy = await Academy.findOne({ academyId: req.user.academyId }).select("alterMcpEnabled").lean();
    return noStore(res)
      .status(200)
      .send({
        ...consentView(request),
        mcpEnabled: academy?.alterMcpEnabled === true,
        tools: listMcpTools().map((tool) => ({ name: tool.name, label: tool.title })),
      });
  } catch (err) {
    const pub = toPublicAlterError(err);
    if (pub.status >= 500) logger.error(`oauth consent: ${err?.message}`);
    return res.status(pub.status).send({ code: pub.code, message: pub.message });
  }
};

/**
 * @route POST /api/oauth/consent (로그인) body: { request, season, approve }
 * 허용하면 코드를 만들어 앱으로 돌아갈 주소를, 거절하면 access_denied 주소를 준다.
 * 학원 스위치·역할·학기에서 막히면 오류로 답하고 앱으로 보내지 않는다(화면이 까닭을 보여 준다).
 */
export const consentDecision = async (req, res) => {
  const request = readConsentRequest(pick(req.body?.request));
  if (!request) return expired(res);
  noStore(res);
  if (req.body?.approve !== true) {
    return res.status(200).send({ redirect: consentRedirect(request, { error: "access_denied" }) });
  }
  try {
    const { code, access } = await issueAuthorizationCode({
      academyId: req.user.academyId,
      user: req.user,
      seasonId: pick(req.body?.season),
      request,
    });
    await recordAlterAudit({
      academyId: req.user.academyId,
      userId: String(req.user._id),
      role: actorFromAlterCtx({
        user: req.user,
        registration: access.registration,
        isSchoolManager: isSchoolManager(req.user, access.school?._id),
      }).role,
      skillId: "mcp:oauth-connect",
      kind: "read",
      decision: "execute",
      reasonCode: "MCP_OAUTH",
    }).catch((err) => logger.warn(`oauth audit: ${err?.message || err}`));
    return res.status(200).send({ redirect: consentRedirect(request, { code }) });
  } catch (err) {
    const pub = toPublicAlterError(err);
    if (pub.status >= 500) logger.error(`oauth consent: ${err?.message}`);
    return res.status(pub.status).send({ code: pub.code, message: pub.message });
  }
};
