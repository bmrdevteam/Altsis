/**
 * 사용자 본인의 구글 캘린더 연결과 호출.
 *
 * - 연결: 구글 동의 화면 주소를 만들고(state = "<학원>.<무작위 hex>"), 구글이 돌려보내면
 *   state를 한 번 쓰고 지운 뒤 코드를 토큰으로 바꾼다. 세션 쿠키는 sameSite strict라 구글의
 *   리다이렉트에는 실리지 않으므로, 누가 연결을 시작했는지는 state로만 안다.
 * - 토큰: ENCKEY_S로 감싸 저장한다. 키가 없으면 연결하지 않는다(사용자 토큰을 평문으로 두지 않는다).
 * - 범위: 일정 읽기·추가(calendar.events)와 계정 주소 표시(openid email)만.
 * - 학원 스위치(alterGoogleCalendarEnabled)가 꺼져 있으면 연결도 호출도 하지 않는다.
 * - 서버 설정: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_CALENDAR_REDIRECT_URI.
 */
import crypto from "crypto";
import { AlterError } from "../alter/core/errors.js";
import { conn } from "../_database/mongodb/index.js";
import { Academy, AlterConnection } from "../models/index.js";
import { openSecret, sealSecret, secretKey } from "../utils/secretBox.js";

export const GOOGLE_CALENDAR_PROVIDER = "google_calendar";
export const GOOGLE_CALENDAR_SCOPES = Object.freeze([
  "openid",
  "email",
  "https://www.googleapis.com/auth/calendar.events",
]);

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const STATE_TTL_MS = 10 * 60 * 1000;
// 만료 직전 토큰으로 부르지 않도록 1분 앞당겨 새로 받는다.
const REFRESH_SKEW_MS = 60 * 1000;
const ACADEMY_RE = /^[a-zA-Z0-9]{2,20}$/;
const STATE_SECRET_RE = /^[a-f0-9]{64}$/;

const hash = (raw) => crypto.createHash("sha256").update(raw, "utf8").digest("hex");

const fail = (code, status, message) => new AlterError(code, status, message);

/** 서버 설정. 하나라도 없으면 null. */
export const googleOAuthConfig = (env = process.env) => {
  const clientId = String(env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || "").trim();
  const redirectUri = String(env.GOOGLE_CALENDAR_REDIRECT_URI || "").trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return { clientId, clientSecret, redirectUri };
};

const requireConfig = (deps) => {
  const config = deps.config === undefined ? googleOAuthConfig() : deps.config;
  if (!config) {
    throw fail("GOOGLE_NOT_CONFIGURED", 503, "이 서버에는 구글 캘린더 연결 설정이 없습니다. 운영자에게 문의해 주세요.");
  }
  if (!(deps.key === undefined ? secretKey() : deps.key)) {
    throw fail("GOOGLE_NOT_CONFIGURED", 503, "이 서버에는 연결 정보를 암호화할 키가 없어 구글 캘린더를 연결할 수 없습니다.");
  }
  return config;
};

const loadAcademyFlag = async (academyId, deps) => {
  const academy = deps.findAcademy
    ? await deps.findAcademy(academyId)
    : await Academy.findOne({ academyId }).select("alterGoogleCalendarEnabled isActivated").lean();
  return academy?.alterGoogleCalendarEnabled === true && academy?.isActivated !== false;
};

