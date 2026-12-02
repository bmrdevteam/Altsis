/**
 * 보드 웹앱 정의. 화면 HTML과 정책은 여기에 두고, 활동 목록은 AltForm.kind=app 을 쓴다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const altAppSchema = mongoose.Schema(
  {
    form: { type: mongoose.Types.ObjectId, required: true, unique: true },
    board: { type: mongoose.Types.ObjectId, required: true },
    school: { type: mongoose.Types.ObjectId, required: true },
    html: { type: String, default: "" },
    htmlRevision: { type: Number, default: 1 },
    /** 학생에게 보이는 게시본. 이후 수정은 html 초안에만 쌓인다. */
    publishedHtml: { type: String, default: "" },
    publishedRevision: { type: Number, default: 0 },
    publishedAt: { type: Date, default: null },
    needsMembers: { type: Boolean, default: false },
    needsAi: { type: Boolean, default: false },
    policyTemplate: {
      type: String,
      enum: ["submission", "shared", "dashboard"],
      default: "submission",
    },
    sdkVersion: { type: String, default: "1" },
    /** draft는 만든 사람만, open은 보드 멤버, closed는 쓰기 제한 */
    status: {
      type: String,
      enum: ["draft", "open", "closed"],
      default: "draft",
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

altAppSchema.index({ board: 1, isActive: 1 });

export const AltApp = (dbName) => conn[dbName].model("AltApp", altAppSchema);
