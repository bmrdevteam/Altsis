/**
 * 앱을 설치한 사용자의 푸시 구독. 앱마다 따로 둔다.
 */

import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const altAppPushSubSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true },
    userId: { type: String, required: true },
    app: { type: mongoose.Types.ObjectId, required: true },
    endpoint: { type: String, required: true },
    keys: {
      p256dh: { type: String, default: "" },
      auth: { type: String, default: "" },
    },
    expirationTime: { type: Date, default: null },
  },
  { timestamps: true }
);

altAppPushSubSchema.index({ endpoint: 1, app: 1 }, { unique: true });
altAppPushSubSchema.index({ app: 1, user: 1 });

export const AltAppPushSub = (dbName) => {
  return conn[dbName].model("AltAppPushSub", altAppPushSubSchema);
};
