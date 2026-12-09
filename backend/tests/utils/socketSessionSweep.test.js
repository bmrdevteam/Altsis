import { sessionAlive, socketSessionSweepMs, sweepExpiredSockets } from "../../src/utils/socketSessionSweep.js";

const store = (sessions, fail = false) => ({
  get: (sid, cb) => (fail ? cb(new Error("redis down")) : cb(null, sessions[sid] || null)),
});

describe("socket session sweep", () => {
  test("a session is alive only with a signed-in user, and a read error is no verdict", async () => {
    const s = store({ a: { passport: { user: "u1" } }, b: { cookie: {} } });
    expect(await sessionAlive(s, "a")).toBe(true);
    expect(await sessionAlive(s, "b")).toBe(false);
    expect(await sessionAlive(s, "gone")).toBe(false);
    expect(await sessionAlive(store({}, true), "a")).toBeNull();
    expect(await sessionAlive(null, "a")).toBeNull();
    expect(await sessionAlive(s, "")).toBeNull();
  });

  test("closes only sockets whose session is gone, checking each session once", async () => {
    const closed = [];
    const socket = (sessionId, name) => ({ sessionId, disconnect: (close) => closed.push([name, close]) });
    const verdicts = { live: true, gone: false, unknown: null };
    const checks = [];
    const count = await sweepExpiredSockets(
      [socket("live", "l1"), socket("gone", "g1"), socket("gone", "g2"), socket("unknown", "u1"), socket(undefined, "n1")],
      async (sid) => {
        checks.push(sid);
        return verdicts[sid];
      }
    );
    expect(count).toBe(2);
    expect(closed).toEqual([
      ["g1", true],
      ["g2", true],
    ]);
    expect(checks).toEqual(["live", "gone", "unknown"]);
  });

  test("the sweep interval defaults to five minutes and never goes under ten seconds", () => {
    expect(socketSessionSweepMs({})).toBe(300000);
    expect(socketSessionSweepMs({ SOCKET_SESSION_SWEEP_MS: "15000" })).toBe(15000);
    expect(socketSessionSweepMs({ SOCKET_SESSION_SWEEP_MS: "100" })).toBe(300000);
  });
});
