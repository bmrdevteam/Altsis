/**
 * Registry result policy. Tools return raw data. Masking and the size cap
 * live here so every tool takes the same path.
 */

import { MAX_TOOL_RESULT_CHARS } from "../core/limits.js";
import { maskSensitiveObject } from "../core/safety.js";

const summaryOf = (value) => {
  if (value && typeof value === "object" && !Array.isArray(value) && typeof value.summary === "string") {
    return value.summary.slice(0, 180);
  }
  return "결과가 잘렸습니다.";
};

/**
 * Mask when the tool says the payload is untrusted, then keep the JSON under the cap.
 * 카드 초안(draft)은 한도 밖에 둔다. 초안은 화면 카드로 가고 모델에게는 넘기지 않는다(services/alterAgentProtocol.js가 뺀다).
 * 2026-12-19 측정: 2만 자가 넘는 웹 앱 초안이 결과째 잘려 카드 없이 사라졌다(턴 살핌 「초안 없음」).
 */
export const finalizeToolResult = (tool, value) => {
  if (value && typeof value === "object" && !Array.isArray(value) && value.draft && typeof value.draft === "object") {
    const { draft, ...rest } = value;
    const capped = finalizeToolResult(tool, rest);
    return { ...capped, draft: tool?.untrustedOutput ? maskSensitiveObject(draft) : draft };
  }
  const masked = tool?.untrustedOutput ? maskSensitiveObject(value) : value;
  const json = JSON.stringify(masked ?? null);
  if (json.length <= MAX_TOOL_RESULT_CHARS) return masked;
  const capped = { summary: summaryOf(masked), truncated: true, data: "" };
  if (masked && typeof masked === "object" && typeof masked.display === "string") {
    capped.display = masked.display.slice(0, 120);
  }
  const overhead = JSON.stringify({ ...capped, data: "" }).length;
  capped.data = json.slice(0, Math.max(0, MAX_TOOL_RESULT_CHARS - overhead));
  while (JSON.stringify(capped).length > MAX_TOOL_RESULT_CHARS && capped.data.length > 0) {
    const step = Math.max(1, Math.ceil(capped.data.length * 0.05));
    capped.data = capped.data.slice(0, -step);
  }
  return capped;
};
