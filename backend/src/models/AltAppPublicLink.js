/**
 * 외부 공개 링크. 원문 토큰은 저장하지 않고 hash만 둔다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const altAppPublicLinkSchema = mongoose.Schema(
  {
    app: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    tokenHash: { type: String, required: true },
    mode: { type: String, enum: ["submit", "read"], required: true },
    expiresAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Types.ObjectId, default: null },
  },
  { timestamps: true }
);

altAppPublicLinkSchema.index({ tokenHash: 1 });
altAppPublicLinkSchema.index({ app: 1, revokedAt: 1 });

export const AltAppPublicLink = (dbName) =>
  conn[dbName].model("AltAppPublicLink", altAppPublicLinkSchema);
