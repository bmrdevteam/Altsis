/**
 * 웹앱 기록 한 건. data 키는 컬렉션에 선언된 필드만 허용한다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const altAppRecordSchema = mongoose.Schema(
  {
    app: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    board: { type: mongoose.Types.ObjectId, required: true },
    collectionId: { type: mongoose.Types.ObjectId, required: true },
    collectionName: { type: String, required: true },
    owner: { type: mongoose.Types.ObjectId, default: null },
    /** 로그인 사용자 id 또는 public:<token hash prefix> */
    ownerKey: { type: String, default: "" },
    /** 서버가 저장하는 표시 이름. 클라이언트 값은 받지 않는다. */
    createdByName: { type: String, default: "" },
    data: { type: mongoose.Schema.Types.Mixed, default: () => ({}) },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

altAppRecordSchema.index({ app: 1, collectionId: 1, isActive: 1, createdAt: -1 });
altAppRecordSchema.index({ app: 1, collectionId: 1, owner: 1, isActive: 1 });
altAppRecordSchema.index({ form: 1, isActive: 1 });

export const AltAppRecord = (dbName) =>
  conn[dbName].model("AltAppRecord", altAppRecordSchema);
