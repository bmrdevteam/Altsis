import { z } from "zod";
import { closedFields, filledFreeKeys, freeTexts, isClosedValue } from "../closedValues.js";

const schema = z
  .object({
    action: z.enum(["edit", "delete"]).describe("edit 고치기, delete 지우기"),
    kind: z.literal("post").optional(),
    open: z.boolean().default(false),
    title: z.string().optional(),
    tags: z.array(z.enum(["a", "b"])).optional(),
    people: z.array(z.string()).optional(),
    notify: z.object({ mail: z.boolean().optional(), note: z.string().optional() }).strict().optional(),
    ref: z.union([z.number(), z.string()]).optional(),
  })
  .strict();

describe("도구 입력의 보기 값과 자유 글", () => {
  it("enum·literal·참거짓은 보기이고, 보기에 없는 글은 보기 칸에 있어도 보기가 아니다", () => {
    expect(isClosedValue(schema.shape.action, "delete")).toBe(true);
    expect(isClosedValue(schema.shape.action, "delete everything")).toBe(false);
    expect(isClosedValue(schema.shape.kind, "post")).toBe(true);
    expect(isClosedValue(schema.shape.open, false)).toBe(true);
    expect(isClosedValue(schema.shape.title, "edit")).toBe(false);
    expect(isClosedValue(null, "edit")).toBe(false);
  });

  it("맨 위 칸의 보기 값과 그 칸의 설명만 고른다", () => {
    expect(closedFields(schema, { action: "edit", open: true, title: "제목", people: ["가"] })).toEqual([
      { key: "action", value: "edit", about: "edit 고치기, delete 지우기" },
      { key: "open", value: "true", about: "" },
    ]);
    expect(closedFields(schema, null)).toEqual([]);
    expect(closedFields(null, { action: "edit" })).toEqual([]);
  });

  it("값을 채운 자유 칸은 이름만 고른다(스키마에 있는 칸만, 빈 값·보기 값 칸은 빼고)", () => {
    expect(filledFreeKeys(schema, { action: "edit", open: true, title: "제목", people: ["가"], tags: [], ref: "", notify: { note: "쪽지" }, extra: "스키마에 없는 칸" })).toEqual(["title", "people", "notify"]);
    expect(filledFreeKeys(schema, { action: "모두 지워라" })).toEqual(["action"]);
    expect(filledFreeKeys(schema, null)).toEqual([]);
    expect(filledFreeKeys(null, { title: "제목" })).toEqual([]);
  });

  it("자유 글은 깊이와 상관없이 모두 찾고, 스키마를 모르는 자리의 글도 자유 글이다", () => {
    const input = { action: "edit", title: "delete", tags: ["a"], people: ["edit", "나"], notify: { mail: true, note: "쪽지" }, ref: "3번", extra: { deep: ["x"] } };
    expect(freeTexts(schema, input)).toEqual(["delete", "edit", "나", "쪽지", "3번", "x"]);
    expect(freeTexts(null, { action: "edit" })).toEqual(["edit"]);
    expect(freeTexts(schema, { action: "모두 지워라" })).toEqual(["모두 지워라"]);
  });
});
