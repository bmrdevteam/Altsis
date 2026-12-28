/**
 * 보드 문서와 드라이브 파일의 외부 공유 링크. 로그인 없이 여는 주소라 대상 하나에 하나만 두고, 끄면 지운다(다시 켜면 새 주소).
 * 고치는 화면이 같은 주소를 다시 보여 주므로 비밀 글자를 그대로 둔다. 이 글자로 열리는 것은 그 대상 하나뿐이다.
 * 홈페이지 글의 링크는 PostPublicLink에 있다.
 *
 * | Indexes         | Properties |
 * | kind_1_target_1 | UNIQUE     |
 * | secret_1        | UNIQUE     |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const { ObjectId } = mongoose.Types;

/**
 * @prop {"post"|"file"} kind - 보드 문서 | 드라이브 파일
 * @prop {ObjectId} target - post._id | driveItem._id
 * @prop {ObjectId} school - 링크를 허락하는 학교. 밖에서 보는 화면에 이 학교의 이름이 보인다
 * @prop {Date|null} expiresAt - 이 시각부터 열리지 않는다. 없으면 기한 없음
 * @prop {boolean} download - 파일을 내려받게 하는가
 */
const shareLinkSchema = mongoose.Schema(
  {
    kind: { type: String, enum: ["post", "file"], required: true },
    target: { type: ObjectId, required: true },
    school: { type: ObjectId, required: true },
    secret: { type: String, required: true, unique: true },
    expiresAt: { type: Date, default: null },
    download: { type: Boolean, default: true },
    createdBy: { type: ObjectId, default: null },
  },
  { timestamps: true }
);
shareLinkSchema.index({ kind: 1, target: 1 }, { unique: true });

export const ShareLink = (dbName) => conn[dbName].model("ShareLink", shareLinkSchema);
