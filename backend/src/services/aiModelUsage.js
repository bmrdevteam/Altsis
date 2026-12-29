/**
 * 학원 관리자용 모델별 사용량: 한 달 동안 모델마다 쓴 토큰과 Alt, 횟수로 센 그림과 웹 검색.
 * 금액은 싣지 않는다(원가는 소유자만 본다, aiCostReport.js). 읽기만 한다.
 */
import { altRateOf } from "../constants/aiAltRates.js";
import { aiModelName } from "../constants/aiModelNames.js";
import { IMAGE_FEATURE } from "../constants/aiUsageFeatures.js";
import { tokensToAlts } from "./aiUsageQuota.js";

const HAS_FEE = { $gt: [{ $ifNull: ["$feeTokens", 0] }, 0] };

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
        /** 한 장 값으로 센 그림. 그 전의 그림 기록은 토큰으로 세었으므로 모델 줄에 둔다. */
        image: { $and: [{ $eq: ["$feature", IMAGE_FEATURE] }, HAS_FEE] },
      },
      calls: { $sum: 1 },
      tokens: { $sum: { $ifNull: ["$totalTokens", 0] } },
      altTokens: { $sum: { $ifNull: ["$altTokens", "$totalTokens"] } },
      feeTokens: { $sum: { $ifNull: ["$feeTokens", 0] } },
      searches: { $sum: { $cond: [HAS_FEE, { $ifNull: ["$searchCount", 0] }, 0] } },
    },
  },
];

const FIELDS = ["calls", "tokens", "altTokens"];

/**
 * 집계 줄 → 화면 값. 줄은 셋 중 하나다.
 * - model: 토큰 × 배수 = Alt. rate는 기록에서 셈한 값이라 늘 맞는다(달 중간에 배수가 바뀌면 평균).
 * - image·search: 횟수(calls) × 한 번 값(each) = Alt
 */
export const buildModelUsage = (rows) => {
  const groups = new Map();
  const add = (head, amounts) => {
    const key = Object.values(head).join("/");
    const group = groups.get(key) || { ...head, calls: 0, tokens: 0, altTokens: 0 };
    for (const field of FIELDS) group[field] += amounts[field];
    groups.set(key, group);
  };
  for (const { _id, calls, tokens, altTokens, feeTokens = 0, searches = 0 } of rows) {
    const { provider, model } = _id;
    if (_id.image) {
      add({ kind: "image", provider, model, beforeRate: false }, { calls, tokens: 0, altTokens: feeTokens });
      continue;
    }
    // 배수가 1인 모델은 배수를 두기 전과 뒤가 같으므로 한 줄로 합친다.
    add({ kind: "model", provider, model, beforeRate: !_id.rated && altRateOf(model) !== 1 }, { calls, tokens, altTokens: altTokens - feeTokens });
    if (feeTokens) add({ kind: "search", provider, model, beforeRate: false }, { calls: searches, tokens: 0, altTokens: feeTokens });
  }
  const models = [...groups.values()]
    .map(({ altTokens, ...group }) => ({
      ...group,
      name: aiModelName(group.model),
      ...(group.kind === "model"
        ? { rate: group.tokens ? Math.round((altTokens / group.tokens) * 100) / 100 : altRateOf(group.model) }
        : { each: group.calls ? Math.round(tokensToAlts(altTokens) / group.calls) : 0 }),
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
