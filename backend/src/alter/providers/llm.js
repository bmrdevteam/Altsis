/**
 * llm.generate picks one adapter and returns a normalized turn.
 * HTTP stays behind the injected complete(). This module does not import tools.
 */

import { createAnthropicAdapter } from "./anthropic.js";
import { createGeminiAdapter, geminiToolMode } from "./gemini.js";
import { withFenceTools } from "./fence.js";
import { createOpenAIAdapter } from "./openai.js";
import { createScriptedAdapter, isScriptedDemoKey } from "./scripted.js";

const isProduction = () => String(process.env.NODE_ENV || "").trim() === "production";

const invalidDemoKey = () => {
  const err = new Error("AI API key is not valid");
  err.status = 401;
  err.code = "AI_INVALID_API_KEY";
  return err;
};

/**
 * @param {{ complete: (provider: string, req: object) => Promise<object>, renderFenceSystem?: (req: object) => string, geminiTools?: () => string }} deps
 *   geminiTools: 이 호출에 정해진 Gemini 도구 방식(측정 회차 덮어쓰기). 빈 글이면 환경 변수·기본.
 */
export const createLlm = ({ complete, renderFenceSystem, geminiTools = () => "" } = {}) => {
  const call = (provider) => (req) => complete(provider, req);
  const openai = createOpenAIAdapter({ complete: call("openai") });
  const anthropic = createAnthropicAdapter({ complete: call("anthropic") });
  const gemini = withFenceTools(createGeminiAdapter({ complete: call("gemini") }), {
    renderSystem: renderFenceSystem,
  });
  const geminiNative = createGeminiAdapter({ complete: call("gemini"), native: true });
  const scripted = createScriptedAdapter();
  const adapters = { openai, anthropic, gemini, geminiNative, scripted };

  const resolve = ({ provider, apiKey } = {}) => {
    const name = String(provider || "").trim();
    if (isScriptedDemoKey(apiKey) && isProduction()) throw invalidDemoKey();
    if (!isProduction() && (name === "scripted" || isScriptedDemoKey(apiKey))) return scripted;
    if (name === "anthropic") return anthropic;
    if (name === "openai") return openai;
    return geminiToolMode(process.env, geminiTools()) === "native" ? geminiNative : gemini;
  };

  return {
    adapters,
    resolve,
    /**
     * @param {object} req system, messages, tools, and the academy provider/key
     * @returns {Promise<{ text: string, toolCalls: object[], usage: object|null, finish: string }>}
     */
    /**
     * 도구·에이전트 프롬프트 없이 주어진 시스템 지시 그대로 한 번 부른다(초안 검토 등).
     * 시연용 대본 공급자에서는 부르지 않고 null을 준다.
     * @returns {Promise<{ text: string, usage: object|null }|null>}
     */
    async plain(req = {}) {
      const adapter = resolve(req);
      if (adapter === scripted) return null;
      const name = adapter === anthropic ? "anthropic" : adapter === openai ? "openai" : "gemini";
      const out = await complete(name, {
        apiKey: req.apiKey,
        model: req.model,
        system: req.system,
        messages: req.messages,
        temperature: req.temperature,
        maxTokens: req.maxTokens,
        ...(req.deep ? { deep: true } : {}),
      });
      return { text: String(out?.text || ""), usage: out?.tokenUsage || out?.usage || null, ...(out?.finish ? { finish: [out.finish, out.refusal].filter(Boolean).join("-") } : {}) };
    },
    async generate(req = {}) {
      const adapter = req.adapter || resolve(req);
      return adapter.generate({
        ...req,
        system: req.system ?? req.systemInstruction,
      });
    },
  };
};
