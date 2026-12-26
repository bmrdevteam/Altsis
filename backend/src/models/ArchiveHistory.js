/**
 * ArchiveHistory namespace
 * @namespace Models.ArchiveHistory
 *
 * @description 학생 기록의 변경 이력. 저장 한 번이 문서 하나다(services/archiveHistory.js만 쓴다).
 * | Indexes      | Properties  |
 * | :-----       | ----------  |
 * | archive_1_label_1_createdAt_-1  | COMPOUND      |
 */
import mongoose from "mongoose";
import encrypt from "mongoose-encryption";
import { conn } from "../_database/mongodb/index.js";
import { encryptedProjection } from "../utils/encryptedProjection.js";

/**
 * @memberof Models.ArchiveHistory
 * @typedef TArchiveHistory
 *
 * @prop {ObjectId} archive - archive._id
 * @prop {ObjectId} school
 * @prop {string} label - 기록 항목 이름
 * @prop {string[]} rowIds - 바뀐 줄의 번호(한 줄 기록은 비어 있음). 줄 하나의 이력을 찾는 데 쓴다
 * @prop {Object[]} entries - 바뀐 칸·더한 줄·지운 줄; 기록과 같은 키로 암호화되어 저장된다
 * @prop {ObjectId} by - 고친 사람
 * @prop {string} byName - 고친 때의 이름
 * @prop {""|"excel"|"undo"|"alter"} via - 어디서 고쳤는지. 빈 값은 화면
 */
const archiveHistorySchema = mongoose.Schema(
  {
    archive: { type: mongoose.Types.ObjectId, required: true },
    school: { type: mongoose.Types.ObjectId, required: true },
    label: { type: String, required: true },
    rowIds: { type: [String], default: [] },
    entries: { type: [mongoose.Schema.Types.Mixed], default: [] },
    by: mongoose.Types.ObjectId,
    byName: { type: String, default: "" },
    via: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

archiveHistorySchema.index({ archive: 1, label: 1, createdAt: -1 });
archiveHistorySchema.index({ school: 1, label: 1 });

archiveHistorySchema.plugin(encryptedProjection, { encryptedFields: ["entries"] });
archiveHistorySchema.plugin(encrypt, {
  encryptionKey: process.env["ENCKEY_A"],
  signingKey: process.env["SIGKEY_A"],
  encryptedFields: ["entries"],
});

export const ArchiveHistory = (dbName) => conn[dbName].model("ArchiveHistory", archiveHistorySchema);
