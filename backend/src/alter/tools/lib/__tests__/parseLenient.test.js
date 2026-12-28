import { z } from "zod";
import { parseLenient } from "../inputIssue.js";

const schema = z.object({ action: z.enum(["create", "edit"]), name: z.string().optional(), scope: z.enum(["school", "season"]).optional() }).strict();

describe("없는 인자·빠져도 되는 칸의 틀린 값만 빼고 읽기(#1927)", () => {
  test("도구에 없는 인자는 빼고 읽고 무엇을 뺐는지 알린다", () => {
    const read = parseLenient(schema, { action: "create", name: "가", visibility: "private" });
    expect(read).toMatchObject({ success: true, data: { action: "create", name: "가" } });
    expect(read.note).toContain('visibility="private"');
  });

  test("빠져도 되는 칸의 틀린 선택 값은 빼고 기본으로 읽는다", () => {
    const read = parseLenient(schema, { action: "create", name: "가", scope: "private" });
    expect(read.success).toBe(true);
    expect(read.data.scope).toBeUndefined();
    expect(read.note).toContain("scope");
  });

  test("꼭 있어야 하는 칸이 틀리거나 다른 종류의 오류면 그대로 실패한다", () => {
    expect(parseLenient(schema, { action: "publish", name: "가" }).success).toBe(false);
    expect(parseLenient(schema, { action: "create", name: { text: "가" } }).success).toBe(false);
    expect(parseLenient(schema, { action: "create", name: 3 }).data.name).toBe("3"); // 수로 보낸 이름은 글로 읽는다
    expect(parseLenient(schema, { action: "create" })).toEqual({ success: true, data: { action: "create" }, note: "" });
  });
});
