/**
 * 답 하나를 만드는 동안 쓴 Alt를 센다. 답 아래 시각 옆에 보인다.
 *
 * 한 답이 모델을 여러 번 부르고(라우터·되풀이·웹 검색·그림) 스킬마다 사용 기록을 따로 남긴다.
 * 기록은 모두 aiUsage.logAIUsage를 지나므로 거기서 더한다. 하루 한도와 같은 수라 둘이 어긋나지 않는다.
 * 스킬마다 넘기지 않게 AsyncLocalStorage를 쓴다(turnStop.js와 같은 방식).
 */
import { AsyncLocalStorage } from "node:async_hooks";

const scope = new AsyncLocalStorage();

/** run이 도는 동안 쓴 Alt를 센다. 안에서 turnAltTokens()로 읽는다. */
export const countTurnAlts = (run) => scope.run({ tokens: 0 }, run);

/** logAIUsage가 부른다. 세는 중이 아니면 아무 일도 하지 않는다. */
export const addTurnAlts = (altTokens) => {
  const meter = scope.getStore();
  if (meter) meter.tokens += Math.max(0, Number(altTokens) || 0);
};

/** 지금까지 쓴 양(토큰 단위, TOKENS_PER_ALT로 나누면 Alt). 세는 중이 아니면 undefined */
export const turnAltTokens = () => scope.getStore()?.tokens;
