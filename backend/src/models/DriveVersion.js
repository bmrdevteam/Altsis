/**
 * DriveVersion namespace
 * @namespace Models.DriveVersion
 * @version 1.0.0
 *
 * @description 자료 파일의 버전. S3 키 하나는 버전 하나의 것이다(사본은 새 키로 복사한다).
 * S3에 쓰기 전에 pending으로 먼저 만들어 둔다. 용량을 미리 잡아 두는 일과, 업로드가 끊겼을 때 남은 파일을
 * 이 기록만 보고 치우는 일(services/drive/cleanup.js)을 함께 한다. 버킷 목록을 훑어 지우지 않는다:
 * 같은 버킷을 쓰는 다른 서버의 파일까지 지울 수 있다.
 *
 * | Indexes                 | Properties                |
 * | :-----                  | ----------                |
 * | _id                     | UNIQUE                    |
 * | itemId_1_number_1       | UNIQUE                    |
 * | key_1                   | UNIQUE                    |
 * | spaceType_1_spaceId_1   | COMPOUND (사용량)         |
 * | createdAt_1             | pending: true에만         |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const { ObjectId } = mongoose.Types;

/**
 * @memberof Models.DriveVersion
 * @typedef TDriveVersion
 *
 * @prop {ObjectId} itemId - 이 버전의 파일(DriveItem._id). 파일보다 먼저 정해진다
 * @prop {number} number - 1부터
 * @prop {string} key - S3 키
 * @prop {number} size - pending이면 잡아 둔 크기
 * @prop {boolean} original - 처음 업로드한 원본
 * @prop {boolean} pending - 아직 파일이 되지 않았거나, 기록에서 빼서 곧 지워진다
 * @prop {"upload"|"edit"|"restore"} how - 업로드, 편집기에서 저장, 옛 버전으로 복원
 * @prop {string} byName
 * @prop {Date} since - 이어서 고치기 시작한 때. 짧은 사이의 저장은 버전 하나로 모은다(services/drive/versions.js)
 * @prop {Date} restoredFrom - 복원한 것이면 그 옛 버전을 저장한 때
 * @prop {string[]} lost - 편집기가 저장하지 못해 이 버전에서 빠진 것. 「종류:개수」
 * @prop {boolean} counted - 학원 사용량에 더했다. 끝나지 않은 버전을 치울 때 이만큼 뺀다
 */
const driveVersionSchema = mongoose.Schema(
  {
    itemId: { type: ObjectId, required: true },
    number: { type: Number, required: true },
    spaceType: { type: String, enum: ["user", "board"], required: true },
    spaceId: { type: ObjectId, required: true },
    key: { type: String, required: true },
    size: { type: Number, required: true },
    by: { type: ObjectId, required: true },
    original: { type: Boolean, default: false },
    pending: { type: Boolean, default: true },
    counted: { type: Boolean, default: false },
    how: { type: String, enum: ["upload", "edit", "restore"], default: "upload" },
    byName: { type: String, default: "" },
    since: { type: Date },
    restoredFrom: { type: Date },
    lost: { type: [String], default: undefined },
  },
  { timestamps: true }
);

driveVersionSchema.index({ itemId: 1, number: 1 }, { unique: true });
driveVersionSchema.index({ key: 1 }, { unique: true });
driveVersionSchema.index({ spaceType: 1, spaceId: 1 });
driveVersionSchema.index({ createdAt: 1 }, { partialFilterExpression: { pending: true } });

export const DriveVersion = (dbName) => conn[dbName].model("DriveVersion", driveVersionSchema);
