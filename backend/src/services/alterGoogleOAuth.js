/**
 * 사용자 본인 구글 연결(캘린더, 드라이브)의 공통 OAuth.
 *
 * - 연결: 구글 동의 화면 주소를 만들고(state = "<학원>.<무작위 hex>"), 구글이 돌려보내면
 *   state를 한 번 쓰고 지운 뒤 코드를 토큰으로 바꾼다. 세션 쿠키는 sameSite strict라 구글의
 *   리다이렉트에는 실리지 않으므로, 누가 연결을 시작했는지는 state와 시작한 브라우저의 쿠키 값으로 안다.
 * - 서비스마다 연결이 따로다(동의 범위, 학원 스위치, 토큰). 콜백 주소는 하나를 같이 쓰고,
 *   어느 서비스인지는 state로 찾은 연결이 안다.
 * - 토큰: 감싸 저장한다(키는 utils/connectionBox.js). 키가 없으면 연결하지 않는다(사용자 토큰을 평문으로 두지 않는다).
 * - 서버 설정: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET(소유자의 「키 관리」가 먼저), GOOGLE_CALENDAR_REDIRECT_URI.
 */
import crypto from "crypto";
import { AlterError } from "../alter/core/errors.js";
import { conn } from "../_database/mongodb/index.js";
import { Academy, AlterConnection, Registration } from "../models/index.js";
import { serviceEnv } from "./serviceKeys/store.js";
import { connectionKey, openConnectionSecret, sealConnectionSecret } from "../utils/connectionBox.js";

/** 서비스별 설정. scope는 연결에 꼭 있어야 하는 범위다. */
export const GOOGLE_PROVIDERS = Object.freeze({
  google_calendar: Object.freeze({
    label: "구글 캘린더",
    scope: "https://www.googleapis.com/auth/calendar.events",
    flag: "alterGoogleCalendarEnabled",
    disabledCode: "GOOGLE_CALENDAR_DISABLED",
  }),
  google_drive: Object.freeze({
    label: "구글 드라이브",
    // 사용자가 고른 파일(과 이 앱이 만든 파일)만. 드라이브 전체는 받지 않는다.
    scope: "https://www.googleapis.com/auth/drive.file",
    flag: "alterGoogleDriveEnabled",
    disabledCode: "GOOGLE_DRIVE_DISABLED",
  }),
});

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const STATE_TTL_MS = 10 * 60 * 1000;
// 만료 직전 토큰으로 부르지 않도록 1분 앞당겨 새로 받는다.
const REFRESH_SKEW_MS = 60 * 1000;
const ACADEMY_RE = /^[a-zA-Z0-9]{2,20}$/;
const STATE_SECRET_RE = /^[a-f0-9]{64}$/;

const hash = (raw) => crypto.createHash("sha256").update(raw, "utf8").digest("hex");

export const googleFail = (code, status, message) => new AlterError(code, status, message);

const providerOf = (provider) => {
  const spec = GOOGLE_PROVIDERS[provider];
  if (!spec) throw googleFail("GOOGLE_UNKNOWN_PROVIDER", 400, "알 수 없는 구글 연결입니다.");
  return spec;
};

/** 서버 설정. 하나라도 없으면 null. */
export const googleOAuthConfig = (env = serviceEnv()) => {
  const clientId = String(env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || "").trim();
  const redirectUri = String(env.GOOGLE_CALENDAR_REDIRECT_URI || "").trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
};

const requireConfig = (spec, deps) => {
  const config = deps.config === undefined ? googleOAuthConfig() : deps.config;
  if (!config) {
    throw googleFail("GOOGLE_NOT_CONFIGURED", 503, `이 서버에는 ${spec.label} 연결 설정이 없습니다. 운영자에게 문의해 주세요.`);
  }
  if (!(deps.key === undefined ? connectionKey() : deps.key)) {
    throw googleFail(
      "GOOGLE_NOT_CONFIGURED",
      503,
      `이 서버에는 연결 정보를 암호화할 키가 없어 ${spec.label}를 연결할 수 없습니다.`
    );
  }
  return config;
};

export const loadGoogleFlag = async (academyId, provider, deps = {}) => {
  const spec = providerOf(provider);
  const academy = deps.findAcademy
    ? await deps.findAcademy(academyId)
    : await Academy.findOne({ academyId }).select(`${spec.flag} isActivated`).lean();
  return academy?.[spec.flag] === true && academy?.isActivated !== false;
};

export const assertGoogleEnabled = async (academyId, provider, deps = {}) => {
  const spec = providerOf(provider);
  if (!(await loadGoogleFlag(academyId, provider, deps))) {
    throw googleFail(
      spec.disabledCode,
      403,
      `이 학원은 ${spec.label} 연결을 켜지 않았습니다. 학원 소유자가 AI 설정에서 켤 수 있습니다.`
    );
  }
};

