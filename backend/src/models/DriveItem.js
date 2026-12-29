/**
 * DriveItem namespace
 * @namespace Models.DriveItem
 * @version 1.0.0
 *
 * @description 자료 드라이브의 폴더·파일. 파일 내용은 버전(Models.DriveVersion)마다 따로 있고, 여기에는 지금 버전의 값만 둔다.
 * 폴더를 휴지통에 넣으면 그 폴더 하나만 live=false가 된다. 안에 든 것은 그대로 두고 위 폴더를 따라간다
 * (services/drive/tree.js pathsOf가 위 폴더가 살아 있는지 본다). 그래서 버리기·복원이 쓰기 한 번으로 끝난다.
 *
 * | Indexes                                   | Properties                    |
 * | :-----                                    | ----------                    |
 * | _id                                       | UNIQUE                        |
 * | spaceType_1_spaceId_1_parentId_1_nameKey_1 | UNIQUE (live: true에만)       |
 * | spaceType_1_spaceId_1_live_1_modifiedAt_-1 | COMPOUND                      |
 * | parentId_1_live_1                         | COMPOUND                      |
 * | purgeAt_1                                 | purgeAt이 날짜인 것만         |
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const { ObjectId } = mongoose.Types;

/**
 * @memberof Models.DriveItem
 * @typedef TDriveItem
 *
 * @prop {ObjectId} _id
 * @prop {"user"|"board"} spaceType - 내 자료 | 보드 자료
 * @prop {ObjectId} spaceId - user._id | board._id
 * @prop {ObjectId|null} parentId - 위 폴더. 맨 위면 null
 * @prop {"folder"|"file"} kind
 * @prop {number} rank - 정렬용. 폴더 0, 파일 1
 * @prop {string} name
 * @prop {string} nameKey - 같은 이름을 견줄 때 쓰는 값(services/drive/names.js nameKeyOf)
 * @prop {string} ext - 소문자 확장자(점 없이). 없으면 빈 글
 * @prop {number} size - 지금 버전의 크기
 * @prop {string} key - 지금 버전의 S3 키. 응답에 싣지 않는다
 * @prop {ObjectId} versionId - 지금 버전
 * @prop {boolean} coEdit - 「함께 편집」. 보드에 쓰는 사람이면 누구나 내용을 고친다(이름·이동·버리기는 아니다)
 * @prop {string} text - 내용에서 뽑은 글(찾기용, services/drive/text.js). 크므로 따로 달라고 해야 읽힌다
 * @prop {boolean} indexed - 지금 버전에서 글을 뽑았다. 뽑을 글이 없어도 true
 * @prop {Buffer} thumb - 화면이 만든 작은 그림. 크므로 따로 달라고 해야 읽힌다
 * @prop {ObjectId} thumbOf - 작은 그림이 어느 버전의 것인지. 지금 버전과 다르면 쓰지 않는다
 * @prop {boolean} live - 휴지통에 있거나 사본을 만드는 중이면 false
 * @prop {Date} modifiedAt - 화면의 「수정한 날」. 이름을 바꾸거나 옮겨도 바뀌지 않는다
 * @prop {Date|null} trashedAt
 * @prop {Date|null} purgeAt - 이 시각이 지나면 하루 정리가 영구 삭제한다. 만들다 만 사본에도 넣어 둔다
 * @prop {boolean} purging - 영구 삭제를 시작했다. 더는 복원할 수 없다
 */
const driveItemSchema = mongoose.Schema(
  {
    spaceType: { type: String, enum: ["user", "board"], required: true },
    spaceId: { type: ObjectId, required: true },
    parentId: { type: ObjectId, default: null },
    kind: { type: String, enum: ["folder", "file"], required: true },
    rank: { type: Number, required: true },
    name: { type: String, required: true },
    nameKey: { type: String, required: true },
    ext: { type: String, default: "" },
    size: { type: Number, default: 0 },
    key: { type: String },
    versionId: { type: ObjectId },
    coEdit: { type: Boolean, default: false },
    text: { type: String, select: false },
    indexed: { type: Boolean, default: false },
    thumb: { type: Buffer, select: false },
    thumbOf: { type: ObjectId },
    live: { type: Boolean, default: true },
    modifiedAt: { type: Date, default: Date.now },
    createdBy: { type: ObjectId, required: true },
    createdByName: { type: String, default: "" },
    modifiedByName: { type: String, default: "" },
    trashedAt: { type: Date, default: null },
    trashedBy: { type: ObjectId, default: null },
    purgeAt: { type: Date, default: null },
    purging: { type: Boolean, default: false },
  },
  { timestamps: true }
);

driveItemSchema.index(
  { spaceType: 1, spaceId: 1, parentId: 1, nameKey: 1 },
  { unique: true, partialFilterExpression: { live: true } }
);
driveItemSchema.index({ spaceType: 1, spaceId: 1, live: 1, modifiedAt: -1 });
driveItemSchema.index({ parentId: 1, live: 1 });
driveItemSchema.index({ purgeAt: 1 }, { partialFilterExpression: { purgeAt: { $type: "date" } } });

export const DriveItem = (dbName) => conn[dbName].model("DriveItem", driveItemSchema);
