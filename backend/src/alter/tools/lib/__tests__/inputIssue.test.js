import { z } from "zod";
import { describeInputIssue } from "../inputIssue.js";

const messageFor = (schema, value) => {
  const parsed = schema.safeParse(value);
  expect(parsed.success).toBe(false);
  return describeInputIssue(parsed.error);
};

describe("describeInputIssue", () => {
  test("a missing argument is named", () => {
    expect(messageFor(z.object({ title: z.string() }), {})).toBe("title 값이 필요합니다.");
  });

  test("a wrong type says what is expected", () => {
    expect(messageFor(z.object({ title: z.string() }), { title: 5 })).toBe(
      "title 값의 종류가 올바르지 않습니다(글자여야 합니다)."
    );
    expect(messageFor(z.object({ allDay: z.boolean() }), { allDay: "yes" })).toBe(
      "allDay 값의 종류가 올바르지 않습니다(참/거짓이어야 합니다)."
    );
  });

  test("an option outside the list shows the list", () => {
    expect(messageFor(z.object({ kind: z.enum(["preference", "context"]) }), { kind: "x" })).toBe(
      "kind 값은 preference, context 가운데 하나여야 합니다."
    );
  });

  test("length and size limits carry the limit", () => {
    expect(messageFor(z.object({ title: z.string().min(3) }), { title: "a" })).toBe(
      "title 값이 너무 짧습니다(최소 3자)."
    );
    expect(messageFor(z.object({ title: z.string().max(2) }), { title: "abc" })).toBe(
      "title 값이 너무 깁니다(최대 2자)."
    );
    expect(messageFor(z.object({ count: z.number().max(5) }), { count: 9 })).toBe(
      "count 값이 너무 큽니다(최대 5)."
    );
    expect(messageFor(z.object({ ids: z.array(z.string()).min(1) }), { ids: [] })).toBe(
      "ids 값이 너무 적습니다(최소 1개)."
    );
    expect(messageFor(z.object({ ids: z.array(z.string()).max(1) }), { ids: ["a", "b"] })).toBe(
      "ids 값이 너무 많습니다(최대 1개)."
    );
    expect(messageFor(z.object({ n: z.number().int().min(1) }), { n: 0 })).toBe(
      "n 값이 너무 작습니다(최소 1)."
    );
  });

  test("a bad format and an unknown argument are reported", () => {
    expect(messageFor(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }), { date: "내일" })).toBe(
      "date 값의 형식이 올바르지 않습니다."
    );
    expect(messageFor(z.object({ title: z.string() }).strict(), { title: "a", extra: 1 })).toBe(
      "쓸 수 없는 인자입니다: extra."
    );
  });

  test("nested arguments are named by their path", () => {
    const schema = z.object({ event: z.object({ types: z.array(z.enum(["a", "b"])) }) });
    expect(messageFor(schema, { event: { types: ["a", "z"] } })).toBe(
      "event.types.1 값은 a, b 가운데 하나여야 합니다."
    );
  });

  test("a message written in the schema is kept as it is", () => {
    const schema = z.object({ content: z.string().min(1, "기억할 내용이 필요합니다.") });
    expect(messageFor(schema, { content: "" })).toBe("기억할 내용이 필요합니다.");
  });

  test("no default English text reaches the result", () => {
    const schema = z
      .object({
        title: z.string().min(1).max(5),
        when: z.string().regex(/^\d+$/),
        kind: z.enum(["a", "b"]),
        n: z.number().int().min(1),
      })
      .strict();
    for (const value of [
      {},
      { title: "", when: "1", kind: "a", n: 1 },
      { title: "abcdef", when: "1", kind: "a", n: 1 },
      { title: "a", when: "x", kind: "a", n: 1 },
      { title: "a", when: "1", kind: "c", n: 1 },
      { title: "a", when: "1", kind: "a", n: 0 },
      { title: "a", when: "1", kind: "a", n: 1.5 },
      { title: "a", when: "1", kind: "a", n: 1, more: true },
      null,
      "text",
    ]) {
      const text = messageFor(schema, value);
      expect(text).toMatch(/[가-힣]/);
      expect(text).not.toMatch(/Invalid|expected|received|Too |Unrecognized/);
    }
  });

  test("an error without issues falls back to a plain sentence", () => {
    expect(describeInputIssue(null)).toBe("입력이 올바르지 않습니다.");
    expect(describeInputIssue({ issues: [] })).toBe("입력이 올바르지 않습니다.");
  });
});
