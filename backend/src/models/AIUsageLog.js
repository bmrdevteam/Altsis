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
    /** 입력 중 제공자 캐시에서 읽은 토큰(promptTokens 안에 듦). 실제 요금과 Alt를 견주는 데 쓴다. */
    cachedTokens: {
      type: Number,
      default: 0,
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
