/**
 * 구글 캘린더 연결과 도구: state 한 번 쓰기, 토큰 암호화 저장, 만료 토큰 새로 받기, 권한 해제, 끊기,
 * 읽기 도구의 모양과 쓰기 도구의 카드. 구글은 fetch를 바꿔 끼워 흉내 낸다.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import mongoose from "mongoose";
import { AlterConnection, Registration, User } from "../../../models/index.js";
import {
  disconnectGoogleCalendar,
  finishGoogleCalendarConnect,
  getGoogleCalendarStatus,
  insertGoogleCalendarEvent,
  listGoogleCalendarEvents,
  startGoogleCalendarConnect,
} from "../../../services/alterGoogleCalendar.js";
import { isSealed } from "../../../utils/secretBox.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../eval/mongo.js";
import { projectGoogleEvent, planGoogleEvent } from "../lib/googleEvents.js";
import { getTool } from "../registry.js";
import { googleCallback, startGoogle } from "../../../routes/alterConnectionHandlers.js";

const config = { clientId: "cid", clientSecret: "csecret", redirectUri: "https://example.test/cb" };
const on = { config, findAcademy: async () => ({ alterGoogleCalendarEnabled: true }) };
const off = { config, findAcademy: async () => ({ alterGoogleCalendarEnabled: false }) };

const idToken = (email, sub = "sub-teacher") =>
  `x.${Buffer.from(JSON.stringify({ email, sub })).toString("base64url")}.y`;

/** 부른 순서대로 돌려줄 응답과, 받은 요청 기록. */
const fakeFetch = (replies) => {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const next = replies.shift() || { status: 500, body: {} };
    return { ok: next.status < 400, status: next.status, json: async () => next.body };
  };
  fn.calls = calls;
  return fn;
};

const SCOPE = "openid email https://www.googleapis.com/auth/calendar.events";
let user;
let other;
let savedKey;

const stateOf = (url) => new URL(url).searchParams.get("state");

const connect = async (target, extra = {}) => {
  const { url, browserNonce } = await startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user: target }, on);
  const fetch = fakeFetch([
    {
      status: 200,
      body: {
        access_token: "acc-1",
        refresh_token: "ref-1",
        expires_in: 3600,
        scope: SCOPE,
        id_token: idToken("teacher@example.test"),
        ...extra,
      },
    },
  ]);
  const out = await finishGoogleCalendarConnect({ state: stateOf(url), code: "code-1", browserNonce }, { ...on, fetch });
  return { url, browserNonce, out, fetch };
};

beforeAll(async () => {
  savedKey = process.env.ENCKEY_S;
  process.env.ENCKEY_S = Buffer.alloc(32, 7).toString("base64");
  await startEvalMongo();
  user = (await User(EVAL_ACADEMY).create({ userId: "gcTeach", userName: "구글교사", auth: "member" })).toObject();
  await Registration(EVAL_ACADEMY).collection.insertOne({ user: user._id, role: "teacher" });
  other = (await User(EVAL_ACADEMY).create({ userId: "gcOther", userName: "다른교사", auth: "manager" })).toObject();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
  if (savedKey === undefined) delete process.env.ENCKEY_S;
  else process.env.ENCKEY_S = savedKey;
});

beforeEach(async () => {
  await AlterConnection(EVAL_ACADEMY).deleteMany({});
});