const fetcher = (deps) => deps.fetch || globalThis.fetch;

const postForm = async (deps, url, body) => {
  const res = await fetcher(deps)(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

const publicView = (provider, doc) =>
  doc && doc.status === "active"
    ? {
        provider,
        connected: true,
        accountEmail: doc.accountEmail || "",
        connectedAt: doc.connectedAt || null,
        lastUsedAt: doc.lastUsedAt || null,
      }
    : { provider, connected: false };

/** 화면용 상태. extraConfigured는 서비스가 따로 더 필요한 서버 설정(드라이브 파일 고르기 창 등). */
export const getGoogleStatus = async ({ academyId, user, provider, extraConfigured = true }, deps = {}) => {
  providerOf(provider);
  const enabled = await loadGoogleFlag(academyId, provider, deps);
  const configured = Boolean(googleOAuthConfig() && connectionKey() && extraConfigured);
  const doc = await AlterConnection(academyId).findOne({ user: user._id, provider }).lean();
  return { enabled, configured: deps.configured ?? configured, ...publicView(provider, doc), doc };
};

/** 브라우저 쿠키 이름(서비스마다 따로). 콜백 경로에만 실린다(sameSite lax라 구글에서 돌아오는 이동에 실린다). */
export const GOOGLE_BROWSER_COOKIE = "alter_gcal";
export const GOOGLE_BROWSER_COOKIES = Object.freeze({
  google_calendar: GOOGLE_BROWSER_COOKIE,
  google_drive: "alter_gdrive",
});

/**
 * 학생 계정은 연결하지 않는다(도구도 학생에게 열지 않는다). 학원 관리자이거나
 * 어느 학교에서든 선생님으로 등록된 사용자만.
 */
export const assertGoogleStaff = async (academyId, user) => {
  if (["owner", "admin", "manager"].includes(user?.auth)) return;
  const teacher = await Registration(academyId).exists({ user: user?._id, role: "teacher" });
  if (!teacher) {
    throw googleFail("GOOGLE_STAFF_ONLY", 403, "구글 연결은 선생님과 학교 관리자만 쓸 수 있습니다.");
  }
};

/**
 * 토큰을 거둔다. 같은 구글 계정을 다른 서비스(캘린더·드라이브)가 아직 쓰고 있으면 거두지 않는다.
 * 같은 OAuth 클라이언트라 구글의 취소는 서비스 하나가 아니라 이 앱에 준 권한 전체를 끊을 수 있다.
 */
const revokeUnlessShared = async (deps, { academyId, userId, provider, googleSub, token }) => {
  if (!token) return null;
  if (googleSub) {
    const other = await AlterConnection(academyId).exists({
      user: userId,
      provider: { $ne: provider },
      status: "active",
      googleSub,
    });
    if (other) return null;
  }
  return revokeGoogleToken(deps, token);
};

/**
 * 연결 시작: 동의 화면 주소와, 이 브라우저에 둘 일회용 값.
 * 콜백은 state와 이 값이 함께 맞아야 받는다. 다른 사람에게 동의 주소를 보내 그 사람의 구글 계정을
 * 내 연결에 붙이는 일을 막는다.
 */
export const startGoogleConnect = async ({ academyId, user, provider, now = new Date() }, deps = {}) => {
  const spec = providerOf(provider);
  await assertGoogleEnabled(academyId, provider, deps);
  await assertGoogleStaff(academyId, user);
  const config = requireConfig(spec, deps);
  const secret = crypto.randomBytes(32).toString("hex");
  const state = `${academyId}.${secret}`;
  const browserNonce = crypto.randomBytes(32).toString("hex");
  await AlterConnection(academyId).updateOne(
    { user: user._id, provider },
    {
      $set: {
        stateHash: hash(state),
        browserHash: hash(browserNonce),
        stateExpiresAt: new Date(now.getTime() + STATE_TTL_MS),
      },
      $setOnInsert: { status: "pending" },
    },
    { upsert: true }
  );
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: ["openid", "email", spec.scope].join(" "),
    access_type: "offline",
    // 다시 연결할 때도 refresh token을 받도록 동의 화면을 다시 띄운다.
    prompt: "consent",
    // 서비스마다 연결이 따로이므로, 같은 앱에 예전에 준 다른 범위를 이 토큰에 섞지 않는다.
    include_granted_scopes: "false",
    state,
  });
  return {
    url: `${AUTH_URL}?${params.toString()}`,
    cookieName: GOOGLE_BROWSER_COOKIES[provider],
    browserNonce,
    cookieMaxAgeMs: STATE_TTL_MS,
    secureCookie: config.redirectUri.startsWith("https://"),
  };
};

export const revokeGoogleToken = (deps, token) =>
  token ? postForm(deps, REVOKE_URL, { token }).catch(() => null) : null;

