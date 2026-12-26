/**
 * 소유자용 AI 원가 보고서. 사용 기록(AIUsageLog)을 CTRL 사용량과 같은 한국 시간 한 달 단위로 모아 기능·사용자·모델별 원가(USD)를 낸다.
 * 원가를 적기 전 기록은 토큰 합으로 환산하고 「추정」으로 따로 센다. 단가를 모르는 모델은 금액에 넣지 않고 따로 알린다.
 * 읽기만 한다. Alt·한도·CTRL 사용량은 여기서 바뀌지 않는다.
 */
import { LOGGED_ALT_TOKENS } from "../constants/aiAltRates.js";
import { AI_PRICE_VERSION } from "../constants/aiPrices.js";
import { IMAGE_FEATURE, WEB_SEARCH_FEATURE } from "../constants/aiUsageFeatures.js";
import { costPartsOf, totalOfParts } from "../utils/aiCost.js";
import { startOfDayUtc } from "../utils/schoolTime.js";
import { tokensToAlts } from "./aiUsageQuota.js";
import { currentCtrlUsageMonth } from "./entitlement.js";
import { aiFeatureLabel } from "./schoolDashboard.js";

const MONTH = /^(20\d{2})-(0[1-9]|1[0-2])$/;

/** 원가를 적기 전에는 그림 기록에 학원 글 모델 이름이 남았다. 그때 먼저 부르던 그림 모델로 환산한다. */
const PAST_IMAGE_MODEL = { openai: "gpt-image-2", gemini: "gemini-2.5-flash-image" };

/**
 * @param {unknown} month "YYYY-MM"(한국 시간). 비면 이번 달
 * @returns {{ month: string, from: Date, to: Date }|null} 꼴이 틀리면 null
 */
export const costMonthWindow = (month, now = new Date()) => {
  const key = month == null || month === "" ? currentCtrlUsageMonth(now) : month;
  const found = typeof key === "string" ? key.match(MONTH) : null;
  if (!found) return null;
  const [year, monthNumber] = [Number(found[1]), Number(found[2])];
  const next = monthNumber === 12 ? [year + 1, 1] : [year, monthNumber + 1];
  const firstDay = (y, m) => startOfDayUtc([y, String(m).padStart(2, "0"), "01"].join("-"));
  return { month: key, from: firstDay(year, monthNumber), to: firstDay(...next) };
};

const sum = (field) => ({ $sum: { $ifNull: ["$" + field, 0] } });

/** 외부 MCP 호출 기록은 횟수만 세려고 남긴 것이라 모델 원가가 아니다. */
export const costPipeline = ({ from, to }) => [
  { $match: { createdAt: { $gte: from, $lt: to }, provider: { $ne: "mcp" } } },
  {
    $group: {
      _id: {
        user: "$user",
        feature: "$feature",
        provider: "$provider",
        model: "$model",
        keySource: { $ifNull: ["$keySource", "unknown"] },
        basis: { $ifNull: ["$costBasis", "past"] },
      },
      userId: { $last: "$userId" },
      userName: { $last: "$userName" },
      calls: { $sum: 1 },
      noUsageCalls: { $sum: { $cond: [{ $gt: ["$totalTokens", 0] }, 0, 1] } },
      costUsd: sum("costUsd"),
      inputUsd: sum("costParts.input"),
      cacheReadUsd: sum("costParts.cacheRead"),
      cacheWriteUsd: sum("costParts.cacheWrite"),
      outputUsd: sum("costParts.output"),
      extraUsd: sum("costParts.extra"),
      promptTokens: sum("promptTokens"),
      candidatesTokens: sum("candidatesTokens"),
      thoughtsTokens: sum("thoughtsTokens"),
      totalTokens: sum("totalTokens"),
      altTokens: { $sum: LOGGED_ALT_TOKENS },
      cachedTokens: sum("cachedTokens"),
      cacheWriteTokens: sum("cacheWriteTokens"),
      searchCount: sum("searchCount"),
    },
  },
];