describe("구글 캘린더 연결", () => {
  it("학원 스위치가 꺼져 있거나 서버 설정이 없으면 연결을 시작하지 않는다", async () => {
    await expect(startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, off)).rejects.toMatchObject({
      code: "GOOGLE_CALENDAR_DISABLED",
    });
    await expect(
      startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, { ...on, config: null })
    ).rejects.toMatchObject({ code: "GOOGLE_NOT_CONFIGURED" });
    await expect(
      startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, { ...on, key: null })
    ).rejects.toMatchObject({ code: "GOOGLE_NOT_CONFIGURED" });
  });

  it("동의 화면 주소에 필요한 범위만 묻고, state는 해시만 저장한다", async () => {
    const { url } = await startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, on);
    const params = new URL(url).searchParams;
    expect(params.get("scope")).toBe(SCOPE);
    expect(params.get("access_type")).toBe("offline");
    expect(params.get("redirect_uri")).toBe(config.redirectUri);
    const state = params.get("state");
    expect(state.startsWith(`${EVAL_ACADEMY}.`)).toBe(true);
    const doc = await AlterConnection(EVAL_ACADEMY).findOne({ user: user._id }).select("+stateHash").lean();
    expect(doc.status).toBe("pending");
    expect(doc.stateHash).toMatch(/^[a-f0-9]{64}$/);
    expect(doc.stateHash).not.toContain(state.split(".")[1]);
  });

  it("콜백은 토큰을 암호화해 저장하고 state를 다시 쓰지 못하게 한다", async () => {
    const { url, browserNonce, out, fetch } = await connect(user);
    expect(out).toMatchObject({ ok: true });
    expect(fetch.calls[0].url).toBe("https://oauth2.googleapis.com/token");
    expect(String(fetch.calls[0].init.body)).toContain("grant_type=authorization_code");
    const doc = await AlterConnection(EVAL_ACADEMY)
      .findOne({ user: user._id })
      .select("+refreshToken +accessToken")
      .lean();
    expect(doc.status).toBe("active");
    expect(doc.accountEmail).toBe("teacher@example.test");
    expect(isSealed(doc.refreshToken)).toBe(true);
    expect(isSealed(doc.accessToken)).toBe(true);
    expect(doc.refreshToken).not.toContain("ref-1");
    const again = await finishGoogleCalendarConnect(
      { state: stateOf(url), code: "code-2", browserNonce },
      { ...on, fetch: fakeFetch([]) }
    );
    expect(again).toMatchObject({ ok: false, reason: "state" });
    const status = await getGoogleCalendarStatus({ academyId: EVAL_ACADEMY, user }, on);
    expect(status).toMatchObject({ enabled: true, connected: true, accountEmail: "teacher@example.test" });
    expect(JSON.stringify(status)).not.toMatch(/acc-1|ref-1|enc:v1/);
  });

  it("모르는 state, 만료된 state, 일정 권한을 빼고 동의한 경우는 연결하지 않는다", async () => {
    expect(await finishGoogleCalendarConnect({ state: `${EVAL_ACADEMY}.${"a".repeat(64)}`, code: "c" }, on)).toEqual({
      ok: false,
      reason: "state",
    });
    expect(await finishGoogleCalendarConnect({ state: "nope", code: "c" }, on)).toMatchObject({ ok: false, reason: "state" });
    const { url, browserNonce } = await startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, on);
    const late = await finishGoogleCalendarConnect(
      { state: stateOf(url), code: "c", browserNonce, now: new Date(Date.now() + 11 * 60 * 1000) },
      { ...on, fetch: fakeFetch([]) }
    );
    expect(late).toMatchObject({ ok: false, reason: "state" });
    const { out, fetch } = await connect(user, { scope: "openid email" });
    expect(out).toMatchObject({ ok: false, reason: "scope" });
    // 쓰지 않을 토큰은 바로 거둔다.
    expect(fetch.calls[1].url).toBe("https://oauth2.googleapis.com/revoke");
    const doc = await AlterConnection(EVAL_ACADEMY).findOne({ user: user._id }).lean();
    expect(doc.status).toBe("pending");
  });

  it("연결을 시작한 브라우저가 아니면(동의 주소를 남에게 보낸 경우) 코드를 바꾸지 않고 state도 버린다", async () => {
    const { url } = await startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, on);
    const fetch = fakeFetch([]);
    const out = await finishGoogleCalendarConnect(
      { state: stateOf(url), code: "victim-code", browserNonce: "b".repeat(64) },
      { ...on, fetch }
    );
    expect(out).toMatchObject({ ok: false, reason: "browser" });
    const none = await finishGoogleCalendarConnect({ state: stateOf(url), code: "victim-code" }, { ...on, fetch });
    expect(none).toMatchObject({ ok: false, reason: "state" });
    expect(fetch.calls).toHaveLength(0);
  });

  it("사용자가 동의를 거절하면 토큰을 받지 않는다", async () => {
    const { url, browserNonce } = await startGoogleCalendarConnect({ academyId: EVAL_ACADEMY, user }, on);
    const fetch = fakeFetch([]);
    const out = await finishGoogleCalendarConnect(
      { state: stateOf(url), error: "access_denied", browserNonce },
      { ...on, fetch }
    );
    expect(out).toMatchObject({ ok: false, reason: "denied" });
    expect(fetch.calls).toHaveLength(0);
  });

  it("다시 연결할 때 refresh token이 없으면 같은 계정일 때만 예전 것을 쓰고, 다른 계정으로 바꾸면 예전 토큰을 거둔다", async () => {
    await connect(user);
    const same = await connect(user, { refresh_token: undefined, access_token: "acc-same" });
    expect(same.out).toMatchObject({ ok: true });
    const other = await connect(user, {
      refresh_token: undefined,
      access_token: "acc-other",
      id_token: idToken("other@example.test", "sub-other"),
    });
    expect(other.out).toMatchObject({ ok: false, reason: "exchange" });
    expect(other.fetch.calls[1].url).toBe("https://oauth2.googleapis.com/revoke");
    const swapped = await connect(user, {
      refresh_token: "ref-other",
      id_token: idToken("other@example.test", "sub-other"),
    });
    expect(swapped.out).toMatchObject({ ok: true });
    expect(swapped.fetch.calls[1].url).toBe("https://oauth2.googleapis.com/revoke");
    expect(String(swapped.fetch.calls[1].init.body)).toContain("token=ref-1");
    const doc = await AlterConnection(EVAL_ACADEMY).findOne({ user: user._id }).lean();
    expect(doc).toMatchObject({ accountEmail: "other@example.test", googleSub: "sub-other" });
  });

  it("만료된 access token은 refresh token으로 새로 받아 부르고, 다른 사람의 연결은 쓰지 않는다", async () => {
    await connect(user);
    const later = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const fetch = fakeFetch([
      { status: 200, body: { access_token: "acc-2", expires_in: 3600 } },
      { status: 200, body: { items: [{ summary: "a" }, { summary: "b" }, { summary: "c" }] } },
    ]);
    const res = await listGoogleCalendarEvents(
      { academyId: EVAL_ACADEMY, user, timeMin: later, timeMax: new Date(later.getTime() + 86400000), limit: 2, now: later },
      { ...on, fetch }
    );
    expect(fetch.calls[0].url).toBe("https://oauth2.googleapis.com/token");
    expect(String(fetch.calls[0].init.body)).toContain("grant_type=refresh_token");
    expect(String(fetch.calls[0].init.body)).toContain("refresh_token=ref-1");
    expect(fetch.calls[1].init.headers.Authorization).toBe("Bearer acc-2");
    expect(res.events).toHaveLength(2);
    expect(res.more).toBe(true);
    await expect(
      listGoogleCalendarEvents(
        { academyId: EVAL_ACADEMY, user: other, timeMin: later, timeMax: later },
        { ...on, fetch: fakeFetch([]) }
      )
    ).rejects.toMatchObject({ code: "GOOGLE_NOT_CONNECTED" });
  });

  it("구글에서 권한을 거두면 연결을 지우고 다시 연결하라고 한다", async () => {
    await connect(user);
    const later = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const fetch = fakeFetch([{ status: 400, body: { error: "invalid_grant" } }]);
    await expect(
      listGoogleCalendarEvents({ academyId: EVAL_ACADEMY, user, timeMin: later, timeMax: later, now: later }, { ...on, fetch })
    ).rejects.toMatchObject({ code: "GOOGLE_NOT_CONNECTED" });
    expect(await AlterConnection(EVAL_ACADEMY).countDocuments({ user: user._id })).toBe(0);
  });

  it("스위치를 끄면 연결이 있어도 부르지 않는다", async () => {
    await connect(user);
    const fetch = fakeFetch([]);
    await expect(
      insertGoogleCalendarEvent({ academyId: EVAL_ACADEMY, user, event: {} }, { ...off, fetch })
    ).rejects.toMatchObject({ code: "GOOGLE_CALENDAR_DISABLED" });
    expect(fetch.calls).toHaveLength(0);
  });

  it("끊으면 구글에 취소를 요청하고 저장한 토큰을 지운다", async () => {
    await connect(user);
    const fetch = fakeFetch([{ status: 200, body: {} }]);
    expect(await disconnectGoogleCalendar({ academyId: EVAL_ACADEMY, user }, { ...on, fetch })).toEqual({
      connected: false,
    });
    expect(fetch.calls[0].url).toBe("https://oauth2.googleapis.com/revoke");
    expect(String(fetch.calls[0].init.body)).toContain("token=ref-1");
    expect(await AlterConnection(EVAL_ACADEMY).countDocuments({ user: user._id })).toBe(0);
  });
});

