import { z } from "zod";
import { describeInputIssue, parseLenient } from "../inputIssue.js";
import { normalizeModelArgs } from "../modelText.js";

const schema = z.object({ note: z.string().optional(), document: z.array(z.object({ slot: z.string(), value: z.string() }).strict()).optional() }).strict();
const row = { slot: "본문", value: "1. 관련\n2. \"아래\"와 같이" };

describe("목록 칸을 다른 꼴로 보낸 인자", () => {
  test("글자로 보낸 목록과 하나뿐인 객체를 목록으로 읽는다", () => {
    for (const document of [JSON.stringify([row]), JSON.stringify([row], null, 2), JSON.stringify(row), row]) {
      expect(parseLenient(schema, normalizeModelArgs({ document })).data?.document).toEqual([row]);
    }
  });
  test("글 칸은 그대로 두고, 읽을 수 없으면 무엇이 왔는지 알린다", () => {
    expect(parseLenient(schema, { note: '["가"]' }).data.note).toBe('["가"]');
    const bad = parseLenient(schema, { document: "본문입니다" });
    expect(describeInputIssue(bad.error)).toBe("document 값의 종류가 올바르지 않습니다(목록이어야 합니다, 글자로 받음).");
  });
  test("글자로 보낸 참/거짓을 읽는다", () => {
    const flag = z.object({ publish: z.boolean().optional() }).strict();
    expect(parseLenient(flag, { publish: "False" }).data).toEqual({ publish: false });
    expect(parseLenient(flag, { publish: "true" }).data).toEqual({ publish: true });
    expect(parseLenient(flag, { publish: "나중에" }).success).toBe(false);
  });
  test("날짜와 시각 사이의 T는 빈칸으로 읽고, 시간대가 붙은 순간은 거절한다", () => {
    const when = z.object({ openAt: z.string().regex(/^\d{4}-\d{2}-\d{2}( \d{1,2}:\d{2})?$/, "시작 꼴이 다릅니다.").optional() }).strict();
    expect(parseLenient(when, { openAt: "2027-01-06T15:00" }).data).toEqual({ openAt: "2027-01-06 15:00" });
    expect(parseLenient(when, { openAt: "2027-01-06T15:00:00" }).data).toEqual({ openAt: "2027-01-06 15:00" });
    expect(parseLenient(when, { openAt: "2027-01-06T06:00:00Z" }).success).toBe(false);
    expect(parseLenient(when, { openAt: "내일" }).success).toBe(false);
  });
  test("빈 글자로 보낸 칸은 빼고 알리되, 꼭 있어야 하는 칸이면 거절한다", () => {
    const form = z.object({ title: z.string().min(1), closeAt: z.string().regex(/^\d/).optional(), publish: z.boolean().optional() }).strict();
    const read = parseLenient(form, { title: "퀴즈", closeAt: "", publish: "" });
    expect(read.data).toEqual({ title: "퀴즈" });
    expect(read.note).toContain("비워 보낸 칸(closeAt, publish)");
    expect(read.note).not.toContain("받지 않는 값");
    expect(parseLenient(form, { title: "" }).success).toBe(false);
  });
});
