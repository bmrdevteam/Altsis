/**
 * Alter 작업(#877). 여러 단계로 나눈 요청의 단계 상태를 확인 카드 밖에도 남겨,
 * 대화가 끊기거나 다른 일을 요청해도 "진행 중 작업"에서 이어 하게 한다.
 * 계획의 원본은 처음 확인 카드(AlterConfirmation.payload.plan)에 있고, 이 문서는 목록·표시용 사본이다.
 * 마지막으로 바뀐 뒤 30일이 지나면 지워진다(TTL).
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterTaskSchema = mongoose.Schema(
  {
    taskId: { type: String, required: true, unique: true },
    cardId: { type: String, required: true },
    user: { type: mongoose.Types.ObjectId, required: true },
    school: { type: mongoose.Types.ObjectId },
    seasonId: { type: String, default: "" },
    conversationId: { type: String, default: "" },
    title: { type: String, default: "" },
    state: { type: String, default: "open" },
    planExpiresAt: { type: Date },
    steps: { type: mongoose.Schema.Types.Mixed, default: [] },
    // 계획을 건 첫 확인 카드의 상태(눌렀나·취소했나). 완료 수를 요청 전체로 센다(#877).
    head: { type: mongoose.Schema.Types.Mixed, default: null },
    expiresAt: { type: Date },
  },
  { timestamps: true }
);

alterTaskSchema.index({ user: 1, state: 1, updatedAt: -1 });
alterTaskSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AlterTask = (dbName) => conn[dbName].model("AlterTask", alterTaskSchema);
