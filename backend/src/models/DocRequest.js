/**
 * DocRequest namespace
 * @namespace Models.DocRequest
 * @version 1.0.0
 *
 * @description 문서 발급 신청. 양식(Form.issue.approvalLine)의 결재선을 거치고, 마지막 승인 때 발급본(DocIssue)을 만든다.
 * approval은 보드 결재 칸 값(v2)과 같은 꼴이라 utils/approvalLine.js 함수를 그대로 쓴다.
 * | Indexes                                   | Properties |
 * | :-----                                    | ---------- |
 * | _id                                       | UNIQUE     |
 * | school_1_approval.currentApproverUserId_1_status_1 | COMPOUND |
 * | requester.userId_1_createdAt_-1           | COMPOUND   |
 * | target.user_1_createdAt_-1                | COMPOUND   |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const personSchema = mongoose.Schema(
  {
    user: mongoose.Types.ObjectId,
    userId: String,
    userName: String,
  },
  { _id: false }
);

/**
 * @memberof Models.DocRequest
 * @typedef TDocRequest
 *
 * @prop {ObjectId} school
 * @prop {ObjectId} form
 * @prop {string} formTitle
 * @prop {Object} requester - { user, userId, userName, role }
 * @prop {Object} target - { registration, user, userId, userName, grade }
 * @prop {string} purpose - 용도
 * @prop {Object} filled - 신청한 교직원이 문서의 입력 칸에 적은 값. 발급하거나 끝나면 지운다(발급본에 암호화되어 남는다)
 * @prop {Object} approval - v2 결재 값 { steps, currentStep, overallStatus, currentApproverUserId, circulation }
 * @prop {"pending"|"rejected"|"issued"|"cancelled"|"failed"} status
 * @prop {ObjectId} issue - DocIssue._id (발급된 뒤)
 */
const docRequestSchema = mongoose.Schema(
  {
    school: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    formTitle: String,
    requester: {
      user: mongoose.Types.ObjectId,
      userId: String,
      userName: String,
      role: String,
    },
    target: {
      registration: { type: mongoose.Types.ObjectId, required: true },
      user: { type: mongoose.Types.ObjectId, required: true },
      userId: String,
      userName: String,
      grade: String,
    },
    purpose: { type: String, default: "" },
    filled: Object,
    approval: { type: Object, required: true },
    status: {
      type: String,
      enum: ["pending", "rejected", "issued", "cancelled", "failed"],
      default: "pending",
    },
    issue: mongoose.Types.ObjectId,
    cancelledBy: personSchema,
  },
  { timestamps: true }
);

docRequestSchema.index({ school: 1, "approval.currentApproverUserId": 1, status: 1 });
docRequestSchema.index({ "requester.userId": 1, createdAt: -1 });
docRequestSchema.index({ "target.user": 1, createdAt: -1 });

export const DocRequest = (dbName) => conn[dbName].model("DocRequest", docRequestSchema);
