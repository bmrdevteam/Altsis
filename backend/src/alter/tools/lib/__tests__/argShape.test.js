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
});
