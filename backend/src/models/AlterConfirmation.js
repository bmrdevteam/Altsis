/**
 * One-time Alter confirmation. The browser sees the public card only.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterConfirmationSchema = mongoose.Schema(
  {
    confirmationId: { type: String, required: true, unique: true },
    user: { type: mongoose.Types.ObjectId, required: true },
    school: { type: mongoose.Types.ObjectId },
    skillId: { type: String, default: "" },
    stage: { type: String, default: "" },
    request: { type: String, default: "" },
    fingerprint: { type: String, default: "" },
    conversationId: { type: String, default: "" },
    expiresAt: { type: Date },
    consumed: { type: Boolean, default: false },
    status: { type: String, default: "pending" },
    // 사용자가 취소하지 않았는데 닫힌 카드: dropped(보이기 전에 버림), revised(고친 카드로 바뀜). 없으면 사용자가 누른 것
    closedBy: { type: String },
    payload: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

alterConfirmationSchema.index({ user: 1, status: 1 });

export const AlterConfirmation = (dbName) =>
  conn[dbName].model("AlterConfirmation", alterConfirmationSchema);
