/**
 * 개인 접근 토큰: 원문은 한 번만, DB에는 해시만. 끈·만료된 토큰과 지운 계정은 인증되지 않고,
 * 사람마다 5개까지, 남의 토큰은 끌 수 없다. 메모리 Mongo로 실제 저장 경로를 본다.
 */
import mongoose from "mongoose";
import { AlterAccessToken, User } from "../../src/models/index.js";
import {
  ACCESS_TOKEN_LIMITS,
  authenticateAccessToken,
  createAccessToken,
  listAccessTokens,
  parseAccessToken,
  revokeAccessToken,
  revokeAllAccessTokens,
} from "../../src/services/alterAccessTokens.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const seasonId = new mongoose.Types.ObjectId();
const resolveAccess = async () => ({ season: { _id: seasonId } });
let teacher;
let other;

beforeAll(async () => {
  await startEvalMongo();
  teacher = await User(academyId).create({ userId: "tok1", userName: "토큰교사", auth: "member", academyId });
  other = await User(academyId).create({ userId: "tok2", userName: "다른교사", auth: "member", academyId });
});
afterAll(stopEvalMongo);
beforeEach(() => AlterAccessToken(academyId).deleteMany({}));

const make = (user = teacher, extra = {}) =>
  createAccessToken({ academyId, user, seasonId: String(seasonId), name: "데스크톱", deps: { resolveAccess }, ...extra });

describe("access tokens", () => {
  test("the raw token is shown once and only its hash is stored", async () => {
    const { token, item } = await make();
    expect(parseAccessToken(token)).toEqual({ academyId, token });
    expect(item).toMatchObject({ name: "데스크톱", hint: token.slice(-4), active: true, season: String(seasonId) });
    const stored = await AlterAccessToken(academyId).findOne({}).lean();
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(stored.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    const listed = await listAccessTokens({ academyId, user: teacher });
    expect(JSON.stringify(listed)).not.toMatch(/tokenHash|altsis_mcp_/);
  });

  test("changing the password ends every token of that person, not of others", async () => {
    const mine = [await make(), await make()];
    const theirs = await make(other);
    await revokeAllAccessTokens({ academyId, user: teacher });
    for (const { token } of mine) expect(await authenticateAccessToken(token)).toBeNull();
    expect(await authenticateAccessToken(theirs.token)).toBeTruthy();
  });

  test("a valid token finds its owner and season; revoked, expired, wrong or deleted do not", async () => {
    const { token, item } = await make();
    const auth = await authenticateAccessToken(token);
    expect(auth).toMatchObject({ academyId, seasonId: String(seasonId), tokenId: item._id });
    expect(String(auth.user._id)).toBe(String(teacher._id));
    expect(auth.user.academyId).toBe(academyId);
    expect((await AlterAccessToken(academyId).findById(item._id).lean()).lastUsedAt).toBeTruthy();

    // 마지막 글자를 다른 글자로 바꾼다(원래 0이면 같은 토큰이 되어 테스트가 가끔 틀렸다).
    expect(await authenticateAccessToken(`${token.slice(0, -1)}${token.endsWith("0") ? "1" : "0"}`)).toBeNull();
    expect(await authenticateAccessToken("altsis_mcp_nosuch.".padEnd(83, "a"))).toBeNull();
    expect(await authenticateAccessToken("Bearer x")).toBeNull();
    for (const name of ["constructor", "toString", "root"]) {
      expect(await authenticateAccessToken(`altsis_mcp_${name}.${"a".repeat(64)}`)).toBeNull();
    }
    expect(await authenticateAccessToken(`altsis_mcp_${academyId}.${"g".repeat(64)}`)).toBeNull();

    const later = new Date(Date.now() + (ACCESS_TOKEN_LIMITS.days + 1) * 24 * 60 * 60 * 1000);
    expect(await authenticateAccessToken(token, { now: later })).toBeNull();

    await revokeAccessToken({ academyId, user: teacher, id: item._id });
    expect(await authenticateAccessToken(token)).toBeNull();

    const gone = await User(academyId).create({ userId: "tok3", userName: "떠난교사", auth: "member", academyId });
    const { token: goneToken } = await make(gone);
    await User(academyId).deleteOne({ _id: gone._id });
    expect(await authenticateAccessToken(goneToken)).toBeNull();
  });

  test("a deactivated owner's token stops, and works again once the account is active", async () => {
    const { token } = await make();
    await User(academyId).updateOne({ _id: teacher._id }, { $set: { isActive: false } });
    expect(await authenticateAccessToken(token)).toBeNull();
    await User(academyId).updateOne({ _id: teacher._id }, { $set: { isActive: true } });
    expect(await authenticateAccessToken(token)).toBeTruthy();
  });

  test("revoking twice keeps the first revoke time", async () => {
    const { item } = await make();
    const first = new Date("2026-12-01T00:00:00.000Z");
    const once = await revokeAccessToken({ academyId, user: teacher, id: item._id, now: first });
    expect(new Date(once.revokedAt).toISOString()).toBe(first.toISOString());
    const again = await revokeAccessToken({
      academyId,
      user: teacher,
      id: item._id,
      now: new Date("2026-12-02T00:00:00.000Z"),
    });
    expect(new Date(again.revokedAt).toISOString()).toBe(first.toISOString());
    expect(again.active).toBe(false);
  });

  test("five live tokens per person, and nobody revokes another person's token", async () => {
    for (let i = 0; i < ACCESS_TOKEN_LIMITS.perUser; i += 1) await make();
    await expect(make()).rejects.toMatchObject({ status: 409 });
    const { item } = await make(other);
    await expect(revokeAccessToken({ academyId, user: teacher, id: item._id })).rejects.toMatchObject({ status: 404 });
    await expect(revokeAccessToken({ academyId, user: teacher, id: "bad" })).rejects.toMatchObject({ status: 404 });
    expect((await listAccessTokens({ academyId, user: other }))[0].active).toBe(true);
  });

  test("creating a token goes through the MCP access check", async () => {
    const denied = async () => {
      throw Object.assign(new Error("off"), { status: 403, code: "AI_NOT_ENABLED" });
    };
    await expect(make(teacher, { deps: { resolveAccess: denied } })).rejects.toMatchObject({ status: 403 });
    expect(await AlterAccessToken(academyId).countDocuments({})).toBe(0);
  });
});
