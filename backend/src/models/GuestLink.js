/**
 * 활동을 계정 없이 내는 링크(services/guest). 활동 하나에 하나다.
 * 끄면 지우지 않고 open만 내린다: 접수번호를 이어 매기고, 다시 켜면 새 주소를 준다.
 *
 * | Indexes  | Properties |
 * | form_1   | UNIQUE     |
 * | secret_1 | UNIQUE     |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const { ObjectId } = mongoose.Types;

/**
 * @prop {ObjectId} school - 링크를 허락하는 학교(School.guestSubmitEnabled)
 * @prop {Date|null} expiresAt - 이 시각부터 받지 않는다
 * @prop {string} purpose - 개인정보를 모으는 까닭. 내는 사람이 동의 칸에서 읽는다
 * @prop {number} keepMonths - 받은 응답을 지울 때까지의 달 수
 * @prop {number} issued - 마지막 접수번호
 */
const guestLinkSchema = mongoose.Schema(
  {
    form: { type: ObjectId, required: true, unique: true },
    school: { type: ObjectId, required: true },
    secret: { type: String, required: true, unique: true },
    open: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
    purpose: { type: String, required: true },
    keepMonths: { type: Number, required: true },
    issued: { type: Number, default: 0 },
    createdBy: { type: ObjectId, default: null },
  },
  { timestamps: true }
);

export const GuestLink = (dbName) => conn[dbName].model("GuestLink", guestLinkSchema);
