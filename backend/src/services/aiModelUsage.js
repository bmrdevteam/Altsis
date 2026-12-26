/**
 * 학원 관리자용 모델별 사용량: 한 달 동안 모델마다 쓴 토큰과 Alt, 그 사이의 배수.
 * 금액은 싣지 않는다(원가는 소유자만 본다, aiCostReport.js). 읽기만 한다.
 */
import { altRateOf } from "../constants/aiAltRates.js";
import { aiModelName } from "../constants/aiModelNames.js";
import { isUpperModel } from "../constants/aiUpperModels.js";
import { tokensToAlts } from "./aiUsageQuota.js";

/** 외부 MCP 호출은 횟수만 세는 기록이라 뺀다. 배수를 두기 전 기록(altTokens 없음)은 따로 묶는다. */
export const modelUsagePipeline = ({ from, to }) => [
  { $match: { createdAt: { $gte: from, $lt: to }, provider: { $ne: "mcp" } } },
  {
    $group: {
      _id: {
        provider: "$provider",
        model: "$model",
        rated: { $ne: [{ $type: "$altTokens" }, "missing"] },
        ownKey: { $eq: ["$keySource", "academy"] },
      },
      calls: { $sum: 1 },
      tokens: { $sum: { $ifNull: ["$totalTokens", 0] } },
      altTokens: { $sum: { $ifNull: ["$altTokens", "$totalTokens"] } },
    },
  },
];

/** 집계 줄 → 화면 값. rate는 기록에서 셈한 값이라 「토큰 × 배수 = Alt」가 늘 맞는다(달 중간에 배수가 바뀌면 평균). */
export const buildModelUsage = (rows) => {
  const groups = new Map();
  for (const { _id, calls, tokens, altTokens } of rows) {
    // 배수가 1인 모델은 배수를 두기 전과 뒤가 같으므로 한 줄로 합친다.
    const beforeRate = !_id.rated && altRateOf(_id.model) !== 1;
    const key = [_id.provider, _id.model, beforeRate].join("/");
    const group = groups.get(key) || { provider: _id.provider, model: _id.model, beforeRate, calls: 0, tokens: 0, altTokens: 0 };
    group.calls += calls;
    group.tokens += tokens;
    group.altTokens += altTokens;
    groups.set(key, group);
  }
  const models = [...groups.values()]
    .map(({ altTokens, ...group }) => ({
      ...group,
      name: aiModelName(group.model),
      upper: isUpperModel(group.provider, group.model),
      rate: group.tokens ? Math.round((altTokens / group.tokens) * 100) / 100 : altRateOf(group.model),
      alts: tokensToAlts(altTokens),
    }))
    .sort((a, b) => b.alts - a.alts || b.calls - a.calls);
  return { models, ownKey: rows.some((row) => row._id.ownKey) };
};

/** @param {string} academyId @param {{ month: string, from: Date, to: Date }} window aiCostReport.js costMonthWindow 결과 */
export const getAiModelUsage = async (academyId, window) => {
  const { AIUsageLog } = await import("../models/index.js");
  return { month: window.month, ...buildModelUsage(await AIUsageLog(academyId).aggregate(modelUsagePipeline(window))) };
};
