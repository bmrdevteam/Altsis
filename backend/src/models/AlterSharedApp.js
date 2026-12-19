/**
 * AlterSharedApp namespace
 * @namespace Models.AlterSharedApp
 * @description Alter가 만든 웹 앱 한 판을 같은 학교 사람에게 여는 학교 안 링크(2026-12-19 사용자: 학교 안 링크로).
 * 만든 사람이 끄면(revokedAt) 더는 열리지 않는다. HTML은 만든 사람 대화의 웹 앱 초안에서 서버가 확인해 복사한다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const alterSharedAppSchema = mongoose.Schema(
  {
    school: { type: mongoose.Types.ObjectId, required: true },
    owner: { type: mongoose.Types.ObjectId, required: true },
    ownerName: { type: String, default: "" },
    title: { type: String, default: "" },
    html: { type: String, default: "" },
    version: { type: Number, default: 1 },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

alterSharedAppSchema.index({ owner: 1, createdAt: -1 });

export const AlterSharedApp = (dbName) => conn[dbName].model("AlterSharedApp", alterSharedAppSchema);
