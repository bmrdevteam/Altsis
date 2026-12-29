/**
 * 웹앱 파일. S3 객체는 private이며 화면에는 파일 id만 저장한다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const altAppAssetSchema = mongoose.Schema(
  {
    app: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    board: { type: mongoose.Types.ObjectId, required: true },
    purpose: {
      type: String,
      enum: ["asset", "upload"],
      default: "upload",
    },
    originalName: { type: String, required: true },
    mimeType: { type: String, default: "" },
    size: { type: Number, default: 0 },
    key: { type: String, required: true },
    uploader: { type: mongoose.Types.ObjectId, default: null },
    publicSubject: { type: String, default: "" },
    record: { type: mongoose.Types.ObjectId, default: null },
    fieldKey: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

altAppAssetSchema.index({ app: 1, isActive: 1, createdAt: -1 });
altAppAssetSchema.index({ form: 1, key: 1 });

export const AltAppAsset = (dbName) =>
  conn[dbName].model("AltAppAsset", altAppAssetSchema);
