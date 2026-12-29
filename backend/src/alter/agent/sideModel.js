/**
 * 고리 밖에서 도구 없이 한 번 부르는 모델(자료 검산, 초안 검토, 답 대조). 에이전트 시스템 프롬프트를 싣지 않는다.
 * 시험 대본·바꿔 끼운 모델·키 없는 실행에서는 null이다.
 * @param {{ provider: object, plain: Function, count: (usage: object|null) => void, mask: (text: string) => string, maxTokens?: number }} args
 *   count: 이 호출을 턴의 모델 호출·비용에 더한다(답이 없으면 null).
 */
export const sideModelFor = ({ provider = {}, plain, count, mask, maxTokens }) =>
  typeof provider.generate === "function" || provider.adapter || provider.scriptedPlan || !provider.apiKey
    ? null
    : async (turn) => {
        const out = await plain({
          provider: provider.id,
          apiKey: provider.apiKey,
          model: provider.model,
          system: turn.systemInstruction,
          messages: turn.messages,
          temperature: 0.2,
          maxTokens: turn.maxTokens ?? maxTokens,
        });
        count(out?.usage || null);
        return out ? { text: mask(out.text) } : null;
      };
