/**
 * AlterConnection namespace
 * @namespace Models.AlterConnection
 * @description 사용자 본인의 외부 서비스 연결(구글 캘린더, 구글 드라이브). 한 사람에 서비스마다 하나.
 * 토큰은 ENCKEY_S로 감싸 저장하고(utils/secretBox.js), 키가 없으면 연결하지 않는다.
 * 연결을 시작하면 state 해시만 두고, 구글이 돌려보낼 때 한 번 쓰고 지운다.
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const driveFileSchema = mongoose.Schema(
  {
    fileId: { type: String, required: true },
    name: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    addedAt: { type: Date, default: null },
  },
  { _id: false }
);

const alterConnectionSchema = mongoose.Schema(
  {
    user: { type: mongoose.Types.ObjectId, required: true },
    provider: { type: String, enum: ["google_calendar", "google_drive"], required: true },
    /** pending: 동의 화면으로 보냄, active: 연결됨. */
    status: { type: String, enum: ["pending", "active"], default: "pending" },
    /** 연결한 구글 계정 주소(화면 표시용)와 계정 id(id_token sub). */
    accountEmail: { type: String, default: "" },
    googleSub: { type: String, default: "" },
    scopes: { type: [String], default: [] },
    /** 감싼 값(enc:v1:...). 응답에 넣지 않는다. */
    refreshToken: { type: String, default: "", select: false },
    accessToken: { type: String, default: "", select: false },
    accessTokenExpiresAt: { type: Date, default: null },
    /** sha256(state)와 sha256(시작한 브라우저 쿠키 값) hex. 콜백에서 한 번 쓰고 지운다. */
    stateHash: { type: String, select: false },
    browserHash: { type: String, select: false },
    stateExpiresAt: { type: Date, default: null },
    connectedAt: { type: Date, default: null },
    /** 구글 드라이브: 사용자가 파일 고르기 창에서 고른 파일. Alter는 이 목록에 있는 파일만 읽는다. */
    files: { type: [driveFileSchema], default: [] },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

alterConnectionSchema.index({ user: 1, provider: 1 }, { unique: true });
alterConnectionSchema.index({ stateHash: 1 }, { sparse: true });

export const AlterConnection = (dbName) => conn[dbName].model("AlterConnection", alterConnectionSchema);