describe("구글 캘린더 도구", () => {
  it("일정 모양: 종일 일정의 끝 날짜를 사람이 보는 날로, 초대 일정은 만든 사람을 붙인다", () => {
    expect(
      projectGoogleEvent({
        summary: "워크숍",
        start: { date: "2026-12-10" },
        end: { date: "2026-12-12" },
        organizer: { email: "host@example.test" },
      })
    ).toEqual({ title: "워크숍", start: "2026-12-10", end: "2026-12-11", allDay: true, organizer: "host@example.test" });
    expect(
      projectGoogleEvent({
        summary: "회의",
        start: { dateTime: "2026-12-10T01:00:00Z" },
        end: { dateTime: "2026-12-10T02:00:00Z" },
        organizer: { self: true, email: "me@example.test" },
      })
    ).toEqual({ title: "회의", start: "2026-12-10 10:00", end: "2026-12-10 11:00" });
  });

  it("넣을 일정: 종일은 다음 날을 끝으로, 시각은 한국 시간으로", () => {
    expect(planGoogleEvent({ title: "a", date: "2026-12-31" }).body.end).toEqual({ date: "2027-01-01" });
    const timed = planGoogleEvent({ title: "a", date: "2026-12-10", startTime: "15:00", location: "3층" });
    expect(timed.body.start.dateTime).toBe("2026-12-10T06:00:00.000Z");
    expect(timed.body.end.dateTime).toBe("2026-12-10T07:00:00.000Z");
    expect(timed.body.location).toBe("3층");
    expect(planGoogleEvent({ title: "a", date: "2026-12-10", startTime: "15:00", endTime: "14:00" }).error).toBe(
      "INVALID_INPUT"
    );
  });

  it("학원 스위치가 켜진 채팅에서만 도구가 나온다", () => {
    const read = getTool("get_google_calendar");
    const write = getTool("create_google_calendar_event");
    expect(read.include({ mode: "chat" })).toBe(false);
    expect(read.include({ mode: "chat", alterGoogleCalendarEnabled: true })).toBe(true);
    expect(read.include({ mode: "schedule", alterGoogleCalendarEnabled: true })).toBe(true);
    expect(read.include({ mode: "event", includeTriggerTool: true, alterGoogleCalendarEnabled: true })).toBe(false);
    expect(write.include({ mode: "chat", alterGoogleCalendarEnabled: true })).toBe(true);
    expect(write.include({ mode: "schedule", alterGoogleCalendarEnabled: true })).toBe(false);
    expect(read.meta.requiredFlags).toEqual(["alterGoogleCalendarEnabled"]);
    expect(write.meta.requiredFlags).toEqual(["alterGoogleCalendarEnabled"]);
    expect(read.untrustedOutput).toBe(true);
  });

  it("연결하지 않았으면 카드를 만들지 않고 연결 방법을 알려 준다", async () => {
    const out = await getTool("create_google_calendar_event").propose(
      { academyId: EVAL_ACADEMY, user },
      { title: "학부모 상담", date: "2026-12-10", startTime: "16:00" }
    );
    expect(out.error).toBe("NOT_CONNECTED");
    expect(out.summary).toContain("구글 연결");
  });

  it("연결했으면 카드에 넣을 내용을 모두 적고, 누르면 그 내용으로 넣는다", async () => {
    await connect(user);
    const tool = getTool("create_google_calendar_event");
    const data = { title: "학부모 상담", date: "2026-12-10", startTime: "16:00", location: "상담실", memo: "자료 준비" };
    const card = await tool.propose({ academyId: EVAL_ACADEMY, user }, data);
    expectCardSaid(card, "create_google_calendar_event");
    expect(card.error).toBeUndefined();
    expect(card.summary).toContain("구글 캘린더(teacher@example.test)에 「학부모 상담」");
    expect(card.pin).toBe("sub-teacher");
    expect(card.summary).toContain("장소: 상담실");
    expect(card.summary).toContain("메모: 자료 준비");
    const inserted = [];
    const done = await tool.commit(
      { academyId: EVAL_ACADEMY, user, insertGoogleEvent: async (args) => inserted.push(args) },
      data,
      { pin: card.pin }
    );
    expect(done.summary).toContain("추가했습니다");
    expect(inserted[0].event).toMatchObject({ summary: "학부모 상담", location: "상담실", description: "자료 준비" });
    expect(inserted[0].expectedSub).toBe("sub-teacher");
  });

  it("카드를 만든 뒤 다른 구글 계정으로 다시 연결했으면 넣지 않는다", async () => {
    await connect(user, { id_token: idToken("other@example.test", "sub-other") });
    const fetch = fakeFetch([]);
    await expect(
      insertGoogleCalendarEvent({ academyId: EVAL_ACADEMY, user, event: {}, expectedSub: "sub-teacher" }, { ...on, fetch })
    ).rejects.toMatchObject({ code: "GOOGLE_ACCOUNT_CHANGED" });
    expect(fetch.calls).toHaveLength(0);
  });

  it("읽기 도구는 취소된 일정을 빼고, 구글 오류는 안내 문구로 돌려준다", async () => {
    const tool = getTool("get_google_calendar");
    const teacherCtx = { academyId: EVAL_ACADEMY, user: { ...user, auth: "owner" } };
    const ok = await tool.handler(
      {
        ...teacherCtx,
        listGoogleEvents: async () => ({
          events: [{ summary: "남음", start: { date: "2026-12-10" }, end: { date: "2026-12-11" } }, { status: "cancelled" }],
          more: false,
        }),
      },
      { start: "2026-12-10", end: "2026-12-10" }
    );
    expect(ok.events).toEqual([{ title: "남음", start: "2026-12-10", allDay: true }]);
    const notConnected = await tool.handler(
      {
        ...teacherCtx,
        listGoogleEvents: async () => {
          const err = new Error("구글 캘린더가 연결되어 있지 않습니다.");
          err.code = "GOOGLE_NOT_CONNECTED";
          throw err;
        },
      },
      { start: "2026-12-10", end: "2026-12-10" }
    );
    expect(notConnected.summary).toContain("연결되어 있지 않습니다");
    const tooLong = await tool.handler(teacherCtx, { start: "2026-01-01", end: "2026-06-01" });
    expect(tooLong.error).toContain("62일");
  });
});

