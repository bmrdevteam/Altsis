import { z } from "zod";
import { jsonSchemaFromZod, modelSchema } from "../schema.js";
import { listTools } from "../registry.js";

describe("모델에게 보내는 인자 모양(modelSchema)", () => {
  const params = jsonSchemaFromZod(
    z.object({
      title: z.string().min(1).max(80),
      body: z.string().max(4000).optional(),
      day: z.number().int().min(0).max(6),
      tags: z.array(z.string().min(1).max(20)).max(10),
      kind: z.enum(["a", "b"]).describe("종류"),
      maxLength: z.string().optional(),
    })
  );

  test("검사용 제약은 빼고 고르는 데 쓰는 것은 남긴다", () => {
    const out = modelSchema(params);
    expect(out.additionalProperties).toBe(false);
    expect(out.properties.title).toEqual({ type: "string", maxLength: 80 });
    expect(out.properties.body).toEqual({ type: "string" });
    expect(out.properties.day).toMatchObject({ type: "integer", minimum: 0, maximum: 6 });
    expect(out.properties.tags).toEqual({ type: "array", items: { type: "string", maxLength: 20 } });
    expect(out.properties.kind).toEqual({ type: "string", enum: ["a", "b"], description: "종류" });
    // 칸 이름이 제약 이름과 같아도 칸은 남는다.
    expect(out.properties.maxLength).toEqual({ type: "string" });
    expect(out.required).toEqual(params.required);
  });

  test("원래 스키마는 바꾸지 않고, 같은 객체는 같은 결과를 준다", () => {
    const before = JSON.stringify(params);
    const once = modelSchema(params);
    expect(modelSchema(params)).toBe(once);
    expect(JSON.stringify(params)).toBe(before);
  });

  test("모든 도구의 칸 이름·필수 칸·고를 값은 그대로다", () => {
    const shape = (schema) =>
      Array.isArray(schema)
        ? schema.map(shape)
        : schema && typeof schema === "object"
          ? Object.fromEntries(
              Object.entries(schema)
                .filter(([key]) => ["type", "properties", "required", "enum", "items", "anyOf", "description", "additionalProperties", "minItems"].includes(key))
                .map(([key, value]) => [key, key === "properties" ? Object.fromEntries(Object.entries(value).map(([name, field]) => [name, shape(field)])) : shape(value)])
            )
          : schema;
    for (const tool of listTools()) {
      expect(shape(modelSchema(tool.parameters))).toEqual(shape(tool.parameters));
      expect(JSON.stringify(modelSchema(tool.parameters)).length).toBeLessThanOrEqual(JSON.stringify(tool.parameters).length);
    }
  });
});
