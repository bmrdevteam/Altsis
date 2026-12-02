/**
 * 게시한 화면의 짧은 이력. 초안과 분리해 두고, 최근 8개만 남긴다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const altAppVersionSchema = mongoose.Schema(
  {
    app: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    revision: { type: Number, required: true },
    html: { type: String, default: "" },
    summary: { type: String, default: "게시" },
    publishedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

altAppVersionSchema.index({ app: 1, publishedAt: -1 });

export const AltAppVersion = (dbName) =>
  conn[dbName].model("AltAppVersion", altAppVersionSchema);
