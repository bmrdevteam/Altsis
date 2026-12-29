import { sanitizeLogBody } from "../../src/utils/sanitizeLogBody.js";

describe("sanitizeLogBody", () => {
  test("hides secret fields at any depth and keeps the rest", () => {
    const out = sanitizeLogBody({
      host: "smtp.example.com",
      pass: "pw",
      apiKey: "sk",
      nested: { AiApiKey: "sk2", list: [{ password: "x", ok: 1 }] },
    });
    expect(out).toEqual({
      host: "smtp.example.com",
      pass: "[REDACTED]",
      apiKey: "[REDACTED]",
      nested: { AiApiKey: "[REDACTED]", list: [{ password: "[REDACTED]", ok: 1 }] },
    });
    expect(JSON.stringify(out)).not.toMatch(/"pw"|"sk"|"sk2"|"x"/);
    expect(sanitizeLogBody({ a: { b: { c: { d: { pass: "p" } } } } }).a.b.c.d).toBe("[…]");
    expect(sanitizeLogBody(null)).toBeNull();
  });
});
