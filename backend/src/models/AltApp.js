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
    /** 마지막 게시 이후 스튜디오에서 고친 횟수 */
    unpublishedEdits: { type: Number, default: 0 },
    needsMembers: { type: Boolean, default: false },
    needsAi: { type: Boolean, default: false },
    /** 마지막 검사. 게시 때는 저장된 값을 믿지 않고 다시 계산한다. */
    check: {
      at: { type: Date, default: null },
      rulesVersion: { type: String, default: "" },
      errors: {
        type: [{
          rule: { type: String },
          line: { type: Number },
          message: { type: String },
          fix: { type: String },
        }],
        default: [],
      },
      warnings: {
        type: [{
          rule: { type: String },
          line: { type: Number },
          message: { type: String },
          fix: { type: String },
        }],
        default: [],
      },
    },
    /** 전체 화면 주소. 한 번 정하면 바꾸지 않는다. */
    runnerToken: { type: String },
    shortCode: { type: String },
    suggestions: { type: [String], default: [] },
    /** 화면을 만들기 전에 확정한 계획. 버전은 확인될 때마다 쌓인다. */
    plan: {
      status: {
        type: String,
        enum: ["none", "planning", "proposed", "confirmed"],
        default: "none",
      },
      revision: { type: Number, default: 0 },
      confirmed: { type: mongoose.Schema.Types.Mixed, default: null },
      proposals: { type: [mongoose.Schema.Types.Mixed], default: [] },
      versions: {
        type: [{
          revision: { type: Number },
          at: { type: Date },
          plan: { type: mongoose.Schema.Types.Mixed },
        }],
        default: [],
      },
      understanding: { type: mongoose.Schema.Types.Mixed, default: null },
      askedCount: { type: Number, default: 0 },
      interview: { type: mongoose.Schema.Types.Mixed, default: null },
    },
    revisions: {
      type: [
        {
          revision: { type: Number },
          html: { type: String, default: "" },
        },
      ],
      default: [],
    },
    chat: {
      type: [
        {
          role: { type: String, enum: ["user", "assistant"] },
          text: { type: String, default: "" },
          at: { type: Date, default: Date.now },
          revision: { type: Number },
        },
      ],
      default: [],
    },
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
altAppSchema.index({ runnerToken: 1 }, { unique: true, sparse: true });
altAppSchema.index({ shortCode: 1 }, { unique: true, sparse: true });

export const AltApp = (dbName) => conn[dbName].model("AltApp", altAppSchema);
