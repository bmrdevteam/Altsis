/**
 * AIUsageLog namespace
 * @namespace Models.AIUsageLog
 * @version 1.1.0
 *
 * @description AI 토큰 사용·호출 결과 로그
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const aiUsageLogSchema = mongoose.Schema(
  {
    user: {
      type: mongoose.Types.ObjectId,
      required: true,
    },
    userId: {
      type: String,
      required: true,
    },
    userName: {
      type: String,
      required: true,
    },
    provider: {
      type: String,
      default: "unknown",
    },
    model: {
      type: String,
      required: true,
    },
    feature: {
      type: String,
      default: "unknown",
    },
    success: {
      type: Boolean,
      default: true,
    },
    errorCode: {
      type: String,
    },
    promptTokens: {
      type: Number,
      default: 0,
    },
    candidatesTokens: {
      type: Number,
      default: 0,
    },
    thoughtsTokens: {
      type: Number,
      default: 0,
    },
    totalTokens: {
      type: Number,
      default: 0,
    },
    /** 모델 배수를 곱한 토큰(constants/aiAltRates.js). Alt·한도는 이 수로 센다. 배수를 두기 전 기록에는 없다. */
    altTokens: {
      type: Number,
    },
    /** altTokens 중 횟수로 센 몫(웹 검색·그림, constants/aiAltFees.js). 없으면 모두 토큰으로 센 것이다. */
    feeTokens: {
      type: Number,
    },
    /** 입력 중 제공자 캐시에서 읽은 토큰(promptTokens 안에 듦). 실제 요금과 Alt를 견주는 데 쓴다. */
    cachedTokens: {
      type: Number,
      default: 0,
    },
    /** 입력 중 제공자 캐시에 쓴 토큰(promptTokens 안에 듦). 단가가 입력보다 비싸다. */
    cacheWriteTokens: {
      type: Number,
      default: 0,
    },
    /** 제공자 웹 검색 횟수. 토큰과 따로 값이 붙는다. */
    searchCount: {
      type: Number,
      default: 0,
    },
    /** 제공자에 내는 원가(USD). 단가를 모르면 비워 두고 보고서가 환산한다. Alt·한도에는 쓰지 않는다. */
    costUsd: {
      type: Number,
    },
    /** costUsd를 나눈 몫(USD). extra는 웹 검색 횟수와 그림 장수 값 */
    costParts: {
      type: { input: Number, cacheRead: Number, cacheWrite: Number, output: Number, extra: Number },
      _id: false,
      default: undefined,
    },
    /** call: 요청마다 계산한 합 · tokens: 기록의 토큰 합으로 계산 · unpriced: 단가 없음 */
    costBasis: {
      type: String,
      enum: ["call", "tokens", "unpriced"],
    },
    /** 원가를 계산한 단가표 판(constants/aiPrices.js) */
    priceVersion: {
      type: String,
    },
    /** platform: 소유자 기본 키 · academy: 아카데미 자체 키 */
    keySource: {
      type: String,
      enum: ["platform", "academy"],
    },
  },
  { timestamps: true }
);

aiUsageLogSchema.index({ createdAt: 1 });
aiUsageLogSchema.index({ feature: 1, createdAt: -1 });
aiUsageLogSchema.index({ success: 1, createdAt: -1 });
aiUsageLogSchema.index({ user: 1, createdAt: -1 });

export const AIUsageLog = (dbName) => {
  return conn[dbName].model("AIUsageLog", aiUsageLogSchema);
};
