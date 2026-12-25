/**
 * POST /ai/alter 본문 검증 (100건 테스트 V01·V02·V03·V04·V06·V07·V09·V10).
 */
import { MAX_ALTER_MESSAGE_CHARS, validateAlterTurnBody } from "../../src/routes/alterTurnInput.js";

const SEASON = "64b0000000000000000000a1";
const known = new Set(["chat", "agent", "search", "class-review"]);
const check = (body) => validateAlterTurnBody(body, { isKnownSkill: (s) => known.has(s) });

describe("validateAlterTurnBody", () => {
  test("a normal turn passes", () => {
    expect(check({ season: SEASON, skill: "chat", message: "안녕" })).toBeNull();
    expect(check({ season: SEASON, message: "skill 없이도 됩니다" })).toBeNull();
  });

  test("empty or blank message is 400 unless something is attached", () => {
    for (const message of ["", "   ", undefined]) {
      const err = check({ season: SEASON, skill: "chat", message });
      expect(err).toMatchObject({ code: "INVALID_INPUT", status: 400 });
      expect(err.userMessage || err.message).toContain("질문을 입력");
    }
    expect(
      check({ season: SEASON, skill: "chat", message: "", context: { attachments: [{ kind: "image", key: "k" }] } })
    ).toBeNull();
  });

  test("a number or object message is 400, not a provider error", () => {
    expect(check({ season: SEASON, skill: "chat", message: 123 })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, skill: "chat", message: { text: "x" } })).toMatchObject({ status: 400 });
  });

  test("a message over the limit is refused with its length, never cut silently", () => {
    const err = check({ season: SEASON, skill: "chat", message: "가".repeat(MAX_ALTER_MESSAGE_CHARS + 1) });
    expect(err).toMatchObject({ code: "INVALID_INPUT", status: 400 });
    expect(err.userMessage || err.message).toContain("20,001자");
    expect(check({ season: SEASON, skill: "chat", message: "가".repeat(MAX_ALTER_MESSAGE_CHARS) })).toBeNull();
  });

  test("an unknown skill is 400 instead of falling back to chat", () => {
    expect(check({ season: SEASON, skill: "no-such-skill", message: "x" })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, skill: 5, message: "x" })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, skill: "class-review", message: "x" })).toBeNull();
  });

  test("missing or malformed season and conversation id are 400", () => {
    expect(check({ skill: "chat", message: "x" })).toMatchObject({ status: 400 });
    expect(check({ season: "2026-1", skill: "chat", message: "x" })).toMatchObject({ status: 400 });
    expect(check({ season: { $ne: null }, skill: "chat", message: "x" })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, message: "x", conversationId: "abc" })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, message: "x", conversationId: SEASON })).toBeNull();
  });

  test("a body that is not an object is 400", () => {
    expect(check(null)).toMatchObject({ status: 400 });
    expect(check([1, 2])).toMatchObject({ status: 400 });
  });
  test("ai task mode takes a known kind and a draft id or the screen to revise", () => {
    expect(check({ season: SEASON, message: "x", aiTask: { kind: "document" } })).toBeNull();
    expect(check({ season: SEASON, message: "x", aiTask: { revise: { from: "draft", messageId: SEASON } } })).toBeNull();
    expect(check({ season: SEASON, message: "x", aiTask: { revise: { from: "screen", document: { title: "t", content: "c" } } } })).toBeNull();
    expect(check({ season: SEASON, message: "x", aiTask: { kind: "toString" } })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, message: "x", aiTask: { revise: { from: "draft", document: { title: "t", content: "c" } } } })).toBeNull();
    expect(check({ season: SEASON, message: "x", aiTask: { revise: { from: "draft", messageId: "x" } } })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, message: "x", aiTask: { revise: { from: "screen" } } })).toMatchObject({ status: 400 });
    expect(check({ season: SEASON, message: "x", aiTask: "document" })).toMatchObject({ status: 400 });
  });
});
