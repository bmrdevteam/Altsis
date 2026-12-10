/**
 * AlterMcpServer namespace
 * @namespace Models.AlterMcpServer
 * @description 학원 소유자가 Alter에 연결을 허용한 외부 MCP 서버(원격, https). 학원마다 몇 개.
 * 도구는 서버에서 받아 온 목록을 두고, 소유자가 허용한 것만 Alter가 부른다.
 * 토큰은 ENCKEY_S로 감싸 저장한다(utils/secretBox.js).
 */
import mongoose from "mongoose";
import { conn } from "../_database/mongodb/index.js";

const toolSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    title: { type: String, default: "" },
    description: { type: String, default: "" },
    /** 서버가 readOnlyHint로 읽기 전용이라고 밝혔는가. */
    readOnlyHint: { type: Boolean, default: false },
    /** 소유자가 Alter에 허용했는가. */
    allowed: { type: Boolean, default: false },
    inputSchema: { type: Object, default: {} },
  },
  { _id: false }
);

const alterMcpServerSchema = mongoose.Schema(
  {
    /** Alter가 부를 때 쓰는 이름. 학원 안에서 하나. */
    name: { type: String, required: true },
    url: { type: String, required: true },
    /** Authorization: Bearer 값. 감싼 값(enc:v1:...). 응답에 넣지 않는다. */
    authToken: { type: String, default: "", select: false },
    enabled: { type: Boolean, default: true },
    tools: { type: [toolSchema], default: [] },
    serverName: { type: String, default: "" },
    lastSyncedAt: { type: Date, default: null },
    lastError: { type: String, default: "" },
    createdBy: { type: mongoose.Types.ObjectId, default: null },
  },
  { timestamps: true }
);

alterMcpServerSchema.index({ name: 1 }, { unique: true });

export const AlterMcpServer = (dbName) => conn[dbName].model("AlterMcpServer", alterMcpServerSchema);
