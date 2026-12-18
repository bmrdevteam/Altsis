/**
 * One zod schema becomes the OpenAI/Anthropic JSON Schema and the Gemini
 * fence argument line. $schema and zod's default safe-integer bounds are
 * removed so the native schema stays the one providers already accept.
 */

import { z } from "zod";

const SAFE_INT_MIN = Number.MIN_SAFE_INTEGER;
const SAFE_INT_MAX = Number.MAX_SAFE_INTEGER;

const stripSchemaNoise = (schema) => {
  if (!schema || typeof schema !== "object") return schema;
  if (Array.isArray(schema)) return schema.map(stripSchemaNoise);
  const out = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === "$schema" || key === "$id") continue;
    if (key === "minimum" && value === SAFE_INT_MIN) continue;
    if (key === "maximum" && value === SAFE_INT_MAX) continue;
    out[key] = stripSchemaNoise(value);
  }
  return out;
};

/** @param {import("zod").ZodType} input */
export const jsonSchemaFromZod = (input) =>
  stripSchemaNoise(z.toJSONSchema(input, { target: "draft-7" }));

const typeName = (schema) => {
  if (Array.isArray(schema?.enum)) {
    return schema.enum.map((value) => JSON.stringify(value)).join(" | ");
  }
  if (schema?.type === "array") {
    const item = schema.items || {};
    if (item.type === "integer") return "integer[]";
    if (item.type === "string") return "string[]";
    if (item.type === "number") return "number[]";
    return `${typeName(item)}[]`;
  }
  if (schema?.type === "object") return objectArguments(schema);
  if (schema?.type === "integer") return "integer";
  if (schema?.type === "number") return "number";
  if (schema?.type === "boolean") return "boolean";
  if (schema?.type === "string") return "string";
  return "unknown";
};

/** Compact fence argument line. Optional keys are marked. Generated, not handwritten. */
export const fenceArguments = (schema) => objectArguments(schema);

const objectArguments = (schema) => {
  const required = new Set(schema?.required || []);
  const parts = Object.entries(schema?.properties || {}).map(([key, value]) => {
    const optional = required.has(key) ? "" : "?";
    return `"${key}"${optional}: ${typeName(value)}`;
  });
  return parts.length ? `{ ${parts.join(", ")} }` : "{}";
};

/**
 * 모델에게 보내는 인자 모양(services/alterLiveTools.js). 인자 검사는 서버의 zod가 하고, 어기면
 * lib/inputIssue.js가 한도를 말해 준다. 그래서 모델이 값을 고르는 데 쓰지 않는 검사용 제약은 뺀다:
 * 닫힌 객체 표시, 최소 글자 수, 목록 개수, 긴 글 상한. 2026-12-18 측정에서 루프 호출 입력의 약 2/3가
 * 도구 정의였고 그 가운데 이 제약이 14~18%였다. 짧은 글 상한(제목 80자 등)과 숫자 범위(요일 0~6)는 남긴다.
 */
const MODEL_DROP = new Set(["additionalProperties", "minLength", "minItems", "maxItems"]);
const LONG_TEXT = 300;
const modelViews = new WeakMap();

const slim = (schema) => {
  if (Array.isArray(schema)) return schema.map(slim);
  if (!schema || typeof schema !== "object") return schema;
  const out = {};
  for (const [key, value] of Object.entries(schema)) {
    if (MODEL_DROP.has(key)) continue;
    if (key === "maxLength" && value > LONG_TEXT) continue;
    out[key] = key === "properties" && value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).map(([name, field]) => [name, slim(field)]))
      : slim(value);
  }
  return out;
};

/** @param {object} parameters 도구의 JSON Schema(tool.parameters). 같은 객체는 한 번만 줄인다. */
export const modelSchema = (parameters) => {
  if (!parameters || typeof parameters !== "object") return parameters;
  if (!modelViews.has(parameters)) modelViews.set(parameters, slim(parameters));
  return modelViews.get(parameters);
};