/** 원가가 적히지 않은 묶음을 토큰 합으로 환산한다. 단가가 토큰 수에 비례하므로 묶음째 계산해도 같다. */
const estimateGroup = (row) => {
  const { provider, model, feature, basis } = row._id;
  const past = basis === "past";
  const used = row.calls - row.noUsageCalls;
  const image = feature === IMAGE_FEATURE;
  return costPartsOf({
    provider,
    model: past && image ? PAST_IMAGE_MODEL[provider] || model : model,
    usage: past && feature === WEB_SEARCH_FEATURE ? { ...row, searchCount: used } : row,
    images: image ? used : 0,
  });
};

/** 원가를 나눈 몫. extra는 웹 검색 횟수와 그림 장수 값 */
const PART_KEYS = ["inputUsd", "cacheReadUsd", "cacheWriteUsd", "outputUsd", "extraUsd"];

/** 묶음 하나의 금액: 요청마다 계산한 값(measured)과 토큰 합으로 셈한 값(estimated)을 나눈다. */
const amountsOf = (row) => {
  const amounts = {
    calls: row.calls,
    totalTokens: row.totalTokens,
    altTokens: row.altTokens ?? row.totalTokens,
    noUsageCalls: row.noUsageCalls,
    measuredUsd: 0,
    estimatedUsd: 0,
    unpricedCalls: 0,
    unpricedTokens: 0,
    ...Object.fromEntries(PART_KEYS.map((key) => [key, row[key] || 0])),
  };
  if (row._id.basis === "call") return { ...amounts, measuredUsd: row.costUsd };
  if (row._id.basis === "tokens") return { ...amounts, estimatedUsd: row.costUsd };
  const estimated = estimateGroup(row);
  if (estimated) {
    return {
      ...amounts,
      estimatedUsd: totalOfParts(estimated),
      ...Object.fromEntries(Object.entries(estimated).map(([part, usd]) => [part + "Usd", usd])),
    };
  }
  return { ...amounts, unpricedCalls: row.calls - row.noUsageCalls, unpricedTokens: amounts.altTokens };
};

const AMOUNT_KEYS = ["calls", "totalTokens", "altTokens", "noUsageCalls", "measuredUsd", "estimatedUsd", "unpricedCalls", "unpricedTokens", ...PART_KEYS];
const emptyAmounts = () => Object.fromEntries(AMOUNT_KEYS.map((key) => [key, 0]));

const withTotals = (row) => ({
  ...row,
  costUsd: row.measuredUsd + row.estimatedUsd,
  totalAlts: tokensToAlts(row.altTokens),
});

const collect = (entries, keyOf, headOf) => {
  const groups = new Map();
  for (const { row, amounts } of entries) {
    const key = keyOf(row);
    const group = { ...(groups.get(key) || emptyAmounts()), ...headOf(row) };
    for (const name of AMOUNT_KEYS) group[name] += amounts[name];
    groups.set(key, group);
  }
  return [...groups.values()].map(withTotals).sort((a, b) => b.costUsd - a.costUsd || b.totalTokens - a.totalTokens);
};

/** 집계 줄 → 보고서. DB를 부르지 않는다. */
export const buildCostReport = (rows) => {
  const entries = rows.map((row) => ({ row, amounts: amountsOf(row) }));
  const [total] = collect(entries, () => "", () => ({}));
  return {
    priceVersion: AI_PRICE_VERSION,
    total: total || withTotals(emptyAmounts()),
    byKeySource: collect(entries, (r) => r._id.keySource, (r) => ({ keySource: r._id.keySource })),
    byFeature: collect(entries, (r) => r._id.feature, (r) => ({ feature: r._id.feature, label: aiFeatureLabel(r._id.feature) })),
    byUser: collect(entries, (r) => String(r._id.user), (r) => ({ user: String(r._id.user), userId: r.userId, userName: r.userName })),
    byModel: collect(entries, (r) => [r._id.provider, r._id.model].join("/"), (r) => ({ provider: r._id.provider, model: r._id.model })),
  };
};

/** @param {string} academyId @param {{ month: string, from: Date, to: Date }} window costMonthWindow 결과 */
export const getAiCostReport = async (academyId, window) => {
  const { AIUsageLog } = await import("../models/index.js");
  const rows = await AIUsageLog(academyId).aggregate(costPipeline(window));
  return { ...window, ...buildCostReport(rows) };
};
