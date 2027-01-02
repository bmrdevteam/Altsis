/**
 * AltSheetRow namespace
 * @namespace Models.AltSheetRow
 * @version 1.0.0
 *
 * @description Alt Board 시트 행 (Form 응답 = Sheet 행)
 * | Indexes                        | Properties        |
 * | :-----                         | ----------        |
 * | _id                            | UNIQUE            |
 * | sheet_1__respondent_1          | COMPOUND          |
 * | sheet_1_createdAt_-1           | COMPOUND          |
 * | form_1                         |                   |
 * | _respondent_1_createdAt_-1     | COMPOUND          |
 * | _from.row_1                    | SPARSE            |
 * | _guest.keyHash_1               | SPARSE            |
 * | _guest.eraseAt_1               | SPARSE            |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

/**
 * @memberof Models.AltSheetRow
 * @typedef TAltSheetRow
 *
 * @prop {ObjectId} _id
 * @prop {ObjectId} sheet - AltSheet._id
 * @prop {ObjectId} form - AltForm._id
 * @prop {ObjectId} board - Board._id
 * @prop {ObjectId} _respondent - 응답자 user._id (직접 입력 모드에서는 수동 지정)
 * @prop {string} _respondentId - 응답자 userId
 * @prop {string} _respondentName - 응답자 userName
 * @prop {{grade: string, group: string}} [_respondentClass] - 낼 때의 학년과 반. 학생이 올라가도 낸 서류는 그대로다
 * @prop {{row: ObjectId, form: ObjectId, formTitle: string, title: string}} [_from] - 이어 쓴 앞 응답(services/activityNext.js)
 * @prop {Map<string, Mixed>} data - 필드별 데이터 (필드 _id → 값)
 * @prop {Date} _submittedAt - 최초 제출 시각 (초안은 비움)
 * @prop {Date} _updatedAt - 마지막 수정 시각
 * @prop {string} [_weekdayOccurrenceKey] - 요일마다 회차 키 (출제일 KST YYYY-MM-DD)
 * @prop {boolean} [_seatFreed] - 반려되어 예약 자리를 비운 응답
 * @prop {boolean} isDraft - 미제출 초안. AltForm.isDraft(양식 비공개)와 다름
 * @prop {boolean} isActive - 활성화 상태
 */
const altSheetRowSchema = mongoose.Schema(
  {
    sheet: { type: mongoose.Types.ObjectId, required: true },
    form: { type: mongoose.Types.ObjectId, required: true },
    board: { type: mongoose.Types.ObjectId, required: true },

    _respondent: mongoose.Types.ObjectId,
    _respondentId: String,
    _respondentName: String,
    _respondentClass: { type: mongoose.Schema({ grade: String, group: String }, { _id: false }), default: undefined },

    _from: { type: mongoose.Schema({ row: mongoose.Types.ObjectId, form: mongoose.Types.ObjectId, formTitle: String, title: String }, { _id: false }), default: undefined },

    data: {
      type: Map,
      of: mongoose.Schema.Types.Mixed,
      default: new Map(),
    },

    _submittedAt: Date,
    _updatedAt: Date,
    /** 요일마다 회차 출제일 (KST YYYY-MM-DD) */
    _weekdayOccurrenceKey: { type: String },

    /** 계정 없이 낸 응답(services/guest). 응답자 칸은 비어 있고 이름 자리에 접수번호가 있다 */
    _guest: {
      type: mongoose.Schema(
        {
          no: Number,
          /** 접수증 글자의 해시. 부르는 쪽이 고르지 않으면 읽히지 않는다 */
          keyHash: { type: String, select: false },
          agreedAt: Date,
          purpose: String,
          /** 이 시각에 지운다. 낼 때 본 날이라 나중에 늘리지 않는다 */
          eraseAt: Date,
        },
        { _id: false }
      ),
      default: undefined,
    },

    /** 반려되어 잡고 있던 자리를 비운 응답(services/rejectedSeat.js) */
    _seatFreed: { type: Boolean, default: undefined },

    /** 미제출 저장본. 양식 AltForm.isDraft와 다른 개념 */
    isDraft: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, optimisticConcurrency: true }
);

altSheetRowSchema.index({ sheet: 1, _respondent: 1 });
altSheetRowSchema.index({ sheet: 1, createdAt: -1 });
altSheetRowSchema.index({ form: 1 });
altSheetRowSchema.index({ "_guest.keyHash": 1 }, { sparse: true });
altSheetRowSchema.index({ "_guest.eraseAt": 1 }, { sparse: true });
altSheetRowSchema.index({ "_from.row": 1 }, { sparse: true });
altSheetRowSchema.index({ form: 1, createdAt: 1 });
altSheetRowSchema.index({ form: 1, _respondent: 1, isDraft: 1 });
// 자료 모아보기(#2386): 내가 낸 응답을 최근 순으로 읽는다.
altSheetRowSchema.index({ _respondent: 1, createdAt: -1 });

export const AltSheetRow = (dbName) => {
  return conn[dbName].model("AltSheetRow", altSheetRowSchema);
};
