/**
 * MCP OAuth 연결의 저장 흐름(메모리 Mongo): 코드는 한 번만, PKCE·주소·앱이 맞아야 교환,
 * 리프레시는 쓸 때마다 바뀌고 옛 토큰을 다시 쓰면 끊긴다, 연결된 앱 보기·끊기, MCP 인증.
 */
import crypto from "crypto";
import mongoose from "mongoose";
import { AlterOAuthGrant, User } from "../../src/models/index.js";
import { registerClient, readClient } from "../../src/services/alterOAuthClients.js";
import { OAUTH_LIMITS, hashSecret } from "../../src/services/alterOAuthCore.js";
import {
  authenticateOAuthAccess,
  disconnectAllOAuthApps,
  disconnectOAuthApp,
  exchangeAuthorizationCode,
  issueAuthorizationCode,
  listOAuthApps,
  refreshAccessToken,
  revokeByToken,
} from "../../src/services/alterOAuthGrants.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const seasonId = new mongoose.Types.ObjectId();
const resolveAccess = async () => ({ season: { _id: seasonId } });
const MCP = "http://localhost:3030/api/ai/mcp";
const verifier = "v".repeat(50);
const challenge = crypto.createHash("sha256").update(verifier).digest("base64url");
let teacher;
let other;
let client;

beforeAll(async () => {
  process.env.URL = "http://localhost:3030";
  process.env.session_key = process.env.session_key || "test-session-key";
  await startEvalMongo();
  teacher = await User(academyId).create({ userId: "oauthtch1", userName: "연결교사", auth: "member", academyId });
  other = await User(academyId).create({ userId: "oauthtch2", userName: "다른교사", auth: "member", academyId });
  const reg = registerClient({
    client_name: "Claude",
    redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
    token_endpoint_auth_method: "none",
  });
  client = readClient(reg.client_id);
});
afterAll(stopEvalMongo);
beforeEach(() => AlterOAuthGrant(academyId).deleteMany({}));

const request = (extra = {}) => ({
  clientKey: crypto.createHash("sha256").update(client.clientId).digest("hex"),
  clientName: "Claude",
  loopbackOnly: false,
  redirectUri: "https://claude.ai/api/mcp/auth_callback",
  codeChallenge: challenge,
  state: "s",
  scope: "altsis.read offline_access",
  resource: MCP,
  ...extra,
});
const issue = (user = teacher, extra = {}, now = new Date()) =>
  issueAuthorizationCode({ academyId, user, seasonId: String(seasonId), request: request(extra), now, deps: { resolveAccess } });
const exchange = (code, extra = {}) =>
  exchangeAuthorizationCode({
    code,
    client,
    redirectUri: "https://claude.ai/api/mcp/auth_callback",
    codeVerifier: verifier,
    resource: MCP,
    ...extra,
  });
const connect = async (user = teacher) => exchange((await issue(user)).code);

describe("authorization code", () => {
  test("exchanges once for access and refresh tokens; only hashes are stored", async () => {
    const { code } = await issue();
    const tokens = await exchange(code);
    expect(tokens).toMatchObject({ token_type: "Bearer", scope: "altsis.read offline_access" });
    expect(tokens.access_token.startsWith("altsis_oat_eval.")).toBe(true);
    expect(tokens.refresh_token.startsWith("altsis_ort_eval.")).toBe(true);
    expect(tokens.expires_in).toBeLessThanOrEqual(OAUTH_LIMITS.accessSec);
    const stored = JSON.stringify(await AlterOAuthGrant(academyId).findOne({}).lean());
    for (const raw of [code, tokens.access_token, tokens.refresh_token]) expect(stored).not.toContain(raw);
    expect(stored).toContain(hashSecret(tokens.access_token));
  });

  test("a second use fails and cuts the connection", async () => {
    const { code } = await issue();
    const tokens = await exchange(code);
    await expect(exchange(code)).rejects.toMatchObject({ oauthError: "invalid_grant" });
    expect(await authenticateOAuthAccess(tokens.access_token)).toBeNull();
  });

  test.each([
    [{ codeVerifier: "w".repeat(50) }],
    [{ redirectUri: "https://claude.ai/other" }],
    [{ resource: "http://localhost:3030/api/other" }],
  ])("a wrong verifier, redirect or resource is refused: %j", async (change) => {
    const { code } = await issue();
    await expect(exchange(code, change)).rejects.toMatchObject({ oauthError: "invalid_grant" });
    await expect(exchange(code)).rejects.toMatchObject({ oauthError: "invalid_grant" });
  });

  test("another app cannot use the code", async () => {
    const reg = registerClient({ redirect_uris: ["https://claude.ai/api/mcp/auth_callback"], token_endpoint_auth_method: "none" });
    const { code } = await issue();
    await expect(exchange(code, { client: readClient(reg.client_id) })).rejects.toMatchObject({ oauthError: "invalid_grant" });
  });

  test("an expired code is refused", async () => {
    const { code } = await issue(teacher, {}, new Date(Date.now() - 10 * 60 * 1000));
    await expect(exchange(code)).rejects.toMatchObject({ oauthError: "invalid_grant" });
  });
});