describe("구글 캘린더 연결 HTTP", () => {
  const fakeRes = () => {
    const res = { cookies: [], cleared: [], headers: {} };
    res.set = (k, v) => ((res.headers[k] = v), res);
    res.cookie = (name, value, opts) => (res.cookies.push({ name, value, opts }), res);
    res.clearCookie = (name, opts) => (res.cleared.push({ name, opts }), res);
    res.redirect = (status, url) => ((res.redirected = { status, url }), res);
    res.status = (code) => ((res.code = code), res);
    res.send = (body) => ((res.body = body), res);
    return res;
  };

  it("맞지 않는 요청은 설정 화면으로 이유만 들고 돌려보내고, 다른 탭의 연결 쿠키는 건드리지 않는다", async () => {
    const res = fakeRes();
    await googleCallback({ query: { state: "nope", code: "c" }, cookies: { alter_gcal: "x" } }, res);
    expect(res.cleared).toEqual([]);
    expect(res.redirected.status).toBe(302);
    expect(res.redirected.url).toMatch(/\/settings\?tab=connections&google=state$/);
    expect(res.redirected.url).not.toContain("code=");
  });

  it("시작에 실패하면 쿠키를 두지 않는다", async () => {
    const res = fakeRes();
    await startGoogle({ user: { ...user, academyId: "zzNoAcademy" } }, res);
    expect(res.code).toBeGreaterThanOrEqual(400);
    expect(res.cookies).toHaveLength(0);
  });
});