/** id_token의 sub와 email. 토큰 엔드포인트에서 TLS로 직접 받은 값이라 서명은 다시 보지 않는다. */
const identityFromIdToken = (idToken) => {
  try {
    const payload = JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8"));
    return {
      sub: typeof payload.sub === "string" ? payload.sub.slice(0, 100) : "",
      email: typeof payload.email === "string" ? payload.email.slice(0, 200) : "",
    };
  } catch {
    return { sub: "", email: "" };
  }
};

/**
 * 구글이 돌려보낸 요청. 로그인 세션이 실리지 않으므로 state와 시작한 브라우저의 쿠키 값으로 사람을 찾는다.
 * @returns {Promise<{ ok: boolean, reason?: string, provider?: string }>}
 */
export const finishGoogleConnect = async ({ state, code, error, browserNonce, browserNonces, now = new Date() }, deps = {}) => {
  const text = String(state || "");
  const dot = text.indexOf(".");
  const academyId = dot > 0 ? text.slice(0, dot) : "";
  if (!ACADEMY_RE.test(academyId) || !STATE_SECRET_RE.test(text.slice(dot + 1)) || !conn[academyId]) {
    return { ok: false, reason: "state" };
  }
  // state는 성공·실패와 상관없이 여기서 한 번 쓰고 지운다.
  const pending = await AlterConnection(academyId)
    .findOneAndUpdate(
      { stateHash: hash(text), stateExpiresAt: { $gt: now } },
      { $unset: { stateHash: 1, browserHash: 1 }, $set: { stateExpiresAt: null } },
      { new: false }
    )
    .select("+browserHash +refreshToken");
  if (!pending) return { ok: false, reason: "state" };
  const provider = pending.provider;
  const spec = GOOGLE_PROVIDERS[provider];
  if (!spec) return { ok: false, reason: "state" };
  const done = (reason) => ({ ok: false, reason, provider });
  // 연결을 시작한 브라우저가 아니면(동의 주소를 남에게 보낸 경우) 받지 않는다. 코드는 바꾸지 않는다.
  const nonce = String((browserNonces ? browserNonces[provider] : browserNonce) || "");
  if (!STATE_SECRET_RE.test(nonce) || !pending.browserHash || hash(nonce) !== pending.browserHash) {
    return done("browser");
  }
  if (error || !code) return done("denied");
  if (!(await loadGoogleFlag(academyId, provider, deps))) return done("disabled");
  const config = requireConfig(spec, deps);
  const exchanged = await postForm(deps, TOKEN_URL, {
    code: String(code),
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
  });
  const tokens = exchanged.data || {};
  const granted = String(tokens.scope || "").split(/\s+/).filter(Boolean);
  if (!exchanged.ok || !tokens.access_token) return done("exchange");
  const identity = identityFromIdToken(tokens.id_token);
  const revokeOpts = { academyId, userId: pending.user, provider };
  if (!granted.includes(spec.scope)) {
    // 받은 토큰은 쓰지 않으므로 바로 거둔다(같은 계정의 다른 서비스 연결이 있으면 두고 버리기만 한다).
    await revokeUnlessShared(deps, { ...revokeOpts, googleSub: identity.sub, token: tokens.refresh_token || tokens.access_token });
    return done("scope");
  }
  const sameAccount = Boolean(identity.sub) && identity.sub === pending.googleSub;
  let refreshToken = "";
  if (tokens.refresh_token) {
    refreshToken = sealConnectionSecret(tokens.refresh_token);
    // 예전 연결의 토큰은 더 쓰지 않으므로 거둔다(같은 계정이면 구글이 이미 새 것으로 바꿨다).
    const old = openConnectionSecret(pending.refreshToken || "");
    if (old && old !== tokens.refresh_token && !sameAccount) {
      await revokeUnlessShared(deps, { ...revokeOpts, googleSub: pending.googleSub, token: old });
    }
  } else if (sameAccount) {
    // 구글은 이미 동의한 같은 계정에 refresh token을 다시 주지 않을 수 있다. 그때만 예전 것을 둔다.
    refreshToken = pending.refreshToken || "";
  }
  if (!refreshToken) {
    await revokeUnlessShared(deps, { ...revokeOpts, googleSub: identity.sub, token: tokens.access_token });
    return done("exchange");
  }
  const set = {
    status: "active",
    googleSub: identity.sub,
    accountEmail: identity.email,
    scopes: granted,
    refreshToken,
    accessToken: sealConnectionSecret(tokens.access_token),
    accessTokenExpiresAt: new Date(now.getTime() + Number(tokens.expires_in || 0) * 1000),
    connectedAt: now,
  };
  // 다른 구글 계정으로 바꿔 연결하면 예전 계정에서 고른 파일은 새 토큰으로 열 수 없으므로 비운다.
  if (!sameAccount) set.files = [];
  await AlterConnection(academyId).updateOne({ _id: pending._id }, { $set: set });
  return { ok: true, provider };
};

