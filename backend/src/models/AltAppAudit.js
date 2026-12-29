/**
 * 웹앱 공개 접근과 관리 변경의 짧은 감사 기록.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const altAppAuditSchema = mongoose.Schema(
  {
    app: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    action: { type: String, required: true },
    actorId: { type: String, default: "" },
    ip: { type: String, default: "" },
    meta: { type: mongoose.Schema.Types.Mixed, default: undefined },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

altAppAuditSchema.index({ app: 1, createdAt: -1 });

export const AltAppAudit = (dbName) =>
  conn[dbName].model("AltAppAudit", altAppAuditSchema);