describe("refresh token", () => {
  test("rotates; the old token works briefly, then replaying it cuts the connection", async () => {
    const first = await connect();
    const t0 = new Date();
    const second = await refreshAccessToken({ refreshToken: first.refresh_token, client, resource: MCP, now: t0 });
    expect(second.refresh_token).not.toBe(first.refresh_token);
    // 1분 안에 옛 토큰이 다시 오면(앱이 응답을 놓친 경우) 거절만 하고 연결은 둔다.
    await expect(refreshAccessToken({ refreshToken: first.refresh_token, client, now: t0 })).rejects.toMatchObject({
      oauthError: "invalid_grant",
    });
    expect(await authenticateOAuthAccess(second.access_token)).toBeTruthy();
    // 1분이 지나 다시 오면 훔친 토큰으로 보고 끊는다.
    const later = new Date(t0.getTime() + 2 * 60 * 1000);
    await expect(refreshAccessToken({ refreshToken: first.refresh_token, client, now: later })).rejects.toBeTruthy();
    expect(await authenticateOAuthAccess(second.access_token)).toBeNull();
    await expect(refreshAccessToken({ refreshToken: second.refresh_token, client })).rejects.toBeTruthy();
  });

  test("the old access token stops working after a refresh", async () => {
    const first = await connect();
    await refreshAccessToken({ refreshToken: first.refresh_token, client });
    expect(await authenticateOAuthAccess(first.access_token)).toBeNull();
  });
});

describe("MCP authentication", () => {
  test("finds the owner and season of the connection", async () => {
    const tokens = await connect();
    const auth = await authenticateOAuthAccess(tokens.access_token);
    expect(auth).toMatchObject({ academyId, seasonId: String(seasonId), via: "oauth" });
    expect(String(auth.user._id)).toBe(String(teacher._id));
  });

  test("a deactivated owner's connection neither works nor gets new tokens until the account is active again", async () => {
    const tokens = await connect();
    const { code } = await issue(teacher, { clientName: "다른 앱" });
    const setActive = (isActive) => User(academyId).updateOne({ _id: teacher._id }, { $set: { isActive } });
    await setActive(false);
    try {
      expect(await authenticateOAuthAccess(tokens.access_token)).toBeNull();
      await expect(refreshAccessToken({ refreshToken: tokens.refresh_token, client })).rejects.toMatchObject({ oauthError: "invalid_grant" });
      await expect(exchange(code)).rejects.toMatchObject({ oauthError: "invalid_grant" });
    } finally {
      await setActive(true);
    }
    expect(await authenticateOAuthAccess(tokens.access_token)).toBeTruthy();
    expect(await refreshAccessToken({ refreshToken: tokens.refresh_token, client })).toBeTruthy();
  });

  test("a token for another MCP address is not accepted", async () => {
    const tokens = await connect();
    expect(await authenticateOAuthAccess(tokens.access_token, { env: { URL: "https://elsewhere.example" } })).toBeNull();
  });

  test("an expired access token is not accepted", async () => {
    const tokens = await connect();
    const later = new Date(Date.now() + (OAUTH_LIMITS.accessSec + 60) * 1000);
    expect(await authenticateOAuthAccess(tokens.access_token, { now: later })).toBeNull();
  });
});

describe("connected apps", () => {
  test("lists my apps without secrets and disconnects them", async () => {
    const tokens = await connect();
    await issue(); // 같은 앱을 다시 연결하기 시작하면 앞 연결은 바뀐다.
    const apps = await listOAuthApps({ academyId, user: teacher });
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({ name: "Claude", host: "claude.ai", active: false });
    expect(JSON.stringify(apps)).not.toMatch(/Hash|altsis_o/);
    expect(await authenticateOAuthAccess(tokens.access_token)).toBeNull();

    const fresh = await connect();
    const [row] = (await listOAuthApps({ academyId, user: teacher })).filter((app) => app.active);
    await expect(disconnectOAuthApp({ academyId, user: other, id: row._id })).rejects.toMatchObject({ status: 404 });
    expect((await disconnectOAuthApp({ academyId, user: teacher, id: row._id })).active).toBe(false);
    expect(await authenticateOAuthAccess(fresh.access_token)).toBeNull();
    await expect(refreshAccessToken({ refreshToken: fresh.refresh_token, client })).rejects.toBeTruthy();
  });

  test("an app can revoke its own token, not another app's", async () => {
    const tokens = await connect();
    const reg = registerClient({ redirect_uris: ["https://x.example/cb"], token_endpoint_auth_method: "none" });
    expect(await revokeByToken({ token: tokens.refresh_token, client: readClient(reg.client_id) })).toBe(false);
    expect(await authenticateOAuthAccess(tokens.access_token)).toBeTruthy();
    expect(await revokeByToken({ token: tokens.refresh_token, client })).toBe(true);
    expect(await authenticateOAuthAccess(tokens.access_token)).toBeNull();
  });

  test("changing the password ends every connection and unused code of that person, not of others", async () => {
    const mine = await connect();
    const pending = await issue(teacher, { clientName: "코드만 받은 앱" });
    const theirs = await exchange((await issue(other, { clientName: "다른 사람" })).code);
    await disconnectAllOAuthApps({ academyId, user: teacher });
    expect(await authenticateOAuthAccess(mine.access_token)).toBeNull();
    await expect(exchange(pending.code)).rejects.toBeTruthy();
    expect(await authenticateOAuthAccess(theirs.access_token)).toBeTruthy();
  });

  test("at most the per-user limit of live connections", async () => {
    for (let i = 0; i < OAUTH_LIMITS.perUser; i += 1) {
      await exchange((await issue(teacher, { clientName: `앱${i}` })).code);
    }
    await expect(issue(teacher, { clientName: "하나 더" })).rejects.toMatchObject({ status: 409 });
    await expect(issue(other, { clientName: "다른 사람" })).resolves.toBeTruthy();
  });
});
