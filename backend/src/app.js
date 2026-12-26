import "./env.js";
import { sanitizeLogBody } from "./utils/sanitizeLogBody.js";
import { redisClient, ready } from "./_database/index.js";

import express from "express";
/* async 핸들러의 거부를 오류 처리기로 보낸다(라우터 등록보다 먼저). */
import "./utils/asyncRouteErrors.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import session from "express-session";
import helmet from "helmet";

import passport from "passport";
import { config as passportConfig } from "./_passport/index.js";

import { routers } from "./routes/index.js";
import { requestTracker } from "./middleware/requestTracker.js";
import { servePublic as servePublicSite } from "./controllers/sites.js";
import { mcpParseError } from "./routes/alterMcpHandler.js";
import { wellKnownRouter } from "./routes/oauth.js";
import { apiErrorJson, apiNotFound } from "./middleware/apiFallback.js";
import { compressJson } from "./middleware/compressJson.js";
import { rejectOperatorQuery } from "./middleware/queryShape.js";
import { parentGuard } from "./middleware/parentGuard.js";

/* logger */
import morgan from "morgan";
import { logger } from "./log/logger.js";

import connectRedis from "connect-redis";
const RedisStore = connectRedis(session);

const app = express();

passportConfig();

/* security headers */
app.use(helmet());

/* 응답을 적는 다른 미들웨어(세션)보다 먼저 */
app.use("/api", compressJson);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());
app.use(
  cors({
    origin: process.env["URL"].trim(),
    credentials: true,
  })
);

const isProduction = process.env.NODE_ENV === "production";

if (isProduction) {
  app.set("trust proxy", 1);
}

const SESSION_TTL_SEC = 24 * 60 * 60; // 24 hours
const SESSION_MAX_AGE_MS = SESSION_TTL_SEC * 1000;

/** 웹소켓이 세션 만료를 확인할 때도 같은 저장소를 읽는다. */
const sessionStore = new RedisStore({
  client: redisClient,
  ttl: SESSION_TTL_SEC,
});

const sessionMiddleware = session({
  resave: false,
  saveUninitialized: false,
  secret: process.env["session_key"].trim(),
  cookie: {
    httpOnly: true,
    secure: false,
    sameSite: "strict",
    maxAge: SESSION_MAX_AGE_MS,
  },
  rolling: true,
  store: sessionStore,
});

app.use(sessionMiddleware);
app.use(passport.initialize());
app.use(passport.session());

const sanitizeBody = sanitizeLogBody;

// 구글 캘린더 연결 콜백과 외부 AI 앱 연결(/api/oauth)의 주소 뒤 값·본문(코드·토큰·비밀값)은 로그에 남기지 않는다.
const isOAuthUrl = (url) => String(url || "").startsWith("/api/oauth");
const redactOAuthQuery = (url) =>
  (String(url || "").includes("/connections/google/callback") || isOAuthUrl(url)) && String(url).includes("?")
    ? String(url).split("?")[0] + "?[redacted]"
    : url;
const logBody = (req) => (isOAuthUrl(req.originalUrl) ? "[omitted]" : sanitizeBody(req.body));

const combined = (tokens, req, res) => {
  return [
    `HTTP/${tokens["http-version"](req, res)}`,
    tokens["remote-addr"](req, res),
    req.user?.academyId ?? "undefined",
    req.user?._id ?? "undefined",
    tokens["method"](req, res),
    redactOAuthQuery(tokens["url"](req, res)),
    '"' + JSON.stringify(logBody(req)) + '"',
    tokens["status"](req, res),
    tokens["response-time"](req, res),
    '"' + tokens["referrer"](req, res) + '"',
    '"' + tokens["user-agent"](req, res) + '"',
  ].join(",");
};

app.use(
  morgan(combined, {
    skip: (req, res) => req.url === "/index.html",
    stream: logger.stream,
  })
);

/* request stats tracker */
app.use(requestTracker);

/* 외부 AI 앱이 찾는 OAuth 메타데이터(RFC 9728·8414의 화면 주소 아래 모양). 같은 내용이 /api/oauth 아래에도 있다. */
app.use(wellKnownRouter);

/* 주소 쿼리의 $ 키(?id[$ne]=)는 DB 조건으로 읽힐 수 있어 라우터 전에 막는다. */
app.use("/api", rejectOperatorQuery);

/* 학부모 전용 계정은 허용 목록의 API만 지난다(#2363). */
app.use("/api", parentGuard);

routers.forEach((router) => {
  app.use("/api/" + router.label, router.routes);
});

/* MCP 클라이언트는 깨진 JSON에도 JSON-RPC 오류를 기대한다. */
app.use("/api/ai/mcp", mcpParseError);

/* 나머지 /api는 HTML 대신 JSON { code, message }로 끝낸다. */
app.use("/api", apiNotFound);
app.use("/api", apiErrorJson);

/* Public academy static sites (no session required) */
app.use("/sites/:academyId", (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  let rel;
  try {
    rel = decodeURIComponent((req.path || "/").replace(/^\/+/, ""));
  } catch {
    return res.status(404).send("사이트를 찾을 수 없습니다.");
  }
  req.params[0] = rel;
  return servePublicSite(req, res);
});

app.set("port", process.env["SERVER_PORT"].trim() || 3000);

export { app, ready, sessionMiddleware, sessionStore };
