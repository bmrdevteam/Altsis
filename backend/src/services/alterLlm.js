/**
 * Wires the provider adapters to the existing HTTP client.
 * The agent loop calls llm.generate and does not pick a protocol.
 */

import { FORCE_FINAL_NOTE, buildAgentSystemPrompt } from "./alterAgentProtocol.js";
import { generateText } from "./aiProvider.js";
import { createLlm } from "../alter/providers/llm.js";
import { runGeminiTools } from "./aiRunOverride.js";
import { withDeepThinking } from "./anthropicThinking.js";

export const renderFenceSystem = (req = {}) => {
  const tools = req.catalog || req.tools || [];
  const base = buildAgentSystemPrompt({
    tools,
    guidelines: req.guidelines || "",
    turnNotes: req.turnNotes || "",
    userLabel: req.userLabel || "",
    pageNote: req.pageNote || "",
    memory: req.memory || "",
    procedure: req.procedure || "",
    protocol: "fence",
    disabledHints: req.disabledHints || [],
    maxToolSteps: req.maxToolSteps,
    timeZone: req.timeZone,
  });
  return req.forceFinal ? `${base}\n\n${FORCE_FINAL_NOTE}` : base;
};

export const llm = createLlm({
  renderFenceSystem,
  // 측정 회차가 Gemini 도구 방식을 정했으면 그 턴만 그 방식(#2179).
  geminiTools: runGeminiTools,
  complete: (provider, req) => {
    const call = () => generateText({
      provider,
      apiKey: req.apiKey,
      model: req.model,
      systemInstruction: req.system,
      messages: req.messages,
      temperature: req.temperature,
      maxTokens: req.maxTokens,
      tools: req.tools,
      toolChoice: req.toolChoice,
      geminiNativeTools: req.geminiNativeTools === true,
    });
    return req.deep ? withDeepThinking(call) : call(); // 교사가 쓸 글을 쓰는 스킬(runners/chat/planTurn.js deepComplete)
  },
});
