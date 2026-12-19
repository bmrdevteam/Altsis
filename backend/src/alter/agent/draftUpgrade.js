/**
 * 결과물 단계 승급(#2179). 결과물 본문을 인자로 쓰는 도구(정의의 modelTier "upper": write_document·create_activity)를
 * 학원 모델이 부른 그 한 걸음만, 같은 입력으로 승급 모델이 한 번 다시 쓴다. 다른 걸음(읽기·되묻기·답)은 학원 모델 그대로다.
 *
 * 승급할지·어느 모델인지·오늘 상한은 학원 쪽이 정한다(provider.upgrade, services/alterAgent.js → services/aiModelTier.js).
 * 승급 호출이 실패하면 학원 모델 결과를 그대로 쓴다. 사람이 받는 결과가 승급 때문에 오류로 끝나지 않게.
 */

/** 이 걸음이 결과물 도구를 불렀는가. */
export const callsUpperTool = (result, tierOf) =>
  (Array.isArray(result?.toolCalls) ? result.toolCalls : []).some((call) => tierOf(call?.name) === "upper");

/** 이번 턴에 실린 도구 목록에서 도구 이름 → 등급. */
export const toolTierOf = (tools) => (name) =>
  (Array.isArray(tools) ? tools : []).find((tool) => tool?.name === name)?.modelTier === "upper" ? "upper" : "base";

/**
 * @param {object} p
 * @param {object} p.result 학원 모델의 이 걸음 결과({ text, toolCalls, usage })
 * @param {(name: string) => "upper"|"base"} p.tierOf
 * @param {() => Promise<{ model: string, log: (usage: object|null, err?: Error) => void }|null>} [p.upgrade]
 * @param {(model: string) => Promise<object>} p.call 같은 입력으로 모델을 부르는 함수
 * @param {(usage: object|null, model: string) => void} p.count 턴 비용에 더하기(모델 꼬리표)
 * @returns {Promise<object>} 쓸 결과. 승급했으면 upgradedTo(모델 이름)가 붙는다.
 */
export const upgradeStep = async ({ result, tierOf, upgrade, call, count }) => {
  if (typeof upgrade !== "function" || !callsUpperTool(result, tierOf)) return result;
  let to = null;
  try {
    to = await upgrade();
  } catch {
    return result;
  }
  if (!to?.model) return result;
  try {
    const better = await call(to.model);
    count(better?.usage, to.model);
    to.log?.(better?.usage);
    const toolCalls = Array.isArray(better?.toolCalls) ? better.toolCalls : [];
    // 승급 모델이 도구도 글도 내지 않았으면 학원 모델 걸음을 쓴다.
    if (!toolCalls.length && !String(better?.text || "").trim()) return result;
    return { ...better, upgradedTo: to.model };
  } catch (err) {
    to.log?.(null, err);
    return result;
  }
};
