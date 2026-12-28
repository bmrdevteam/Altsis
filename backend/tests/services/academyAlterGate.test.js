import { createRequireAcademyAlter } from "../../src/middleware/alter.js";
import { isAcademyAlterEnabled } from "../../src/services/entitlement.js";

const run = async (academy, user = { academyId: "demo" }, examLock = async () => false) => {
  const gate = createRequireAcademyAlter({ findAcademy: async () => academy, examLock });
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(body) {
      this.body = body;
      return this;
    },
  };
  let passed = false;
  await gate({ user }, res, () => {
    passed = true;
  });
  return { passed, status: res.statusCode, body: res.body };
};

describe("academy Alter gate", () => {
  test("AI and CTRL both on lets the request through", async () => {
    const out = await run({ aiEnabled: true, plans: { ctrl: { enabled: true } } });
    expect(out.passed).toBe(true);
  });

  test("a person taking an exam with Alter off is refused", async () => {
    const out = await run({ aiEnabled: true, plans: { ctrl: { enabled: true } } }, { academyId: "demo", _id: "u1" }, async (academyId, userId) => userId === "u1");
    expect(out).toMatchObject({ passed: false, status: 403, body: { code: "EXAM_ALTER_LOCKED" } });
  });

  test("an academy with AI off is refused even for library and usage requests", async () => {
    const out = await run({ aiEnabled: false });
    expect(out.passed).toBe(false);
    expect(out.status).toBe(403);
  });

  test("CTRL turned off in the owner plan refuses while the AI toggle stays on", async () => {
    const out = await run({ aiEnabled: true, plans: { ctrl: { enabled: false } } });
    expect(out.passed).toBe(false);
    expect(out.status).toBe(403);
  });

  test("a missing academy is 404 and a session without academy is 403", async () => {
    expect((await run(null)).status).toBe(404);
    expect((await run({ aiEnabled: true }, {})).status).toBe(403);
  });

  test("a lookup failure answers 500 instead of passing the request on", async () => {
    const gate = createRequireAcademyAlter({
      findAcademy: async () => {
        throw new Error("db down");
      },
    });
    let passed = false;
    const res = { status(code) { this.code = code; return this; }, send() { return this; } };
    await gate({ user: { academyId: "demo" } }, res, () => {
      passed = true;
    });
    expect(passed).toBe(false);
    expect(res.code).toBe(500);
  });

  test("academies without explicit plans follow the AI toggle", () => {
    expect(isAcademyAlterEnabled({ aiEnabled: true })).toBe(true);
    expect(isAcademyAlterEnabled({ aiEnabled: false })).toBe(false);
  });
});