const assertEnabled = async (academyId, deps) => {
  if (!(await loadAcademyFlag(academyId, deps))) {
    throw fail("GOOGLE_CALENDAR_DISABLED", 403, "이 학원은 구글 캘린더 연결을 켜지 않았습니다. 학원 소유자가 AI 설정에서 켤 수 있습니다.");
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

/** id_token의 email. 토큰 엔드포인트에서 TLS로 직접 받은 값이라 서명은 다시 보지 않는다(표시용). */
const emailFromIdToken = (idToken) => {
  try {
    const payload = JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString("utf8"));
    return typeof payload.email === "string" ? payload.email.slice(0, 200) : "";
  } catch {
    return "";
  }
};

const publicView = (doc) =>
  doc && doc.status === "active"
    ? {
        provider: GOOGLE_CALENDAR_PROVIDER,
        connected: true,
        accountEmail: doc.accountEmail || "",
        connectedAt: doc.connectedAt || null,
        lastUsedAt: doc.lastUsedAt || null,
      }
    : { provider: GOOGLE_CALENDAR_PROVIDER, connected: false };

/** 화면용 상태. */
export const getGoogleCalendarStatus = async ({ academyId, user }, deps = {}) => {
  const enabled = await loadAcademyFlag(academyId, deps);
  const configured = Boolean(googleOAuthConfig() && secretKey());
  const doc = await AlterConnection(academyId)
    .findOne({ user: user._id, provider: GOOGLE_CALENDAR_PROVIDER })
    .lean();
  return { enabled, configured: deps.configured ?? configured, ...publicView(doc) };
};

/** 연결 시작: 동의 화면 주소. */
export const startGoogleCalendarConnect = async ({ academyId, user, now = new Date() }, deps = {}) => {
  await assertEnabled(academyId, deps);
  const config = requireConfig(deps);
  const secret = crypto.randomBytes(32).toString("hex");
  const state = `${academyId}.${secret}`;
  await AlterConnection(academyId).updateOne(
    { user: user._id, provider: GOOGLE_CALENDAR_PROVIDER },
    {
      $set: { stateHash: hash(state), stateExpiresAt: new Date(now.getTime() + STATE_TTL_MS) },
      $setOnInsert: { status: "pending" },
    },
    { upsert: true }
  );
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: GOOGLE_CALENDAR_SCOPES.join(" "),
    access_type: "offline",
    // 다시 연결할 때도 refresh token을 받도록 동의 화면을 다시 띄운다.
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return { url: `${AUTH_URL}?${params.toString()}` };
};

/**
 * 구글이 돌려보낸 요청. 로그인 세션 없이 state로만 사람을 찾는다.
 * @returns {Promise<{ ok: boolean, reason?: string }>}
 */
export const finishGoogleCalendarConnect = async ({ state, code, error, now = new Date() }, deps = {}) => {
  const text = String(state || "");
  const dot = text.indexOf(".");
  const academyId = dot > 0 ? text.slice(0, dot) : "";
  if (!ACADEMY_RE.test(academyId) || !STATE_SECRET_RE.test(text.slice(dot + 1)) || !conn[academyId]) {
    return { ok: false, reason: "state" };
  }
  // state는 성공·실패와 상관없이 여기서 한 번 쓰고 지운다.
  const pending = await AlterConnection(academyId).findOneAndUpdate(
    { stateHash: hash(text), stateExpiresAt: { $gt: now } },
    { $set: { stateHash: "", stateExpiresAt: null } },
    { new: false }
  );
  if (!pending) return { ok: false, reason: "state" };
  if (error || !code) return { ok: false, reason: "denied" };
  if (!(await loadAcademyFlag(academyId, deps))) return { ok: false, reason: "disabled" };
  const config = requireConfig(deps);
  const exchanged = await postForm(deps, TOKEN_URL, {
    code: String(code),
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
  });
  const tokens = exchanged.data || {};
  const granted = String(tokens.scope || "").split(/\s+/).filter(Boolean);
  if (!exchanged.ok || !tokens.access_token) return { ok: false, reason: "exchange" };
  if (!granted.includes("https://www.googleapis.com/auth/calendar.events")) return { ok: false, reason: "scope" };
  const previous = await AlterConnection(academyId)
    .findById(pending._id)
    .select("+refreshToken")
    .lean();
  // 구글은 이미 동의한 계정에 refresh token을 다시 주지 않을 수 있다. 그때는 예전 것을 둔다.
  const refreshToken = tokens.refresh_token ? sealSecret(tokens.refresh_token) : previous?.refreshToken || "";
  if (!refreshToken) return { ok: false, reason: "exchange" };
  await AlterConnection(academyId).updateOne(
    { _id: pending._id },
    {
      $set: {
        status: "active",
        accountEmail: emailFromIdToken(tokens.id_token),
        scopes: granted,
        refreshToken,
        accessToken: sealSecret(tokens.access_token),
        accessTokenExpiresAt: new Date(now.getTime() + Number(tokens.expires_in || 0) * 1000),
        connectedAt: now,
      },
    }
  );
  return { ok: true };
};

/** 연결 끊기: 구글에 토큰 취소를 요청하고 저장한 것을 지운다. */
export const disconnectGoogleCalendar = async ({ academyId, user }, deps = {}) => {
  const doc = await AlterConnection(academyId)
    .findOne({ user: user._id, provider: GOOGLE_CALENDAR_PROVIDER })
    .select("+refreshToken")
    .lean();
  if (!doc) return { connected: false };
  const token = openSecret(doc.refreshToken || "");
  if (token) {
    // 취소가 실패해도 우리 쪽 토큰은 지운다. 사용자는 구글 계정 설정에서도 끊을 수 있다.
    await postForm(deps, REVOKE_URL, { token }).catch(() => null);
  }
  await AlterConnection(academyId).deleteOne({ _id: doc._id });
  return { connected: false };
};

const notConnected = () =>
  fail("GOOGLE_NOT_CONNECTED", 409, "구글 캘린더가 연결되어 있지 않습니다. 설정의 「외부 연결」에서 연결할 수 있습니다.");

/** 쓸 수 있는 access token. 만료됐으면 refresh token으로 새로 받는다. */
const accessTokenFor = async ({ academyId, user, now = new Date() }, deps) => {
  await assertEnabled(academyId, deps);
  const doc = await AlterConnection(academyId)
    .findOne({ user: user._id, provider: GOOGLE_CALENDAR_PROVIDER, status: "active" })
    .select("+refreshToken +accessToken")
    .lean();
  if (!doc) throw notConnected();
  const current = openSecret(doc.accessToken || "");
  if (current && doc.accessTokenExpiresAt && new Date(doc.accessTokenExpiresAt).getTime() - REFRESH_SKEW_MS > now.getTime()) {
    return { token: current, id: doc._id };
  }
  const refresh = openSecret(doc.refreshToken || "");
  if (!refresh) throw notConnected();
  const config = requireConfig(deps);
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
      throw fail("GOOGLE_NOT_CONNECTED", 409, "구글에서 연결 권한이 해제되었습니다. 설정의 「외부 연결」에서 다시 연결해 주세요.");
    }
    throw fail("GOOGLE_UNAVAILABLE", 502, "구글 캘린더에 지금 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  }
  await AlterConnection(academyId).updateOne(
    { _id: doc._id },
    {
      $set: {
        accessToken: sealSecret(renewed.data.access_token),
        accessTokenExpiresAt: new Date(now.getTime() + Number(renewed.data.expires_in || 0) * 1000),
      },
    }
  );
  return { token: renewed.data.access_token, id: doc._id };
};

const callCalendar = async (deps, url, init, token) => {
  const res = await fetcher(deps)(url, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 403) {
    throw fail("GOOGLE_FORBIDDEN", 403, "구글 캘린더가 요청을 거절했습니다. 설정의 「외부 연결」에서 다시 연결해 주세요.");
  }
  if (!res.ok) throw fail("GOOGLE_UNAVAILABLE", 502, "구글 캘린더에 지금 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  return data;
};

const touch = (academyId, id, now) =>
  AlterConnection(academyId).updateOne({ _id: id }, { $set: { lastUsedAt: now } }).catch(() => null);

/**
 * 기본 캘린더의 일정(반복 일정은 펼친 하나하나). 글은 사용자가 아닌 사람이 쓴 것일 수 있다.
 * @returns {Promise<{ events: object[], more: boolean }>}
 */
export const listGoogleCalendarEvents = async ({ academyId, user, timeMin, timeMax, limit = 50, now = new Date() }, deps = {}) => {
  const { token, id } = await accessTokenFor({ academyId, user, now }, deps);
  const params = new URLSearchParams({
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: String(limit + 1),
    timeZone: "Asia/Seoul",
  });
  const data = await callCalendar(deps, `${EVENTS_URL}?${params.toString()}`, { method: "GET" }, token);
  await touch(academyId, id, now);
  const items = Array.isArray(data.items) ? data.items : [];
  return { events: items.slice(0, limit), more: items.length > limit };
};

/** 기본 캘린더에 일정 하나를 넣는다. 확인 카드를 누른 뒤에만 부른다. */
export const insertGoogleCalendarEvent = async ({ academyId, user, event, now = new Date() }, deps = {}) => {
  const { token, id } = await accessTokenFor({ academyId, user, now }, deps);
  const data = await callCalendar(
    deps,
    EVENTS_URL,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) },
    token
  );
  await touch(academyId, id, now);
  return { id: String(data.id || ""), htmlLink: String(data.htmlLink || "") };
};

/** 연결되어 있는가(확인 카드를 만들기 전에 본다). */
export const isGoogleCalendarConnected = async ({ academyId, user }) => {
  const doc = await AlterConnection(academyId)
    .findOne({ user: user._id, provider: GOOGLE_CALENDAR_PROVIDER, status: "active" })
    .select("_id")
    .lean();
  return Boolean(doc);
};