/** 연결 끊기: 구글에 토큰 취소를 요청하고 저장한 것을 지운다. */
export const disconnectGoogle = async ({ academyId, user, provider }, deps = {}) => {
  providerOf(provider);
  const doc = await AlterConnection(academyId)
    .findOne({ user: user._id, provider })
    .select("+refreshToken")
    .lean();
  if (!doc) return { connected: false };
  const token = openConnectionSecret(doc.refreshToken || "");
  // 취소가 실패해도 우리 쪽 토큰은 지운다. 사용자는 구글 계정 설정에서도 끊을 수 있다.
  await revokeUnlessShared(deps, { academyId, userId: user._id, provider, googleSub: doc.googleSub, token });
  await AlterConnection(academyId).deleteOne({ _id: doc._id });
  return { connected: false };
};

export const googleNotConnected = (provider) =>
  googleFail(
    "GOOGLE_NOT_CONNECTED",
    409,
    `${providerOf(provider).label}가 연결되어 있지 않습니다. 설정의 「Alter › 구글 연결」에서 연결할 수 있습니다.`
  );

/** 쓸 수 있는 access token. 만료됐으면 refresh token으로 새로 받는다. */
export const googleAccessToken = async ({ academyId, user, provider, expectedSub, now = new Date() }, deps = {}) => {
  const spec = providerOf(provider);
  await assertGoogleEnabled(academyId, provider, deps);
  const doc = await AlterConnection(academyId)
    .findOne({ user: user._id, provider, status: "active" })
    .select("+refreshToken +accessToken")
    .lean();
  if (!doc) throw googleNotConnected(provider);
  // 카드를 만든 뒤 다른 구글 계정으로 다시 연결했으면 넣지 않는다.
  if (expectedSub !== undefined && String(doc.googleSub || "") !== String(expectedSub)) {
    throw googleFail(
      "GOOGLE_ACCOUNT_CHANGED",
      409,
      "확인 카드를 만든 뒤 구글 계정 연결이 바뀌어 넣지 않았습니다. 다시 요청해 주세요."
    );
  }
  const current = openConnectionSecret(doc.accessToken || "");
  if (
    current &&
    doc.accessTokenExpiresAt &&
    new Date(doc.accessTokenExpiresAt).getTime() - REFRESH_SKEW_MS > now.getTime()
  ) {
    return { token: current, id: doc._id, doc, expiresAt: new Date(doc.accessTokenExpiresAt) };
  }
  const refresh = openConnectionSecret(doc.refreshToken || "");
  if (!refresh) throw googleNotConnected(provider);
  const config = requireConfig(spec, deps);
  const renewed = await postForm(deps, TOKEN_URL, {
    refresh_token: refresh,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: "refresh_token",
  });
  if (!renewed.ok || !renewed.data?.access_token) {
    // 사용자가 구글에서 권한을 거둔 경우. 연결을 지워 다시 연결하게 한다.
    if (renewed.data?.error === "invalid_grant") {
      await AlterConnection(academyId).deleteOne({ _id: doc._id });
      throw googleFail(
        "GOOGLE_NOT_CONNECTED",
        409,
        "구글에서 연결 권한이 해제되었습니다. 설정의 「Alter › 구글 연결」에서 다시 연결해 주세요."
      );
    }
    throw googleFail("GOOGLE_UNAVAILABLE", 502, `${spec.label}에 지금 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.`);
  }
  const expiresAt = new Date(now.getTime() + Number(renewed.data.expires_in || 0) * 1000);
  await AlterConnection(academyId).updateOne(
    { _id: doc._id },
    { $set: { accessToken: sealConnectionSecret(renewed.data.access_token), accessTokenExpiresAt: expiresAt } }
  );
  return { token: renewed.data.access_token, id: doc._id, doc, expiresAt };
};

/** 구글 API에 access token을 실어 부른다. 응답 상태는 부른 쪽이 본다. */
export const googleFetch = (deps, url, init, token) =>
  fetcher(deps)(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } });

export const touchGoogleConnection = (academyId, id, now) =>
  AlterConnection(academyId)
    .updateOne({ _id: id }, { $set: { lastUsedAt: now } })
    .catch(() => null);

/** 지금 연결된 계정(확인 카드에 적고, 누를 때 같은 계정인지 본다). 없으면 null. */
export const activeGoogleConnection = async ({ academyId, user, provider }) => {
  providerOf(provider);
  const doc = await AlterConnection(academyId)
    .findOne({ user: user._id, provider, status: "active" })
    .select("accountEmail googleSub")
    .lean();
  return doc ? { accountEmail: doc.accountEmail || "", googleSub: doc.googleSub || "" } : null;
};
